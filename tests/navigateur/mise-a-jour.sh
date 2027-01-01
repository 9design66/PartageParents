#!/bin/bash
# Vérifie qu'une mise à jour garde toutes les données : crée des lignes avec une ancienne version, puis ouvre la même base avec la version actuelle.
#   mise-a-jour.sh 3407bd1      (commit de la version en ligne, voir « git log --oneline »)
set -e
ICI=$(cd "$(dirname "$0")" && pwd); DEPOT=$(cd "$ICI/../.." && pwd); ANCIEN=$(mktemp -d)/ancien
[ -n "$1" ] || { echo "Donner le commit de l'ancienne version" >&2; exit 1; }
git -C "$DEPOT" worktree add -q "$ANCIEN" "$1"
trap 'git -C "$DEPOT" worktree remove --force "$ANCIEN"' EXIT
"$ICI/preparer.sh" vider "$ANCIEN"; node "$ICI/mise-a-jour.mjs" avant
"$ICI/preparer.sh" garder; node "$ICI/mise-a-jour.mjs" apres
