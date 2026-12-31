<?php
/*
 * À lancer une fois par jour (tâche Cron, voir README) : ajoute les frais réguliers automatiques
 * et envoie le rappel du début de mois. Hors de public/ : impossible à ouvrir depuis le web.
 */
if (PHP_SAPI !== 'cli') {
    exit;
}
if (PHP_VERSION_ID < 80100) {
    fwrite(STDERR, 'PHP 8.1 minimum, ici ' . PHP_VERSION . ". Choisir une version plus récente dans cPanel.\n");
    exit(1);
}
require __DIR__ . '/../app/bootstrap.php';
require __DIR__ . '/../app/calcul.php';
require __DIR__ . '/../app/alertes.php';
require __DIR__ . '/../app/regulier.php';

try {
    if (migrations_pending()) {
        migrate();
    }
    $ajouts = ajouter_auto();
    $rappels = envoyer_rappels((int)date('j'));
    if ($ajouts && !$rappels) {
        reveiller_appareils('1 = 1', []);
    }
    echo date('d/m/Y H:i'), " : $ajouts frais ajouté(s), $rappels rappel(s) envoyé(s)\n";
} catch (Throwable $e) {
    fwrite(STDERR, date('d/m/Y H:i') . ' : ' . $e->getMessage() . "\n");
    exit(1);
}
