<?php
declare(strict_types=1);

/*
 * Première installation : crée les tables, reprend les lignes du tableau, puis crée
 * le premier compte. Demande le code choisi dans config.php et se bloque tout seul
 * dès qu'un compte existe. L'autre parent reçoit son accès par un lien, depuis l'appli.
 */

require __DIR__ . '/../app/bootstrap.php';
require __DIR__ . '/../app/calcul.php';
require __DIR__ . '/../app/acces.php';

header('X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex');
header('Cache-Control: no-store');
$h = fn($v) => htmlspecialchars(is_string($v) ? $v : '', ENT_QUOTES);
$champ = fn(string $k) => is_string($_POST[$k] ?? null) ? $_POST[$k] : '';
$erreurs = [];
$etat = 'formulaire';
$code = (string)(config()['code_installation'] ?? '');

try {
    migrate();
    if ((int)q('SELECT COUNT(*) FROM utilisateurs')->fetchColumn() > 0) {
        // déjà installée : la page n'existe plus, pour personne
        http_response_code(404);
        exit('Page introuvable.');
    } elseif (strlen($code) < 12) {
        $etat = 'bloquee';
        $erreurs[] = 'Choisis d’abord un code_installation d’au moins 12 caractères dans config/config.php, puis recharge cette page.';
    } elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $id = trim($champ('identifiant'));
        $email = trim($champ('email'));
        $mdp = $champ('mot_de_passe');
        $parent = $champ('parent');
        if (!hash_equals($code, $champ('code'))) {
            sleep(2);
            $erreurs[] = 'Le code d’installation n’est pas celui de config.php.';
        }
        if (!preg_match('/^[\p{L}\p{N}._\-]{3,50}$/uD', $id) || in_array($id, PARENTS_IDS, true) && $id !== $parent) {
            $erreurs[] = 'Identifiant : 3 à 50 lettres, chiffres, points ou tirets.';
        }
        if (!in_array($parent, PARENTS_IDS, true)) {
            $erreurs[] = 'Indique si tu es Papa ou Maman.';
        }
        if (mb_strlen($mdp) < MDP_MIN || strlen($mdp) > MDP_MAX || str_contains($mdp, "\0")) {
            $erreurs[] = 'Mot de passe : entre ' . MDP_MIN . ' et ' . MDP_MAX . ' caractères.';
        }
        if ($email !== '' && (strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL))) {
            $erreurs[] = 'Adresse e-mail incorrecte.';
        }
        if (!$erreurs) {
            transaction(function () use ($parent, $id, $mdp, $email) {
                q('INSERT INTO utilisateurs (parent, identifiant, mot_de_passe, email) VALUES (?, ?, ?, ?)', [$parent, $id, password_hash($mdp, PASSWORD_DEFAULT), $email ?: null]);
                q('INSERT INTO utilisateurs (parent, identifiant) VALUES (?, ?)', [autre($parent), autre($parent)]);
            });
            $etat = 'finie';
        }
    }
} catch (Throwable $e) {
    // le détail va dans le journal du serveur, pas à l'écran (cette page est publique)
    error_log('[tiagoparents] installation : ' . $e->getMessage());
    $etat = 'bloquee';
    $erreurs[] = match ((int)($e instanceof PDOException ? ($e->errorInfo[1] ?? $e->getCode()) : 0)) {
        1045 => 'La base refuse la connexion : vérifie l’utilisateur et le mot de passe MySQL dans config.php.',
        1044, 1049 => 'Base introuvable ou sans droits : vérifie son nom dans config.php et les privilèges de l’utilisateur.',
        2002 => 'Le serveur MySQL ne répond pas : vérifie « host » dans config.php (en général localhost).',
        default => 'L’installation a échoué. Le détail est dans le journal des erreurs PHP (cPanel).',
    };
    http_response_code(500);
}
?>
<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Installation, suivi des dépenses partagées</title>
<link rel="stylesheet" href="/css/app.css">
</head>
<body class="page-seule">
<span class="marque" aria-hidden="true"><i></i></span>
<h1>Installer le suivi des dépenses partagées</h1>
<?php foreach ($erreurs as $e): ?><p class="erreur"><?= $h($e) ?></p><?php endforeach; ?>

<?php if ($etat === 'finie'): ?>
  <p class="resultat">C’est prêt. Connecte-toi, puis invite l’autre parent depuis l’appli.</p>
  <p><a href="/">Ouvrir l’appli</a></p>
<?php elseif ($etat === 'formulaire'): ?>
  <form method="post" autocomplete="off">
    <div><label for="code">Code d’installation (celui de config.php)</label><input id="code" name="code" type="password" required></div>
    <div><label for="parent">Tu es</label><select id="parent" name="parent"><option value="papa">Papa</option><option value="maman"<?= $champ('parent') === 'maman' ? ' selected' : '' ?>>Maman</option></select></div>
    <div><label for="identifiant">Identifiant</label><input id="identifiant" name="identifiant" required autocapitalize="none" value="<?= $h($champ('identifiant')) ?>"></div>
    <div><label for="mot_de_passe">Mot de passe (<?= MDP_MIN ?> caractères minimum)</label><input id="mot_de_passe" name="mot_de_passe" type="password" required minlength="<?= MDP_MIN ?>" maxlength="<?= MDP_MAX ?>" autocomplete="new-password"></div>
    <div><label for="email">E-mail de secours, pour retrouver ton mot de passe (facultatif)</label><input id="email" name="email" type="email" value="<?= $h($champ('email')) ?>"></div>
    <button class="plein" type="submit">Créer mon compte</button>
  </form>
<?php endif; ?>
</body>
</html>
