<?php
declare(strict_types=1);

require __DIR__ . '/version.php';

const ROOT = __DIR__ . '/..';

function config(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $file = ROOT . '/config/config.php';
        if (!is_file($file)) {
            http_response_code(500);
            exit('Configuration absente : copier config/config.sample.php en config/config.php.');
        }
        $cfg = require $file;
    }
    return $cfg;
}

if (!empty(config()['debug'])) {
    ini_set('display_errors', '1');
    error_reporting(E_ALL);
} else {
    ini_set('display_errors', '0');
}
ini_set('log_errors', '1');
date_default_timezone_set('Europe/Paris');

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config()['db'];
        $pdo = new PDO(
            "mysql:host={$c['host']};dbname={$c['name']};charset=utf8mb4",
            $c['user'],
            $c['pass'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]
        );
        $pdo->exec("SET time_zone = '+00:00', sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION'");
    }
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

/** Tout ou rien : si une étape échoue, rien n'est enregistré. */
function transaction(callable $f): mixed
{
    db()->beginTransaction();
    try {
        $r = $f();
        db()->commit();
        return $r;
    } catch (Throwable $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        throw $e;
    }
}

// ---------- Migrations : appliquées automatiquement, dans l'ordre, une seule fois ----------
function migrate(): void
{
    // deux visites au même moment : la seconde attend, puis ne trouve plus rien à faire
    if ((int)q("SELECT GET_LOCK(CONCAT(DATABASE(), '.migrations'), 20)")->fetchColumn() !== 1) {
        throw new RuntimeException('Migrations déjà en cours.');
    }
    try {
        db()->exec('CREATE TABLE IF NOT EXISTS migrations (
            version VARCHAR(100) PRIMARY KEY,
            appliquee_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $done = q('SELECT version FROM migrations')->fetchAll(PDO::FETCH_COLUMN);
        $files = glob(ROOT . '/migrations/*.sql');
        sort($files);
        foreach ($files as $f) {
            $v = basename($f, '.sql');
            if (in_array($v, $done, true)) {
                continue;
            }
            db()->beginTransaction(); // annule les insertions si une instruction échoue
            try {
                // une instruction se termine par ";" en fin de ligne
                foreach (preg_split('/;\s*(\r?\n|$)/', file_get_contents($f)) as $stmt) {
                    $stmt = trim(preg_replace('/^\s*--.*$/m', '', $stmt));
                    if ($stmt !== '') {
                        db()->exec($stmt);
                    }
                }
                q('INSERT INTO migrations (version) VALUES (?)', [$v]);
                if (db()->inTransaction()) {
                    db()->commit();
                }
            } catch (Throwable $e) {
                if (db()->inTransaction()) {
                    db()->rollBack();
                }
                throw new RuntimeException("Migration $v : " . $e->getMessage(), 0, $e);
            }
        }
    } finally {
        q("SELECT RELEASE_LOCK(CONCAT(DATABASE(), '.migrations'))");
    }
}

function migrations_pending(): bool
{
    try {
        $done = (int)q('SELECT COUNT(*) FROM migrations')->fetchColumn();
    } catch (PDOException $e) {
        if ($e->getCode() === '42S02') { // table absente : première ouverture
            return true;
        }
        throw $e;
    }
    return $done < count(glob(ROOT . '/migrations/*.sql'));
}

// ---------- Session ----------
const SESSION_DUREE = 60 * 60 * 24 * 30; // 30 jours

function en_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

/** « __Host- » : le navigateur refuse que ce cookie soit posé par un autre sous-domaine */
function nom_session(): string
{
    return en_https() ? '__Host-tiagoparents' : 'tiagoparents_sid';
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.gc_maxlifetime', (string)SESSION_DUREE);
    ini_set('session.gc_probability', '1'); // dossier à part : c'est à l'appli d'y faire le ménage
    ini_set('session.gc_divisor', '100');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    $dir = ROOT . '/storage/sessions';
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    if (is_dir($dir) && is_writable($dir)) {
        session_save_path($dir); // sessions à part : le nettoyage du serveur ne les coupe pas avant 30 jours
    }
    session_name(nom_session());
    session_set_cookie_params(['lifetime' => SESSION_DUREE, 'path' => '/', 'secure' => en_https(), 'httponly' => true, 'samesite' => 'Lax']);
    session_start();
}

function current_user(): ?array
{
    static $u = null;
    if (!isset($_COOKIE[nom_session()]) && session_status() !== PHP_SESSION_ACTIVE) {
        return null; // simple visiteur : pas de fichier de session créé pour lui
    }
    start_session();
    if (empty($_SESSION['uid']) || ($_SESSION['depuis'] ?? 0) < time() - SESSION_DUREE) {
        session_destroy();
        return null;
    }
    if ($u === null) {
        $u = q('SELECT id, identifiant, parent, email, rappel, mdp_change_le FROM utilisateurs WHERE id = ? AND mot_de_passe IS NOT NULL', [$_SESSION['uid']])->fetch() ?: null;
        // session ouverte avant un changement de mot de passe : à refaire
        if ($u && ($_SESSION['depuis'] ?? 0) < (int)$u['mdp_change_le']) {
            session_destroy();
            return $u = null;
        }
        unset($u['mdp_change_le']);
    }
    return $u;
}

function ouvrir_session(int $uid): void
{
    start_session();
    $_SESSION = ['uid' => $uid, 'depuis' => time()];
    session_regenerate_id(true);
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}
