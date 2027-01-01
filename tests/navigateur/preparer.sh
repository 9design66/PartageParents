#!/bin/bash
# Prépare la copie de test : base MariaDB locale, config/config.php de test, serveur PHP sur http://127.0.0.1:8080
#   preparer.sh [vider|garder] [dossier de l'appli]      « vider » (par défaut) repart d'une base vide
#   preparer.sh arreter
set -e
ICI=$(cd "$(dirname "$0")/../.." && pwd); MODE=${1:-vider}; APPLI=$(cd "${2:-$ICI}" && pwd)
TMP=/tmp/tiagoparents-test; mkdir -p "$TMP"
arreter() { [ -f "$TMP/$1.pid" ] && kill "$(cat "$TMP/$1.pid")" 2>/dev/null || true; rm -f "$TMP/$1.pid"; }
if [ "$MODE" = arreter ]; then arreter php; arreter base; echo "Serveur et base de test arrêtés"; exit; fi

if [ ! -f "$ICI/config/config.php" ]; then
  cat > "$ICI/config/config.php" <<'PHP'
<?php
// Copie locale de test, créée par tests/navigateur/preparer.sh
return ['db' => ['host' => '127.0.0.1', 'name' => 'tiagoparents_test', 'user' => 'test', 'pass' => 'test'],
    'url' => 'http://127.0.0.1:8080', 'email_expediteur' => 'test@example.com', 'code_installation' => 'code-de-test-123', 'debug' => true, 'alertes_test' => true];
PHP
fi
# Garde-fou : ce script vide la base. Il refuse tout ce qui n'est pas clairement la copie de test.
BASE=$(php -r '$c = require $argv[1]; $d = $c["db"];
  if (($c["alertes_test"] ?? false) !== true || $c["url"] !== "http://127.0.0.1:8080" || $d["host"] !== "127.0.0.1" || !preg_match("/^[a-z_]+$/", $d["name"] . $d["user"] . $d["pass"])) exit(1);
  echo $d["name"], " ", $d["user"], " ", $d["pass"];' "$ICI/config/config.php") || { echo "config/config.php n'est pas celui de la copie de test : rien n'a été touché." >&2; exit 1; }
read -r NOM UTIL PASSE <<< "$BASE"

if ! mariadb -e 'select 1' >/dev/null 2>&1; then
  mkdir -p /run/mysqld && chown mysql:mysql /run/mysqld
  [ -d "$TMP/donnees" ] || { mkdir "$TMP/donnees"; chown mysql:mysql "$TMP/donnees"; mariadb-install-db --user=mysql --datadir="$TMP/donnees" >/dev/null; }
  chmod 755 "$TMP"
  setsid mariadbd --user=mysql --datadir="$TMP/donnees" --socket=/run/mysqld/mysqld.sock --bind-address=127.0.0.1 >"$TMP/base.log" 2>&1 & echo $! > "$TMP/base.pid"
  for _ in $(seq 40); do mariadb -e 'select 1' >/dev/null 2>&1 && break; sleep 0.5; done
fi
arreter php; sleep 0.5
if [ "$MODE" = vider ]; then
  mariadb -e "DROP DATABASE IF EXISTS $NOM; CREATE DATABASE $NOM"
  rm -rf "$APPLI/storage/sessions"
fi
mariadb -e "CREATE USER IF NOT EXISTS '$UTIL'@'127.0.0.1' IDENTIFIED BY '$PASSE'; CREATE USER IF NOT EXISTS '$UTIL'@'localhost' IDENTIFIED BY '$PASSE'; GRANT ALL ON $NOM.* TO '$UTIL'@'127.0.0.1'; GRANT ALL ON $NOM.* TO '$UTIL'@'localhost'"
[ "$APPLI" = "$ICI" ] || cp "$ICI/config/config.php" "$APPLI/config/config.php"
cd "$APPLI"
PHP_CLI_SERVER_WORKERS=6 setsid php -S 127.0.0.1:8080 -t public tools/dev-router.php >"$TMP/php.log" 2>&1 & echo $! > "$TMP/php.pid"
sleep 1; echo "Prêt ($MODE) : http://127.0.0.1:8080, journal $TMP/php.log"
