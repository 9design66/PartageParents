<?php
// php tests/calcul.test.php : le calcul du serveur, sur les cas communs.
require __DIR__ . '/../app/calcul.php';
$ko = 0;
foreach (json_decode(file_get_contents(__DIR__ . '/cas.json'), true) as $c) {
    $b = bilan($c['lignes']);
    $ok = $b === ['montant' => $c['montant'], 'de' => $c['de']];
    $ko += !$ok;
    echo $ok ? 'ok  ' : 'KO  ', $c['nom'], "\n";
}
exit($ko ? 1 : 0);
