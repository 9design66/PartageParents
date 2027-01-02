<?php
declare(strict_types=1);

/*
 * API JSON de l'appli. Toutes les routes passent ici (voir .htaccess : /api/xxx -> api.php?r=xxx).
 * Pour ajouter une route : une ligne dans $routes en bas du fichier + une fonction.
 * Droits : 'public' (sans connexion) ou 'parent' (les deux comptes ont les mêmes droits).
 */

require __DIR__ . '/../app/bootstrap.php';
require __DIR__ . '/../app/calcul.php';
require __DIR__ . '/../app/acces.php';
require __DIR__ . '/../app/alertes.php';
require __DIR__ . '/../app/regulier.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

final class HttpError extends Exception
{
}

function out($data, int $code = 200): never
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $msg, int $code = 400): never
{
    throw new HttpError($msg, $code);
}

const CORPS_MAX = 20000;

function body(): array
{
    static $b = null;
    if ($b === null) {
        $brut = file_get_contents('php://input', false, null, 0, CORPS_MAX + 1) ?: '[]';
        if (strlen($brut) > CORPS_MAX) {
            fail('Envoi trop volumineux.', 413);
        }
        $b = json_decode($brut, true, 8);
        if (!is_array($b)) {
            fail('Envoi illisible.');
        }
    }
    return $b;
}

/** Texte du corps, espaces nettoyés. Refuse tout ce qui n'est pas du texte. */
function texte(string $cle, int $max, bool $obligatoire = false): ?string
{
    $v = body()[$cle] ?? null;
    if ($v !== null && !is_string($v)) {
        fail("Champ invalide : $cle");
    }
    $v = trim((string)preg_replace('/[\s\p{Cc}]+/u', ' ', $v ?? ''));
    if ($v === '') {
        return $obligatoire ? fail("Champ manquant : $cle") : null;
    }
    if (mb_strlen($v) > $max) {
        fail("Texte trop long ($max caractères maximum).");
    }
    return $v;
}

/** Texte sur plusieurs lignes : les retours à la ligne sont gardés. */
function texte_long(string $cle, int $max, bool $obligatoire = false): ?string
{
    $v = body()[$cle] ?? null;
    if ($v !== null && !is_string($v)) {
        fail("Champ invalide : $cle");
    }
    $v = preg_replace(['/\r\n?/', '/[^\P{Cc}\n]/u', '/\n{3,}/'], ["\n", ' ', "\n\n"], $v ?? '');
    $v = trim((string)$v);
    if ($v === '') {
        return $obligatoire ? fail("Champ manquant : $cle") : null;
    }
    if (mb_strlen($v) > $max) {
        fail("Texte trop long ($max caractères maximum).");
    }
    return $v;
}

function parmi(string $cle, array $valeurs): string
{
    $v = body()[$cle] ?? null;
    return in_array($v, $valeurs, true) ? $v : fail("Champ invalide : $cle");
}

function montant(string $cle, int $min = 1): int
{
    $v = body()[$cle] ?? null;
    if (!is_int($v) || $v < $min || $v > 10_000_000) {
        fail('Montant invalide.');
    }
    return $v;
}

function jour(string $cle): ?string
{
    $v = body()[$cle] ?? null;
    if ($v === null || $v === '') {
        return null;
    }
    if (!is_string($v) || !preg_match('/^(20\d\d)-(\d\d)-(\d\d)$/D', $v, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
        fail('Date invalide.');
    }
    return $v;
}

/** Identifiant unique choisi par l'appli à l'ouverture du formulaire : un envoi répété ne crée pas de doublon. */
function cle_unique(): string
{
    $v = body()['cle'] ?? null;
    return is_string($v) && preg_match('/^[a-f0-9-]{36}$/D', $v) ? $v : fail('Champ invalide : cle');
}

/** Mot de passe tel que saisi (sans nettoyage) */
function secret(string $cle): string
{
    $v = body()[$cle] ?? null;
    return is_string($v) ? $v : '';
}

function nouveau_mdp(): string
{
    $v = secret('nouveau');
    if (mb_strlen($v) < MDP_MIN || strlen($v) > MDP_MAX || str_contains($v, "\0")) {
        fail('Le mot de passe doit faire entre ' . MDP_MIN . ' et ' . MDP_MAX . ' caractères.');
    }
    return password_hash($v, PASSWORD_DEFAULT);
}

function email_du_corps(): ?string
{
    $v = texte('email', 190);
    if ($v !== null && !filter_var($v, FILTER_VALIDATE_EMAIL)) {
        fail('Adresse e-mail incorrecte.');
    }
    return $v;
}

/** Adresse du visiteur. En IPv6, son bloc /64 : un abonné peut changer d'adresse à volonté à l'intérieur. */
function ip(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '?';
    $b = @inet_pton($ip);
    return $b !== false && strlen($b) === 16 && !str_starts_with($b, str_repeat("\0", 10) . "\xff\xff")
        ? inet_ntop(substr($b, 0, 8) . str_repeat("\0", 8)) : $ip;
}

// ======================= Connexion =======================

/** 10 échecs par adresse, 30 par compte, sur 15 minutes. L'essai est enregistré avant de compter : une rafale ne passe pas entre les mailles. */
function compter_essai(string $identifiant): int
{
    q('DELETE FROM tentatives_connexion WHERE le < DATE_SUB(NOW(), INTERVAL 1 DAY)');
    q('INSERT INTO tentatives_connexion (ip, identifiant) VALUES (?, ?)', [ip(), $identifiant]);
    $essai = (int)db()->lastInsertId();
    $parIp = (int)q('SELECT COUNT(*) FROM tentatives_connexion WHERE ip = ? AND le > DATE_SUB(NOW(), INTERVAL 15 MINUTE)', [ip()])->fetchColumn();
    $parCompte = (int)q('SELECT COUNT(*) FROM tentatives_connexion WHERE identifiant = ? AND le > DATE_SUB(NOW(), INTERVAL 15 MINUTE)', [$identifiant])->fetchColumn();
    if ($parIp > 10 || $parCompte > 30) {
        q('DELETE FROM tentatives_connexion WHERE id = ?', [$essai]); // un essai refusé ne prolonge pas l'attente
        fail('Trop de tentatives. Réessaie dans 15 minutes.', 429);
    }
    return $essai;
}

function verifier_mdp(string $identifiant, ?string $hash): bool
{
    $essai = compter_essai($identifiant);
    // compte inconnu : même calcul, pour que la durée ne révèle rien
    $leurre = sprintf('$2y$%02d$%s', PASSWORD_BCRYPT_DEFAULT_COST, str_repeat('x', 21) . 'u' . str_repeat('x', 31));
    $ok = password_verify(secret('mot_de_passe'), $hash ?? $leurre) && $hash !== null;
    if ($ok) {
        q('DELETE FROM tentatives_connexion WHERE id = ?', [$essai]);
    }
    return $ok;
}

function r_login(): void
{
    $id = mb_substr((string)texte('identifiant', 190), 0, 50);
    $u = q('SELECT id, mot_de_passe FROM utilisateurs WHERE identifiant = ?', [$id])->fetch();
    if (!verifier_mdp($id, $u['mot_de_passe'] ?? null)) {
        fail('Identifiant ou mot de passe incorrect.', 401);
    }
    if (password_needs_rehash($u['mot_de_passe'], PASSWORD_DEFAULT)) {
        q('UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?', [password_hash(secret('mot_de_passe'), PASSWORD_DEFAULT), $u['id']]);
    }
    ouvrir_session((int)$u['id']);
    out(['ok' => true, 'csrf' => csrf_token()]);
}

function r_logout(): void
{
    start_session();
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);
}

