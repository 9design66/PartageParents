<?php
declare(strict_types=1);

/*
 * Liens à usage unique : invitation de l'autre parent et « Mot de passe oublié ».
 * Seule l'empreinte du jeton est en base. L'adresse du site vient de la configuration,
 * jamais de la requête (un en-tête Host falsifié enverrait sinon le lien vers un autre site).
 */

const MDP_MIN = 8;
const MDP_MAX = 72; // au-delà, bcrypt ignore la fin
const DUREE_MDP = 60;                  // minutes
const DUREE_INVITATION = 60 * 24 * 7;  // 7 jours

/**
 * Crée le lien d'un compte. Une nouvelle invitation annule la précédente. Un lien de mot de passe
 * oublié n'annule pas les autres : n'importe qui peut en demander un, il bloquerait le vrai titulaire.
 */
function acces_creer(int $uid, string $type, string $ip): string
{
    $jeton = bin2hex(random_bytes(32));
    if ($type === 'invitation') {
        acces_annuler($uid);
    }
    q('INSERT INTO acces (utilisateur_id, type, empreinte, ip, expire_le) VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
        [$uid, $type, hash('sha256', $jeton), $ip, $type === 'invitation' ? DUREE_INVITATION : DUREE_MDP]);
    // après le # : le jeton n'apparaît pas dans les journaux du serveur web
    return rtrim((string)config()['url'], '/') . '/#/acces/' . $jeton;
}

function acces_annuler(int $uid): void
{
    q('UPDATE acces SET utilise_le = NOW() WHERE utilisateur_id = ? AND utilise_le IS NULL', [$uid]);
}

/** Lien encore valable et son compte, ou null */
function acces_trouver(string $jeton): ?array
{
    if (!preg_match('/^[a-f0-9]{64}$/D', $jeton)) {
        return null;
    }
    return q('SELECT a.id, a.type, a.utilisateur_id, u.identifiant, u.parent FROM acces a JOIN utilisateurs u ON u.id = a.utilisateur_id
              WHERE a.empreinte = ? AND a.utilise_le IS NULL AND a.expire_le > NOW()', [hash('sha256', $jeton)])->fetch() ?: null;
}

function acces_envoyer(array $u, string $lien): void
{
    $de = (string)config()['email_expediteur'];
    $texte = "Bonjour,\n\nPour choisir un nouveau mot de passe pour le suivi des dépenses partagées, ouvre ce lien :\n\n$lien\n\n"
        . 'Il est valable ' . DUREE_MDP . " minutes et ne sert qu'une fois.\nTon identifiant : {$u['identifiant']}\n\n"
        . "Si tu n'as rien demandé, ignore ce message : ton mot de passe ne change pas.\n";
    $ok = mail(
        $u['email'],
        mb_encode_mimeheader('Dépenses partagées : nouveau mot de passe', 'UTF-8'),
        chunk_split(base64_encode($texte)),
        ['From' => "Depenses partagees <$de>", 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => 'base64'],
        '-f' . $de
    );
    if (!$ok) {
        error_log('[tiagoparents] mail non envoyé (compte ' . $u['id'] . ')');
    }
}
