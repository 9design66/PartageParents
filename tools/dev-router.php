<?php
// Serveur de développement local : php -S 127.0.0.1:8080 -t public tools/dev-router.php
// Reproduit le .htaccess : la règle /api/xxx -> api.php?r=xxx et les en-têtes de sécurité.
if (PHP_SAPI !== 'cli-server') {
    exit;
}
$public = __DIR__ . '/../public';
foreach (file("$public/.htaccess") as $l) {
    if (preg_match('/^Header always set (\S+) "(.*)"$/', trim($l), $m) && $m[1] !== 'Strict-Transport-Security') {
        header("$m[1]: $m[2]");
    }
}
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/api/(.*)$#', $uri, $m)) {
    $_GET['r'] = $m[1];
    require "$public/api.php";
    return true;
}
if ($uri === '/') {
    header('Content-Type: text/html; charset=utf-8');
    readfile("$public/index.html");
    return true;
}
if (str_ends_with($uri, '.php')) {
    return false;
}
$types = ['css' => 'text/css', 'js' => 'text/javascript', 'html' => 'text/html', 'png' => 'image/png', 'woff2' => 'font/woff2', 'webmanifest' => 'application/manifest+json'];
$f = realpath($public . $uri);
if ($f && str_starts_with($f, realpath($public) . '/') && is_file($f) && isset($types[pathinfo($f, PATHINFO_EXTENSION)])) {
    header('Content-Type: ' . $types[pathinfo($f, PATHINFO_EXTENSION)] . '; charset=utf-8');
    readfile($f);
    return true;
}
http_response_code(404);
return true;
