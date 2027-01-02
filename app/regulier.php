<?php
declare(strict_types=1);

/*
 * Ce que l'appli fait toute seule : ajouter les frais réguliers « automatiques » et rappeler les comptes au début du mois.
 * Appelé par tools/quotidien.php (tâche Cron, une fois par jour). L'ajout automatique se fait aussi à l'ouverture
 * de l'appli : sans tâche Cron, il marche quand même, seul le rappel manque.
 */

const FREQUENCES = [1 => 'chaque mois', 2 => 'tous les 2 mois', 3 => 'chaque trimestre', 6 => 'chaque semestre', 12 => 'chaque année'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function plus_mois(string $mois, int $n): string
{
    return date('Y-m', strtotime(sprintf('%s-01 %+d month', $mois, $n)));
}

function euros(int $c): string
{
    return number_format($c / 100, 2, ',', ' ') . ' €';
}

/** « 350,00 € reçus par Maman » */
function somme(array $d): string
{
    return euros((int)$d['montant']) . ($d['type'] === 'recette' ? ' reçus par ' : ' payés par ') . ucfirst($d['payeur']);
}

/** Crée les lignes des frais automatiques dont le mois est arrivé. Renvoie leur nombre. */
function ajouter_auto(): int
{
    $mois = date('Y-m');
    if (!q('SELECT 1 FROM modeles WHERE auto = 1 AND prochain <= ? LIMIT 1', [$mois])->fetchColumn()) {
        return 0;
    }
    return transaction(function () use ($mois) {
        $n = 0;
        // lignes bloquées : deux ouvertures au même instant n'ajoutent pas deux fois
        foreach (q('SELECT * FROM modeles WHERE auto = 1 AND prochain <= ? ORDER BY prochain, id FOR UPDATE', [$mois])->fetchAll() as $m) {
            for ($p = $m['prochain'], $i = 0; $p <= $mois && $i < 24; $p = plus_mois($p, (int)$m['tous_les']), $i++, $n++) {
                // « Prime de rentrée 2027 », « Adoucisseur janvier » : comme quand on ajoute à la main
                $objet = $m['objet'] . ' ' . ((int)$m['tous_les'] === 12 ? substr($p, 0, 4) : MOIS[(int)substr($p, 5) - 1]);
                q('INSERT INTO depenses (cle, type, objet, montant, payeur, partage, date, categorie) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [bin2hex(random_bytes(18)), $m['type'], $objet, $m['montant'], $m['payeur'], $m['partage'], "$p-01", $m['categorie']]);
                q('INSERT INTO journal (utilisateur_id, texte) VALUES (NULL, ?)', ["« $objet » s’est ajouté tout seul, " . somme($m)]);
            }
            q('UPDATE modeles SET prochain = ? WHERE id = ?', [$p, $m['id']]);
        }
        return $n;
    });
}

/** Ce que dit le rappel à un parent, ou null s'il n'y a rien à dire */
function texte_rappel(string $parent): ?array
{
    $s = bilan(q('SELECT type, montant, payeur, partage FROM depenses WHERE reglement_id IS NULL AND supprime_le IS NULL')->fetchAll());
    $aNoter = q('SELECT objet FROM modeles WHERE auto = 0 AND prochain <= ? ORDER BY prochain, id', [date('Y-m')])->fetchAll(PDO::FETCH_COLUMN);
    if (!$s['montant'] && !$aNoter) {
        return null;
    }
    return [
        'titre' => !$s['montant'] ? 'Tout est réglé' : ($s['de'] === $parent ? 'Tu dois ' . euros($s['montant']) . ' à ' . ucfirst(autre($parent)) : ucfirst($s['de']) . ' te doit ' . euros($s['montant'])),
        'texte' => $aNoter ? 'À ajouter ce mois-ci : ' . implode(', ', $aNoter) : 'Rappel du mois',
    ];
}

/** Le rappel envoyé dans les dernières 24 heures : le téléphone réveillé vient en chercher le texte */
function rappel_en_cours(int $id, string $parent): ?array
{
    $le = q('SELECT rappel_le FROM utilisateurs WHERE id = ?', [$id])->fetchColumn();
    if (!$le || strtotime($le) < time() - 86400) {
        return null;
    }
    $t = texte_rappel($parent);
    return $t ? $t + ['mois' => substr($le, 0, 7)] : null;
}

/** Une fois par mois et par parent, entre le 1er et le 7 (si le serveur a manqué le 1er). Renvoie le nombre de parents prévenus. */
function envoyer_rappels(int $jour): int
{
    if ($jour > 7) {
        return 0;
    }
    $n = 0;
    foreach (q('SELECT id, parent FROM utilisateurs u WHERE mot_de_passe IS NOT NULL AND rappel = 1 AND (rappel_le IS NULL OR rappel_le < ?)
                AND EXISTS (SELECT 1 FROM abonnements a WHERE a.utilisateur_id = u.id)', [date('Y-m-01')])->fetchAll() as $u) {
        // retenu avant l'envoi : deux tâches lancées ensemble ne préviennent pas deux fois
        if (q('UPDATE utilisateurs SET rappel_le = ? WHERE id = ? AND (rappel_le IS NULL OR rappel_le < ?)', [date('Y-m-d H:i:s'), $u['id'], date('Y-m-01')])->rowCount() === 1 && texte_rappel($u['parent'])) {
            reveiller_appareils('utilisateur_id = ?', [$u['id']]);
            $n++;
        }
    }
    return $n;
}
