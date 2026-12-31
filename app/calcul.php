<?php
declare(strict_types=1);

/*
 * Le calcul, en centimes. Même règle que public/js/calcul.js : les deux sont
 * vérifiés avec les mêmes cas (tests/cas.json). Changer l'un = changer l'autre.
 */

const PARENTS_IDS = ['papa', 'maman'];

function autre(string $parent): string
{
    return $parent === 'papa' ? 'maman' : 'papa';
}

/** Ce que l'autre parent doit à celui qui a payé, pour une ligne */
function part(array $r): int
{
    $c = (int)$r['montant'];
    if ($r['type'] === 'versement' || $r['partage'] === 'total') {
        return $c;
    }
    return $r['partage'] === 'aucun' ? 0 : intdiv($c + 1, 2);
}

/** @return array{montant:int,de:string} montant dû, et par qui */
function bilan(array $lignes): array
{
    $a = ['papa' => 0, 'maman' => 0];
    foreach ($lignes as $r) {
        $a[$r['payeur']] += part($r);
    }
    $d = $a['papa'] - $a['maman'];
    return ['montant' => abs($d), 'de' => $d >= 0 ? 'maman' : 'papa'];
}