function r_me(): void
{
    $u = current_user();
    out(['utilisateur' => $u, 'csrf' => $u ? csrf_token() : null]);
}

function exiger_mdp_actuel(): void
{
    $u = current_user();
    $hash = (string)q('SELECT mot_de_passe FROM utilisateurs WHERE id = ?', [$u['id']])->fetchColumn();
    if (!verifier_mdp($u['identifiant'], $hash)) {
        fail('Mot de passe actuel incorrect.');
    }
}

function r_mdp_changer(): void
{
    exiger_mdp_actuel();
    $hash = nouveau_mdp();
    $id = (int)current_user()['id'];
    // les autres appareils connectés à ce compte devront se reconnecter
    q('UPDATE utilisateurs SET mot_de_passe = ?, mdp_change_le = ? WHERE id = ?', [$hash, time(), $id]);
    acces_annuler($id);
    ouvrir_session($id);
    out(['ok' => true, 'csrf' => csrf_token()]);
}

function r_mon_email(): void
{
    exiger_mdp_actuel();
    q('UPDATE utilisateurs SET email = ? WHERE id = ?', [email_du_corps(), current_user()['id']]);
    acces_annuler((int)current_user()['id']);
    out(['ok' => true]);
}

/** Demande d'un lien. La réponse est toujours la même : elle ne dit pas si le compte existe. */
function r_mdp_oublie(): void
{
    $qui = (string)texte('identifiant', 190, true);
    q('DELETE FROM acces WHERE expire_le < DATE_SUB(NOW(), INTERVAL 1 DAY)');
    if ((int)q('SELECT COUNT(*) FROM acces WHERE ip = ? AND type = "mdp" AND cree_le > DATE_SUB(NOW(), INTERVAL 1 HOUR)', [ip()])->fetchColumn() >= 5) {
        fail('Trop de demandes. Réessaie dans une heure.', 429);
    }
    $envois = [];
    foreach (q('SELECT id, identifiant, email FROM utilisateurs WHERE email IS NOT NULL AND mot_de_passe IS NOT NULL AND (identifiant = ? OR email = ?)', [$qui, $qui])->fetchAll() as $u) {
        // 3 mails par heure et par compte, quelle que soit l'origine
        if ((int)q('SELECT COUNT(*) FROM acces WHERE utilisateur_id = ? AND cree_le > DATE_SUB(NOW(), INTERVAL 1 HOUR)', [$u['id']])->fetchColumn() < 3) {
            $envois[] = [$u, acces_creer((int)$u['id'], 'mdp', ip())];
        }
    }
    if (!$envois) {
        q('INSERT INTO acces (ip, expire_le) VALUES (?, NOW())', [ip()]);
    }
    // répondre d'abord, envoyer ensuite : la durée ne révèle pas non plus si le compte existe
    echo json_encode(['ok' => true]);
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    } elseif (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
    }
    foreach ($envois as [$u, $lien]) {
        acces_envoyer($u, $lien);
    }
    exit;
}

const LIEN_PERIME = 'Ce lien n’est plus valable. Il faut en demander un nouveau.';

function r_acces_verifier(): void
{
    $a = acces_trouver(secret('jeton')) ?? fail(LIEN_PERIME, 410);
    out(['type' => $a['type'], 'identifiant' => $a['identifiant'], 'parent' => $a['parent']]);
}

/** Ouvre un lien : nouveau mot de passe, ou première connexion de l'autre parent. */
function r_acces_utiliser(): void
{
    $jeton = secret('jeton');
    acces_trouver($jeton) ?? fail(LIEN_PERIME, 410); // avant le calcul du mot de passe, volontairement lent
    $hash = nouveau_mdp();
    $uid = transaction(function () use ($hash, $jeton) {
        $a = acces_trouver($jeton) ?? fail(LIEN_PERIME, 410);
        // un seul gagnant si le lien est envoyé deux fois en même temps
        if (q('UPDATE acces SET utilise_le = NOW() WHERE id = ? AND utilise_le IS NULL', [$a['id']])->rowCount() !== 1) {
            fail(LIEN_PERIME, 410);
        }
        if ($a['type'] === 'invitation') {
            $id = identifiant_valide((string)texte('identifiant', 50, true));
            if (q('SELECT 1 FROM utilisateurs WHERE identifiant = ? AND id <> ?', [$id, $a['utilisateur_id']])->fetchColumn()) {
                fail('Cet identifiant est déjà pris.');
            }
            // les changements d'avant son arrivée ne sont pas des nouveautés
            q('UPDATE utilisateurs SET identifiant = ?, email = ?, journal_vu = (SELECT COALESCE(MAX(id), 0) FROM journal) WHERE id = ?', [$id, email_du_corps(), $a['utilisateur_id']]);
        }
        q('UPDATE utilisateurs SET mot_de_passe = ?, mdp_change_le = ? WHERE id = ?', [$hash, time(), $a['utilisateur_id']]);
        acces_annuler((int)$a['utilisateur_id']); // les autres liens encore valables
        return (int)$a['utilisateur_id'];
    });
    ouvrir_session($uid);
    out(['ok' => true, 'csrf' => csrf_token()]);
}

