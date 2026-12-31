<?php
declare(strict_types=1);

/*
 * Alertes sur le téléphone (Web Push, RFC 8030 et 8292), sans bibliothèque.
 * Le message envoyé est VIDE : Google, Apple ou Mozilla n'apprennent rien des comptes.
 * Le téléphone réveillé vient lui-même chercher le texte sur /api/nouveautes, avec sa session.
 */

/** Seuls services de push acceptés : l'adresse vient du navigateur, le serveur ne doit pas appeler n'importe quoi. */
const HOTES_PUSH = '/^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/D';

function adresse_push_valide(string $a): bool
{
    if (!empty(config()['debug']) && !empty(config()['alertes_test']) && preg_match('#^http://127\.0\.0\.1:\d+/[\w/-]+$#D', $a)) {
        return true; // faux service de push des tests, jamais en ligne
    }
    $u = parse_url($a);
    return strlen($a) <= 1000 && preg_match('/^[\x21-\x7e]+$/D', $a) && is_array($u)
        && ($u['scheme'] ?? '') === 'https' && !isset($u['user']) && !isset($u['pass']) && ($u['port'] ?? 443) === 443
        && preg_match(HOTES_PUSH, $u['host'] ?? '') === 1;
}

function b64url(string $s): string
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

/** Paire de clés de ce site, créée une seule fois et gardée en base. */
function cles_push(): array
{
    $lire = fn() => q('SELECT valeur FROM reglages WHERE cle = "push"')->fetchColumn();
    $v = $lire();
    if ($v === false) {
        $k = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        if (!$k || !openssl_pkey_export($k, $pem)) {
            throw new RuntimeException('Clés des alertes impossibles à créer : ' . openssl_error_string());
        }
        $ec = openssl_pkey_get_details($k)['ec'];
        $publique = b64url("\x04" . str_pad($ec['x'], 32, "\0", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\0", STR_PAD_LEFT));
        q('INSERT IGNORE INTO reglages (cle, valeur) VALUES ("push", ?)', [json_encode(['privee' => $pem, 'publique' => $publique])]);
        $v = $lire();
    }
    return json_decode($v, true);
}

/** Jeton signé (ES256) qui prouve au service de push que l'envoi vient de ce site */
function jeton_push(string $adresse, array $cles): string
{
    $u = parse_url($adresse);
    $corps = b64url('{"typ":"JWT","alg":"ES256"}') . '.' . b64url(json_encode([
        'aud' => $u['scheme'] . '://' . $u['host'] . (isset($u['port']) ? ':' . $u['port'] : ''),
        'exp' => time() + 12 * 3600,
        'sub' => 'mailto:' . config()['email_expediteur'],
    ], JSON_UNESCAPED_SLASHES));
    openssl_sign($corps, $der, $cles['privee'], OPENSSL_ALGO_SHA256);
    // la signature DER (deux entiers) devient deux blocs de 32 octets
    $p = 3;
    $entier = function () use ($der, &$p): string {
        $n = ord($der[$p]);
        $e = substr($der, $p + 1, $n);
        $p += $n + 2;
        return str_pad(ltrim($e, "\0"), 32, "\0", STR_PAD_LEFT);
    };
    return $corps . '.' . b64url($entier() . $entier());
}

/** Réveille un appareil. Renvoie false si le navigateur a supprimé l'abonnement. */
function reveiller(string $adresse): bool
{
    $cles = cles_push();
    $c = curl_init($adresse);
    curl_setopt_array($c, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => '', CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 8,
        CURLOPT_HTTPHEADER => ['TTL: 86400', 'Topic: tiagoparents', 'Urgency: normal', 'Content-Type:', 'Authorization: vapid t=' . jeton_push($adresse, $cles) . ', k=' . $cles['publique']],
    ]);
    curl_exec($c);
    $code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    if ($code < 200 || $code > 299) {
        error_log('[tiagoparents] alerte non envoyée (' . parse_url($adresse, PHP_URL_HOST) . ', réponse ' . $code . ')');
    }
    return $code !== 404 && $code !== 410;
}

/** Réveille les appareils choisis, et oublie ceux qui ne répondent plus. $ou est écrit par l'appli, jamais par un visiteur. */
function reveiller_appareils(string $ou, array $params): void
{
    foreach (q("SELECT id, adresse FROM abonnements WHERE $ou ORDER BY id DESC LIMIT 20", $params)->fetchAll() as $a) {
        if (!adresse_push_valide($a['adresse']) || !reveiller($a['adresse'])) {
            q('DELETE FROM abonnements WHERE id = ?', [$a['id']]);
        }
    }
}

/** Prévient les appareils de l'autre parent, une fois la réponse envoyée et seulement si tout s'est bien passé. */
function prevenir_autre(int $auteur): void
{
    static $prevu = false;
    if ($prevu) {
        return;
    }
    $prevu = true;
    register_shutdown_function(function () use ($auteur) {
        if (http_response_code() >= 300) {
            return;
        }
        session_write_close(); // ne pas faire attendre l'appel suivant de ce téléphone
        if (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        } elseif (function_exists('litespeed_finish_request')) {
            litespeed_finish_request();
        }
        try {
            reveiller_appareils('utilisateur_id <> ?', [$auteur]);
        } catch (Throwable $e) {
            error_log('[tiagoparents] alertes : ' . $e->getMessage()); // une alerte ratée ne bloque jamais une dépense
        }
    });
}
