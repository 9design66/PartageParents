# CLAUDE.md : mémoire du projet Partage

Lire en entier avant de modifier quoi que ce soit. Projet construit sur le modèle de `9design66/courses`.

## Contexte

- Appli de Frédéric (GitHub `9design66`) et de la mère de Tiago, séparés. Elle ne comprenait pas le tableau Google Sheets : **la clarté passe avant les fonctions**.
- Hébergée chez o2switch, racine web = `public/`. Adresse : https://tiago.9design66.com, dossier `appli-partage`. Les fichiers publics ne contiennent aucune donnée : le titre vient de `config()['titre']`, après connexion.
- Il est à l'aise avec cPanel, mais ne code pas l'appli.

## Règles de calcul

- Montants en **centimes entiers**, partout. Jamais de nombre à virgule.
- `part()` : ce que l'autre parent doit pour une ligne. Moitié-moitié (centime impair arrondi au-dessus), à rembourser en entier, ou aucun partage.
- `bilan()` : différence entre les parts avancées par chacun.
- Le calcul existe deux fois, `app/calcul.php` et `public/js/calcul.js`, vérifié avec les mêmes cas (`tests/cas.json`). Changer les deux ensemble, puis `npm test`.
- Le solde n'est jamais stocké. Une ligne est « à régler » tant que `reglement_id` est `NULL`.
- Un remboursement égal au solde crée un `reglements` et y rattache les lignes ouvertes ; un autre montant crée une ligne `versement`. Le serveur refuse (409) si le solde ou le nombre de lignes ne sont plus ceux que le parent a vus.

## Architecture

```
app/bootstrap.php   config, PDO, migrations automatiques, session (30 jours), CSRF
app/calcul.php      part(), bilan()
app/acces.php       liens à usage unique (invitation, mot de passe oublié)
migrations/         structure et reprise du tableau ; appliquées une seule fois, dans l'ordre
public/api.php      API JSON ; table $routes en bas du fichier
public/install.php  premier compte ; demande code_installation, se bloque dès qu'un compte existe
public/js/main.js   écran principal ; compte.js : connexion, liens, Mon compte ; ui.js, api.js, calcul.js
public/sw.php       service worker (version reprise de APP_VERSION)
```

## Règles à respecter

1. **Ne jamais modifier une migration déjà en ligne** : ajouter `migrations/00X_description.sql`. Une instruction SQL se termine par `;` en fin de ligne.
2. **Sécurité** :
   - toute donnée insérée dans du HTML passe par `esc()` ; tout SQL passe par `q()` avec des paramètres ;
   - toute saisie passe par `texte()`, `montant()`, `parmi()` ou `jour()` ;
   - toute route non publique exige la connexion, et le jeton CSRF si ce n'est pas un GET ;
   - la politique CSP interdit scripts et styles écrits dans la page : pas de `style="…"` ni de `onclick="…"`, pas de fichier venu d'un autre site.
3. **Les deux parents ont exactement les mêmes droits.** Aucun ne peut réinitialiser ou lire le compte de l'autre.
   Toute écriture passe par `noter()` dans la même transaction : rien ne change sans que l'autre le voie.
4. **Mise en ligne** : augmenter `APP_VERSION`, compléter `CHANGELOG.md`, ajouter tout nouveau fichier JS ou CSS à `FICHIERS` dans `public/sw.php`. Pousser sur `main` = mettre en ligne : tester avant.
5. **Simplicité** : ni framework ni compilation. Interface en français, tutoiement, cibles de 44 px, une couleur par parent (`--papa`, `--maman`).
6. Mot de passe perdu sans e-mail de secours : seul Frédéric peut dépanner, depuis phpMyAdmin (`UPDATE utilisateurs SET mot_de_passe = NULL WHERE parent = 'maman'`), puis « Créer le lien » dans l'appli.
7. Hors ligne : dernière copie en lecture seule. Pas de file d'attente, pour ne jamais laisser croire qu'une dépense est partagée alors qu'elle ne l'est pas.

## Audit de sécurité (31/12/2026, avant mise en ligne)

- Relecture complète par une seule session (celle qui a écrit le code), méthode « diff review » du skill `security-audit`. Aucun défaut critique, élevé ou moyen ; 5 mineurs, corrigés dans la 1.0.0 : limite d'essais par bloc IPv6 /64, essai enregistré avant comptage, lien de réinitialisation qu'un tiers pouvait annuler, mois des frais mensuels vérifié, journal affiché sur 200 lignes.
- Pas encore fait : relecture par des agents indépendants (environ 8), à lancer seulement si Frédéric le demande.
- Limites connues et acceptées : 30 essais ratés bloquent la connexion d'un compte pendant 15 minutes (les appareils déjà connectés ne sont pas touchés) ; Frédéric administre le serveur et la base, donc il a techniquement accès à tout.