function identifiant_valide(string $id): string
{
    return preg_match('/^[\p{L}\p{N}._\-]{3,50}$/uD', $id) ? $id : fail('Identifiant : 3 à 50 lettres, chiffres, points ou tirets.');
}

/** Lien d'invitation pour l'autre parent. Impossible dès qu'il a choisi son mot de passe : son compte est à lui. */
function r_inviter(): void
{
    $o = q('SELECT id, mot_de_passe IS NOT NULL AS actif FROM utilisateurs WHERE parent = ?', [autre(current_user()['parent'])])->fetch()
        ?: fail('Compte introuvable.', 404);
    if ($o['actif']) {
        fail('L’autre parent a déjà son accès.', 409);
    }
    out(['lien' => acces_creer((int)$o['id'], 'invitation', ip())], 201);
}

// ======================= Journal : chaque changement est visible des deux parents =======================

/** $alerter = false : noté dans le journal, sans faire sonner le téléphone de l'autre */
function noter(string $texte, bool $alerter = true): void
{
    q('INSERT INTO journal (utilisateur_id, texte) VALUES (?, ?)', [current_user()['id'], mb_substr($texte, 0, 500)]);
    if ($alerter) {
        prevenir_autre((int)current_user()['id']);
    }
}

function extrait(string $v): string
{
    return mb_strimwidth(str_replace("\n", ' ', $v), 0, 90, '…');
}

/** « montant 18,00 € → 20,00 €, payé par Maman → Papa » */
function differences(array $avant, array $apres): string
{
    $partage = ['moitie' => 'moitié-moitié', 'total' => 'à rembourser en entier', 'aucun' => 'pas de partage'];
    $dire = [
        'type' => fn($v) => $v === 'recette' ? 'argent reçu' : 'dépense', 'tous_les' => fn($v) => FREQUENCES[$v], 'prochain' => fn($v) => date('m/Y', strtotime("$v-01")),
        'objet' => fn($v) => "« $v »", 'montant' => fn($v) => euros((int)$v), 'payeur' => fn($v) => ucfirst($v), 'partage' => fn($v) => $partage[$v],
        'date' => fn($v) => $v ? date('d/m/Y', strtotime($v)) : 'sans date', 'note' => fn($v) => $v ? '« ' . extrait($v) . ' »' : 'aucune',
    ];
    $noms = ['type' => 'type', 'objet' => 'nom', 'montant' => 'montant', 'payeur' => 'payé par', 'partage' => 'partage', 'date' => 'date', 'note' => 'note', 'tous_les' => 'fréquence', 'prochain' => 'prochaine fois', 'auto' => 'ajout automatique'];
    $d = [];
    foreach ($noms as $k => $nom) {
        if (array_key_exists($k, $apres) && (string)$avant[$k] !== (string)$apres[$k]) {
            $d[] = $k === 'auto' ? ($apres[$k] ? 's’ajoutera tout seul' : 'ne s’ajoutera plus tout seul') : "$nom {$dire[$k]($avant[$k])} → {$dire[$k]($apres[$k])}";
        }
    }
    return implode(', ', $d);
}

// ======================= État de l'appli =======================

function r_etat(): void
{
    $u = current_user();
    try {
        if (ajouter_auto()) {
            prevenir_autre((int)$u['id']);
        }
    } catch (Throwable $e) {
        error_log('[tiagoparents] ajout automatique : ' . $e->getMessage()); // ne bloque jamais l'ouverture
    }
    $entiers = function (array $rows, array $cles): array {
        foreach ($rows as &$r) {
            foreach ($cles as $c) {
                $r[$c] = $r[$c] === null ? null : (int)$r[$c];
            }
        }
        return $rows;
    };
    out([
        'utilisateur' => ['rappel' => (int)$u['rappel']] + $u,
        'version' => APP_VERSION,
        'autre_actif' => (bool)q('SELECT mot_de_passe IS NOT NULL FROM utilisateurs WHERE parent = ?', [autre($u['parent'])])->fetchColumn(),
        'depenses' => $entiers(q('SELECT d.id, d.type, d.objet, d.montant, d.payeur, d.partage, d.date, d.note, d.categorie, d.desaccord_de, d.recu_le IS NOT NULL AS recu, d.reglement_id, d.version, u.parent AS cree_par, v.parent AS modifie_par
            FROM depenses d LEFT JOIN utilisateurs u ON u.id = d.cree_par LEFT JOIN utilisateurs v ON v.id = d.modifie_par WHERE d.supprime_le IS NULL ORDER BY d.id DESC')->fetchAll(), ['id', 'montant', 'recu', 'reglement_id', 'version']),
        'messages' => $entiers(q('SELECT m.id, m.depense_id, m.texte, u.parent, DATE_FORMAT(m.cree_le, "%Y-%m-%dT%H:%i:%sZ") AS le FROM messages m
            JOIN utilisateurs u ON u.id = m.utilisateur_id JOIN depenses d ON d.id = m.depense_id WHERE d.supprime_le IS NULL ORDER BY m.id')->fetchAll(), ['id', 'depense_id']),
        'reglements' => $entiers(q('SELECT id, de, montant, date, moyen, repris, DATE_FORMAT(recu_le, "%Y-%m-%dT%H:%i:%sZ") AS recu_le FROM reglements ORDER BY id DESC')->fetchAll(), ['id', 'montant', 'repris']),
        // « dernier » : pour les téléphones encore en version 1.1
        'modeles' => $entiers(q('SELECT id, type, objet, montant, payeur, partage, tous_les, prochain, auto, categorie, DATE_FORMAT(DATE_SUB(CONCAT(prochain, "-01"), INTERVAL 1 MONTH), "%Y-%m") AS dernier
            FROM modeles ORDER BY prochain, id')->fetchAll(), ['id', 'montant', 'tous_les', 'auto']),
        'journal' => q('SELECT j.id, j.texte, u.parent, DATE_FORMAT(j.le, "%Y-%m-%dT%H:%i:%sZ") AS le FROM journal j LEFT JOIN utilisateurs u ON u.id = j.utilisateur_id ORDER BY j.id DESC LIMIT 200')->fetchAll(),
        'nouveautes' => nouveautes(),
        'signalements' => q('SELECT s.id, s.type, s.texte, s.contexte, s.traite, u.parent, DATE_FORMAT(s.cree_le, "%Y-%m-%dT%H:%i:%sZ") AS le FROM signalements s JOIN utilisateurs u ON u.id = s.utilisateur_id WHERE s.supprime_le IS NULL ORDER BY s.traite, s.id DESC LIMIT 100')->fetchAll(),
    ]);
}

/** Ce que l'autre parent a changé (ou que l'appli a ajouté : parent = null) depuis que celui-ci a dit « J'ai vu » */
function nouveautes(): array
{
    $u = current_user();
    return q('SELECT j.id, j.texte, a.parent FROM journal j LEFT JOIN utilisateurs a ON a.id = j.utilisateur_id
              WHERE NOT (j.utilisateur_id <=> ?) AND j.id > (SELECT journal_vu FROM utilisateurs WHERE id = ?) ORDER BY j.id DESC LIMIT 20', [$u['id'], $u['id']])->fetchAll();
}

/** Appelée par le téléphone quand une alerte le réveille */
function r_nouveautes(): void
{
    $u = current_user();
    out(['nouveautes' => nouveautes(), 'rappel' => rappel_en_cours((int)$u['id'], $u['parent'])]);
}

function r_vu(): void
{
    q('UPDATE utilisateurs SET journal_vu = GREATEST(journal_vu, LEAST(?, (SELECT COALESCE(MAX(id), 0) FROM journal))) WHERE id = ?', [montant('id'), current_user()['id']]);
    out(['ok' => true]);
}

// ======================= Alertes et signalements =======================

function r_alertes_cle(): void
{
    out(['cle' => cles_push()['publique']]);
}

function adresse_du_corps(): string
{
    $a = body()['adresse'] ?? null;
    return is_string($a) && adresse_push_valide($a) ? $a : fail('Ce navigateur ne permet pas les alertes.');
}

function r_alertes_activer(): void
{
    $a = adresse_du_corps();
    $id = (int)current_user()['id'];
    q('INSERT INTO abonnements (utilisateur_id, empreinte, adresse) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE utilisateur_id = VALUES(utilisateur_id)', [$id, hash('sha256', $a), $a]);
    // dix appareils par parent suffisent : les plus anciens s'effacent
    q('DELETE FROM abonnements WHERE utilisateur_id = ? AND id NOT IN (SELECT id FROM (SELECT id FROM abonnements WHERE utilisateur_id = ? ORDER BY id DESC LIMIT 10) r)', [$id, $id]);
    out(['ok' => true], 201);
}

function r_alertes_couper(): void
{
    q('DELETE FROM abonnements WHERE empreinte = ? AND utilisateur_id = ?', [hash('sha256', adresse_du_corps()), current_user()['id']]);
    out(['ok' => true]);
}

/** Rappel du début de mois : chacun règle le sien, pour tous ses appareils */
function r_rappel(): void
{
    q('UPDATE utilisateurs SET rappel = ? WHERE id = ?', [(body()['actif'] ?? null) === true ? 1 : 0, current_user()['id']]);
    out(['ok' => true]);
}

function r_signaler(): void
{
    $type = parmi('type', ['bug', 'idee']);
    $texte = texte_long('texte', 2000, true);
    transaction(function () use ($type, $texte) {
        q('INSERT INTO signalements (utilisateur_id, type, texte, contexte) VALUES (?, ?, ?, ?)', [current_user()['id'], $type, $texte, texte('contexte', 300)]);
        noter(($type === 'bug' ? 'a signalé un problème' : 'a proposé un changement') . ' dans l’appli : « ' . extrait($texte) . ' »');
    });
    out(['ok' => true], 201);
}

function r_signalement_traiter(array $m): void
{
    q('UPDATE signalements SET traite = ? WHERE id = ?', [(body()['traite'] ?? null) === true ? 1 : 0, (int)$m[1]]);
    out(['ok' => true]);
}

/** Masqué seulement : « Remettre » l'annule. */
function signalement_masquer(int $id, bool $masquer): void
{
    transaction(function () use ($id, $masquer) {
        $s = q('SELECT texte FROM signalements WHERE id = ? AND supprime_le IS ' . ($masquer ? 'NULL' : 'NOT NULL') . ' FOR UPDATE', [$id])->fetch()
            ?: fail('Ce signalement a déjà changé. Rouvre la liste.', 409);
        q('UPDATE signalements SET supprime_le = ' . ($masquer ? 'NOW()' : 'NULL') . ' WHERE id = ?', [$id]);
        noter(($masquer ? 'a supprimé' : 'a remis') . ' le signalement « ' . extrait($s['texte']) . ' »', false);
    });
    out(['ok' => true]);
}

function r_signalement_supprimer(array $m): void
{
    signalement_masquer((int)$m[1], true);
}

function r_signalement_restaurer(array $m): void
{
    signalement_masquer((int)$m[1], false);
}

// ======================= Dépenses =======================

const TYPES = ['depense', 'recette'];
const PARTAGES = ['moitie', 'total', 'aucun'];
/** Pictos : mêmes noms que public/js/pictos.js */
const CATEGORIES = ['ticket', 'ciseaux', 'telephone', 'goutte', 'maison', 'cadeau', 'ecole', 'repas', 'sport', 'loisir', 'sante', 'vetement', 'transport', 'argent', 'virement'];

function frequence(mixed $v): int
{
    return is_int($v) && isset(FREQUENCES[$v]) ? $v : fail('Fréquence invalide.');
}

/** Picto choisi à la main, ou null pour laisser l'appli deviner */
function categorie(): ?string
{
    return isset(body()['categorie']) ? parmi('categorie', CATEGORIES) : null;
}

function lire_depense(): array
{
    $partage = parmi('partage', PARTAGES);
    return [
        'type' => isset(body()['type']) ? parmi('type', TYPES) : 'depense',
        'objet' => texte('objet', 80, true),
        'montant' => montant('montant', $partage === 'aucun' ? 0 : 1),
        'payeur' => parmi('payeur', PARENTS_IDS),
        'partage' => $partage,
        'date' => jour('date'),
        'note' => texte_long('note', 1000),
        'categorie' => categorie(),
    ];
}

function r_depense_creer(): void
{
    $cle = cle_unique();
    $d = lire_depense();
    $b = body();
    $modele = $b['modele_id'] ?? null;
    $tousLes = ($b['mensuel'] ?? false) === true ? 1 : ($b['tous_les'] ?? 0); // « mensuel » : téléphones encore en version 1.1
    if ($tousLes !== 0) {
        $tousLes = frequence($tousLes);
    }
    $id = transaction(function () use ($cle, $d, $b, $modele, $tousLes) {
        $deja = q('SELECT id FROM depenses WHERE cle = ?', [$cle])->fetchColumn();
        if ($deja) {
            return (int)$deja;
        }
        if ($modele !== null) {
            $mod = is_int($modele) ? q('SELECT prochain, tous_les FROM modeles WHERE id = ? FOR UPDATE', [$modele])->fetch() : false;
            if (!$mod || ($b['mois'] ?? null) !== $mod['prochain']) {
                fail('Ce mois est déjà ajouté, ou ce frais régulier a changé. Vérifie la liste.', 409);
            }
            // le frais régulier passe à la fois suivante et retient le dernier montant
            q('UPDATE modeles SET prochain = ?, montant = ?, categorie = ? WHERE id = ?', [plus_mois($mod['prochain'], (int)$mod['tous_les']), $d['montant'], $d['categorie'], $modele]);
        }
        // part déjà virée : la ligne va tout de suite dans « Déjà réglé », sans passer par le solde
        $regle = null;
        $part = part($d);
        if (($b['deja_vire'] ?? false) === true && $part > 0) {
            $de = autre(revient_a($d));
            q('INSERT INTO reglements (cle, de, montant, date, cree_par, recu_le) VALUES (?, ?, ?, ?, ?, ?)', [$cle, $de, $part, $d['date'] ?? date('Y-m-d'), current_user()['id'], recu_d_office($de)]);
            $regle = (int)db()->lastInsertId();
        }
        q('INSERT INTO depenses (cle, type, objet, montant, payeur, partage, date, note, categorie, reglement_id, cree_par) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$cle, ...array_values($d), $regle, current_user()['id']]);
        $id = (int)db()->lastInsertId();
        noter("a ajouté « {$d['objet']} », " . somme($d) . ($regle ? ', part déjà virée' : ''));
        if ($modele === null && $tousLes) {
            $auto = ($b['auto'] ?? false) === true && $d['montant'] > 0;
            // « Cantine janvier » donne le frais régulier « Cantine » : le mois sera ajouté à chaque fois
            $nom = mb_substr(preg_replace('/\s+(' . implode('|', MOIS) . '|20\d\d)$/iu', '', $d['objet']), 0, 60);
            // une date ancienne ne fait pas remonter le temps : la prochaine fois est au plus tôt ce mois-ci
            for ($prochain = plus_mois(substr($d['date'] ?? date('Y-m-d'), 0, 7), $tousLes); $auto && $prochain < date('Y-m'); $prochain = plus_mois($prochain, $tousLes));
            q('INSERT INTO modeles (type, objet, montant, payeur, partage, tous_les, prochain, auto, categorie) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$d['type'], $nom, $d['montant'], $d['payeur'], $d['partage'], $tousLes, $prochain, (int)$auto, $d['categorie']]);
            noter("a créé le frais régulier « $nom », " . FREQUENCES[$tousLes] . ($auto ? ', ajouté tout seul' : ''));
        }
        return $id;
    });
    out(['id' => $id], 201);
}

const DEJA_REGLEE = 'Cette ligne vient d’être modifiée, réglée ou supprimée. Vérifie la liste avant de recommencer.';

/** Ligne ni réglée ni supprimée, bloquée le temps de la transaction */
function ligne_ouverte(int $id): array
{
    return q('SELECT * FROM depenses WHERE id = ? AND reglement_id IS NULL AND supprime_le IS NULL FOR UPDATE', [$id])->fetch() ?: fail(DEJA_REGLEE, 409);
}

function r_depense_modifier(array $m): void
{
    $d = lire_depense();
    $version = montant('version');
    transaction(function () use ($m, $d, $version) {
        $avant = ligne_ouverte((int)$m[1]);
        if ($avant['type'] === 'versement' || (int)$avant['version'] !== $version) {
            fail(DEJA_REGLEE, 409);
        }
        if (!array_key_exists('categorie', body())) {
            $d['categorie'] = $avant['categorie']; // téléphone encore en version 1.2
        }
        $quoi = differences($avant, $d);
        if ($quoi === '' && $d['categorie'] === $avant['categorie']) {
            return;
        }
        q('UPDATE depenses SET type = ?, objet = ?, montant = ?, payeur = ?, partage = ?, date = ?, note = ?, categorie = ?, modifie_par = ?, version = version + 1 WHERE id = ?',
            [...array_values($d), current_user()['id'], $avant['id']]);
        noter($quoi === '' ? "a changé le picto de « {$avant['objet']} »" : "a modifié « {$avant['objet']} » : $quoi", $quoi !== '');
    });
    out(['ok' => true]);
}

/** Une note se complète aussi sur une ligne déjà réglée : elle ne change rien au calcul. */
function r_depense_note(array $m): void
{
    $note = texte_long('note', 1000);
    transaction(function () use ($m, $note) {
        $l = q('SELECT id, objet, note FROM depenses WHERE id = ? AND supprime_le IS NULL FOR UPDATE', [(int)$m[1]])->fetch() ?: fail(DEJA_REGLEE, 409);
        if ((string)$l['note'] !== (string)$note) {
            q('UPDATE depenses SET note = ?, modifie_par = ?, version = version + 1 WHERE id = ?', [$note, current_user()['id'], $l['id']]);
            noter("a changé la note de « {$l['objet']} » : " . ($note === null ? 'effacée' : '« ' . extrait($note) . ' »'));
        }
    });
    out(['ok' => true]);
}

/** La ligne est seulement masquée : « Annuler » peut la remettre. */
function r_depense_supprimer(array $m): void
{
    transaction(function () use ($m) {
        $l = ligne_ouverte((int)$m[1]);
        q('UPDATE depenses SET supprime_le = NOW(), modifie_par = ?, version = version + 1 WHERE id = ?', [current_user()['id'], $l['id']]);
        noter("a supprimé « {$l['objet']} », " . euros((int)$l['montant']));
    });
    out(['ok' => true]);
}

function r_depense_restaurer(array $m): void
{
    transaction(function () use ($m) {
        $l = q('SELECT id, objet, montant FROM depenses WHERE id = ? AND supprime_le IS NOT NULL FOR UPDATE', [(int)$m[1]])->fetch() ?: fail('Cette ligne est déjà dans la liste.', 409);
        q('UPDATE depenses SET supprime_le = NULL, modifie_par = ?, version = version + 1 WHERE id = ?', [current_user()['id'], $l['id']]);
        noter("a remis « {$l['objet']} », " . euros((int)$l['montant']));
    });
    out(['ok' => true]);
}

// ======================= « Pas d'accord » : la discussion reste sur la ligne =======================

function message_ajouter(int $depense, string $texte): void
{
    if ((int)q('SELECT COUNT(*) FROM messages WHERE depense_id = ?', [$depense])->fetchColumn() >= 50) {
        fail('Cette discussion est trop longue pour l’appli. Parlez-vous de vive voix.', 409);
    }
    q('INSERT INTO messages (depense_id, utilisateur_id, texte) VALUES (?, ?, ?)', [$depense, current_user()['id'], $texte]);
}

function r_desaccord(array $m): void
{
    $texte = texte_long('texte', 500, true);
    transaction(function () use ($m, $texte) {
        $l = ligne_ouverte((int)$m[1]);
        if ($l['type'] === 'versement' || $l['desaccord_de'] !== null) {
            fail(DEJA_REGLEE, 409);
        }
        q('UPDATE depenses SET desaccord_de = ? WHERE id = ?', [current_user()['parent'], $l['id']]);
        message_ajouter((int)$l['id'], $texte);
        noter("n’est pas d’accord avec « {$l['objet']} » : « " . extrait($texte) . ' »');
    });
    out(['ok' => true], 201);
}

function r_repondre(array $m): void
{
    $texte = texte_long('texte', 500, true);
    transaction(function () use ($m, $texte) {
        $l = ligne_ouverte((int)$m[1]);
        if ($l['desaccord_de'] === null) {
            fail('Cette discussion est terminée. Vérifie la ligne.', 409);
        }
        message_ajouter((int)$l['id'], $texte);
        noter("a répondu à propos de « {$l['objet']} » : « " . extrait($texte) . ' »');
    });
    out(['ok' => true], 201);
}

/** Seul le parent qui n'était pas d'accord peut dire qu'il l'est. */
function r_accord(array $m): void
{
    transaction(function () use ($m) {
        $l = ligne_ouverte((int)$m[1]);
        if ($l['desaccord_de'] !== null && $l['desaccord_de'] !== current_user()['parent']) {
            fail('C’est à ' . ucfirst($l['desaccord_de']) . ' de dire si c’est bon.', 403);
        }
        if ($l['desaccord_de'] !== null) {
            q('UPDATE depenses SET desaccord_de = NULL WHERE id = ?', [$l['id']]);
            noter("est d’accord avec « {$l['objet']} »");
        }
    });
    out(['ok' => true]);
}

// ======================= Remboursements =======================

/** Celui qui touche l'argent le note lui-même : il l'a donc reçu. Sinon, à lui de confirmer. */
function recu_d_office(string $de): ?string
{
    return current_user()['parent'] === $de ? null : gmdate('Y-m-d H:i:s');
}

/** « Bien reçu » : seulement par le parent à qui l'argent était destiné */
function confirmer_recu(string $table, string $de, int $id): void
{
    transaction(function () use ($table, $de, $id) {
        $r = q("SELECT $de AS de, montant, recu_le FROM $table WHERE id = ?" . ($table === 'depenses' ? ' AND type = "versement" AND supprime_le IS NULL' : '') . ' FOR UPDATE', [$id])->fetch()
            ?: fail('Ce remboursement a été annulé. Vérifie la liste.', 409);
        if ($r['de'] === current_user()['parent']) {
            fail('C’est à l’autre parent de confirmer.', 403);
        }
        if ($r['recu_le'] === null) {
            q("UPDATE $table SET recu_le = NOW() WHERE id = ?", [$id]);
            noter('a bien reçu ' . euros((int)$r['montant']) . ' de ' . ucfirst($r['de']));
        }
    });
    out(['ok' => true]);
}

function r_reglement_recu(array $m): void
{
    confirmer_recu('reglements', 'de', (int)$m[1]);
}

function r_versement_recu(array $m): void
{
    confirmer_recu('depenses', 'payeur', (int)$m[1]);
}

const MOYENS = ['Virement', 'Wero', 'Espèces', 'Autre'];

/** Rembourser tout le solde classe les lignes ; un montant différent s'ajoute comme versement. */
function r_regler(): void
{
    $cle = cle_unique();
    $c = montant('montant', 0);
    $date = jour('date') ?? date('Y-m-d');
    $moyen = parmi('moyen', MOYENS);
    $vu = ['montant' => montant('solde_vu', 0), 'de' => parmi('de', PARENTS_IDS), 'lignes' => montant('lignes_vues', 0)];
    $r = transaction(function () use ($cle, $c, $date, $moyen, $vu) {
        if (q('SELECT 1 FROM reglements WHERE cle = ? UNION SELECT 1 FROM depenses WHERE cle = ?', [$cle, $cle])->fetchColumn()) {
            return ['ok' => true]; // envoi répété
        }
        $lignes = q('SELECT id, type, montant, payeur, partage FROM depenses WHERE reglement_id IS NULL AND supprime_le IS NULL FOR UPDATE')->fetchAll();
        $s = bilan($lignes);
        // le solde affiché doit être celui du serveur : sinon on réglerait une ligne que personne n'a vue
        if (!$lignes || $s['montant'] !== $vu['montant'] || count($lignes) !== $vu['lignes'] || ($s['montant'] && $s['de'] !== $vu['de'])) {
            fail('Les comptes viennent de changer. Vérifie le nouveau solde avant de recommencer.', 409);
        }
        if ($c === $s['montant']) {
            q('INSERT INTO reglements (cle, de, montant, date, moyen, cree_par, recu_le) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$cle, $s['de'], $c, $date, $moyen, current_user()['id'], $c ? recu_d_office($s['de']) : gmdate('Y-m-d H:i:s')]);
            $rid = (int)db()->lastInsertId();
            $ids = array_column($lignes, 'id');
            // régler, c'est être d'accord : les discussions s'arrêtent là
            q('UPDATE depenses SET desaccord_de = NULL, reglement_id = ? WHERE id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', [$rid, ...$ids]);
            noter(!$c ? 'a remis les comptes à zéro' : ($s['de'] === current_user()['parent'] ? 'a remboursé ' . euros($c) : 'a noté le remboursement de ' . euros($c) . ' par ' . ucfirst($s['de'])) . ', tout est réglé');
            return ['ok' => true, 'solde' => true];
        }
        if ($c === 0) {
            fail('Montant invalide.');
        }
        q('INSERT INTO depenses (cle, type, objet, montant, payeur, partage, date, note, cree_par, recu_le) VALUES (?, "versement", "Versement", ?, ?, "total", ?, ?, ?, ?)',
            [$cle, $c, $s['de'], $date, $moyen, current_user()['id'], recu_d_office($s['de'])]);
        noter($s['de'] === current_user()['parent'] ? 'a versé ' . euros($c) : 'a noté un versement de ' . euros($c) . ' par ' . ucfirst($s['de']));
        return ['ok' => true, 'solde' => false];
    });
    out($r, 201);
}

/** Les lignes redeviennent à régler. Le calcul est une simple addition : l'ordre des annulations n'a pas d'importance. */
function r_reglement_annuler(array $m): void
{
    transaction(function () use ($m) {
        $r = q('SELECT id, repris, montant FROM reglements WHERE id = ? FOR UPDATE', [(int)$m[1]])->fetch();
        if (!$r || $r['repris']) {
            fail('Ce remboursement ne peut pas être annulé, ou l’a déjà été.', 409);
        }
        q('UPDATE depenses SET reglement_id = NULL WHERE reglement_id = ?', [$r['id']]);
        q('DELETE FROM reglements WHERE id = ?', [$r['id']]);
        noter('a annulé le remboursement de ' . euros((int)$r['montant']));
    });
    out(['ok' => true]);
}

// ======================= Frais réguliers =======================

function lire_modele(): array
{
    $b = body();
    // « dernier » : téléphones encore en version 1.1
    $prochain = $b['prochain'] ?? (is_string($b['dernier'] ?? null) && preg_match('/^20\d\d-(0[1-9]|1[0-2])$/D', $b['dernier']) ? plus_mois($b['dernier'], 1) : null);
    if (!is_string($prochain) || !preg_match('/^20\d\d-(0[1-9]|1[0-2])$/D', $prochain)) {
        fail('Mois invalide.');
    }
    return [
        'type' => isset($b['type']) ? parmi('type', TYPES) : 'depense',
        'objet' => texte('objet', 60, true),
        'montant' => montant('montant', 0),
        'payeur' => parmi('payeur', PARENTS_IDS),
        'partage' => parmi('partage', PARTAGES),
        'tous_les' => frequence($b['tous_les'] ?? 1),
        'prochain' => $prochain,
        'auto' => ($b['auto'] ?? false) === true || ($b['auto'] ?? 0) === 1 ? 1 : 0,
        'categorie' => categorie(),
    ];
}

/** Sans montant, une ligne ajoutée toute seule ne voudrait rien dire. */
function verifier_auto(array $m): void
{
    if ($m['auto'] && !$m['montant']) {
        fail('Indique un montant pour que ce frais s’ajoute tout seul.');
    }
}

function r_modele_creer(): void
{
    $m = lire_modele();
    verifier_auto($m);
    $id = transaction(function () use ($m) {
        q('INSERT INTO modeles (type, objet, montant, payeur, partage, tous_les, prochain, auto, categorie) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', array_values($m));
        $id = (int)db()->lastInsertId();
        noter("a remis le frais régulier « {$m['objet']} », " . FREQUENCES[$m['tous_les']]);
        return $id;
    });
    out(['id' => $id], 201);
}

function r_modele_modifier(array $p): void
{
    $m = lire_modele();
    transaction(function () use ($p, $m) {
        $avant = q('SELECT * FROM modeles WHERE id = ? FOR UPDATE', [(int)$p[1]])->fetch() ?: fail('Ce frais régulier a été retiré.', 409);
        foreach (['auto', 'categorie'] as $k) {
            if (!array_key_exists($k, body())) {
                $m[$k] = $avant[$k]; // absent : inchangé
            }
        }
        verifier_auto($m);
        $quoi = differences($avant, $m);
        if ($quoi !== '') {
            q('UPDATE modeles SET type = ?, objet = ?, montant = ?, payeur = ?, partage = ?, tous_les = ?, prochain = ?, auto = ?, categorie = ? WHERE id = ?', [...array_values($m), $avant['id']]);
            noter("a modifié le frais régulier « {$avant['objet']} » : $quoi");
        }
    });
    out(['ok' => true]);
}

/** Les dépenses déjà notées restent : seul le rappel s'arrête. */
function r_modele_supprimer(array $m): void
{
    transaction(function () use ($m) {
        $objet = q('SELECT objet FROM modeles WHERE id = ? FOR UPDATE', [(int)$m[1]])->fetchColumn();
        if ($objet !== false) {
            q('DELETE FROM modeles WHERE id = ?', [(int)$m[1]]);
            noter("a arrêté le frais régulier « $objet »");
        }
    });
    out(['ok' => true]);
}

// ======================= Export CSV =======================

function r_export(): void
{
    $rows = q('SELECT d.date, d.objet, d.type, d.montant, d.payeur, d.partage, d.note, d.reglement_id, r.date AS regle_le, r.repris
               FROM depenses d LEFT JOIN reglements r ON r.id = d.reglement_id WHERE d.supprime_le IS NULL ORDER BY d.id')->fetchAll();
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="depenses-partagees-' . date('Y-m-d') . '.csv"');
    $f = fopen('php://output', 'w');
    fwrite($f, "\xEF\xBB\xBF"); // pour Excel
    // un texte qui commence par = + - @ serait lu comme une formule par le tableur
    $sur = fn(?string $v) => $v !== null && preg_match('/^[=+\-@\t\r]/', $v) ? "'" . $v : $v;
    $euros = fn(int $c) => number_format($c / 100, 2, ',', '');
    fputcsv($f, ['Date', 'Objet', 'Type', 'Montant', 'Payé ou reçu par', 'Partage', 'Part', 'Revient à', 'Note', 'Réglé', 'Réglé le'], ';', '"', '');
    foreach ($rows as $r) {
        fputcsv($f, [
            $r['date'], $sur($r['objet']), ['depense' => 'dépense', 'recette' => 'argent reçu', 'versement' => 'versement'][$r['type']], $euros((int)$r['montant']), ucfirst($r['payeur']),
            $r['type'] === 'versement' ? '' : ['moitie' => 'moitié-moitié', 'total' => 'à rembourser en entier', 'aucun' => 'pas de partage'][$r['partage']],
            $euros(part($r)), part($r) ? ucfirst(revient_a($r)) : '', $sur($r['note']), $r['reglement_id'] ? 'oui' : 'non', $r['regle_le'],
        ], ';', '"', '');
    }
    exit;
}

// ======================= Routage =======================

$routes = [
    // méthode, motif, fonction, droits
    ['GET', 'me', 'r_me', 'public'],
    ['POST', 'login', 'r_login', 'public'],
    ['POST', 'mot-de-passe-oublie', 'r_mdp_oublie', 'public'],
    ['POST', 'acces/verifier', 'r_acces_verifier', 'public'],
    ['POST', 'acces', 'r_acces_utiliser', 'public'],
    ['POST', 'logout', 'r_logout', 'parent'],
    ['POST', 'mot-de-passe', 'r_mdp_changer', 'parent'],
    ['PUT', 'mon-email', 'r_mon_email', 'parent'],
    ['POST', 'invitation', 'r_inviter', 'parent'],
    ['GET', 'etat', 'r_etat', 'parent'],
    ['POST', 'depenses', 'r_depense_creer', 'parent'],
    ['PUT', 'depenses/(\d{1,9})', 'r_depense_modifier', 'parent'],
    ['PUT', 'depenses/(\d{1,9})/note', 'r_depense_note', 'parent'],
    ['DELETE', 'depenses/(\d{1,9})', 'r_depense_supprimer', 'parent'],
    ['POST', 'depenses/(\d{1,9})/restaurer', 'r_depense_restaurer', 'parent'],
    ['POST', 'depenses/(\d{1,9})/recu', 'r_versement_recu', 'parent'],
    ['POST', 'depenses/(\d{1,9})/desaccord', 'r_desaccord', 'parent'],
    ['DELETE', 'depenses/(\d{1,9})/desaccord', 'r_accord', 'parent'],
    ['POST', 'depenses/(\d{1,9})/messages', 'r_repondre', 'parent'],
    ['POST', 'reglements', 'r_regler', 'parent'],
    ['POST', 'reglements/(\d{1,9})/recu', 'r_reglement_recu', 'parent'],
    ['DELETE', 'reglements/(\d{1,9})', 'r_reglement_annuler', 'parent'],
    ['POST', 'modeles', 'r_modele_creer', 'parent'],
    ['PUT', 'modeles/(\d{1,9})', 'r_modele_modifier', 'parent'],
    ['DELETE', 'modeles/(\d{1,9})', 'r_modele_supprimer', 'parent'],
    ['GET', 'export', 'r_export', 'parent'],
    ['GET', 'nouveautes', 'r_nouveautes', 'parent'],
    ['POST', 'vu', 'r_vu', 'parent'],
    ['GET', 'alertes', 'r_alertes_cle', 'parent'],
    ['POST', 'alertes', 'r_alertes_activer', 'parent'],
    ['DELETE', 'alertes', 'r_alertes_couper', 'parent'],
    ['PUT', 'rappel', 'r_rappel', 'parent'],
    ['POST', 'signalements', 'r_signaler', 'parent'],
    ['PUT', 'signalements/(\d{1,9})', 'r_signalement_traiter', 'parent'],
    ['DELETE', 'signalements/(\d{1,9})', 'r_signalement_supprimer', 'parent'],
    ['POST', 'signalements/(\d{1,9})/restaurer', 'r_signalement_restaurer', 'parent'],
];

try {
    if (migrations_pending()) {
        migrate();
    }
    $method = $_SERVER['REQUEST_METHOD'];
    $path = is_string($_GET['r'] ?? null) ? trim($_GET['r'], '/') : '';
    foreach ($routes as [$verb, $pattern, $fn, $droit]) {
        if ($verb !== $method || !preg_match("#^$pattern$#D", $path, $m)) {
            continue;
        }
        if ($method !== 'GET' && !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            fail('Format attendu : JSON.', 415); // un formulaire d'un autre site ne peut pas envoyer ce type
        }
        if ($droit !== 'public') {
            if (!current_user()) {
                fail('Connexion nécessaire.', 401);
            }
            if ($method !== 'GET' && !hash_equals(csrf_token(), (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
                fail('Session expirée, recharge la page.', 419);
            }
        }
        $fn($m);
        exit;
    }
    fail('Route inconnue.', 404);
} catch (HttpError $e) {
    out(['erreur' => $e->getMessage()], $e->getCode() ?: 400);
} catch (Throwable $e) {
    error_log('[tiagoparents] ' . $e->getMessage() . ' ' . $e->getFile() . ':' . $e->getLine());
    out(['erreur' => !empty(config()['debug']) ? $e->getMessage() : 'Erreur du serveur.'], 500);
}
