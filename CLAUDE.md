# CLAUDE.md : mémoire du projet « Suivi des dépenses partagées »

Lire en entier avant de modifier quoi que ce soit. Projet construit sur le modèle de `9design66/courses`.

## Contexte

- Appli de Frédéric (GitHub `9design66`) et de la mère de Tiago, séparés. Elle ne comprenait pas le tableau Google Sheets : **la clarté passe avant les fonctions**.
- Hébergée chez o2switch, racine web = `public/`. Adresse : https://tiago.9design66.com, dossier `tiagoparents`. Les fichiers publics ne contiennent aucune donnée. Il ne veut ni « Comptes de Tiago » ni « Partage » comme nom : « Suivi des dépenses partagées », et `tiagoparents` pour le dossier et les noms techniques.
- Il est à l'aise avec cPanel, mais ne code pas l'appli.

## Règles de calcul

- Montants en **centimes entiers**, partout. Jamais de nombre à virgule.
- `part()` : ce que l'autre parent doit pour une ligne. Moitié-moitié (centime impair arrondi au-dessus), à rembourser en entier, ou aucun partage.
- `revient_a()` : la part revient à celui qui a payé, ou à l'autre parent quand c'est de l'argent reçu (`type = 'recette'`, `payeur` = celui qui l'a touché).
- `bilan()` : différence entre ce qui revient à chacun.
- Le calcul existe deux fois, `app/calcul.php` et `public/js/calcul.js`, vérifié avec les mêmes cas (`tests/cas.json`). Changer les deux ensemble, puis `npm test`.
- Le solde n'est jamais stocké. Une ligne est « à régler » tant que `reglement_id` est `NULL`.
- Un remboursement égal au solde crée un `reglements` et y rattache les lignes ouvertes ; un autre montant crée une ligne `versement`. « A déjà viré sa part » (`deja_vire`) crée la ligne et son `reglements` d'un coup. Le serveur refuse (409) si le solde ou le nombre de lignes ne sont plus ceux que le parent a vus.

## Architecture

```
app/bootstrap.php   config, PDO, migrations automatiques, session (30 jours), CSRF
app/calcul.php      part(), bilan()
app/alertes.php     alertes sur le téléphone (Web Push sans bibliothèque), envoyées après la réponse
app/regulier.php    frais automatiques et rappel du mois
tools/quotidien.php tâche Cron, une fois par jour
app/acces.php       liens à usage unique (invitation, mot de passe oublié)
migrations/         structure et reprise du tableau ; appliquées une seule fois, dans l'ordre
public/api.php      API JSON ; table $routes en bas du fichier
public/install.php  premier compte ; demande code_installation, se bloque dès qu'un compte existe
public/js/main.js   écran principal ; attente.js : lignes ajoutées sans réseau ; compte.js : connexion, liens, Mon compte ; alertes.js ; signaler.js ; pictos.js ; ui.js, api.js, calcul.js
public/sw.php       service worker (version reprise de APP_VERSION), affiche les alertes
```

## Graphisme (depuis 1.3.0)

Frédéric est graphiste et refuse tout ce qui sent l'IA. Historique : aplat jaune et balançoire illustrée (1.0) rejetés, compte en T noir et blanc à deux encres (1.1) jugé trop peu structuré. Il a choisi le parti pris actuel sur maquettes le 31/12/2026 (« A prune est super ») :
- **Trois couleurs, un rôle chacune** : prune `--prune` = ce qui est entre les deux (solde, actions, menu), bleu doux `--bleu` = Papa, rose `--rose` = Maman. Le prune est le mélange des deux autres. `--pale` et `--doux` sont des prunes éclaircis. Pas d'autre teinte.
- Les deux colonnes sont des aplats qui se touchent, titrées simplement « Papa » et « Maman ». La colonne dit à qui la part revient.
- **Pictos** : dessinés pour l'appli dans `public/js/pictos.js` (24 x 24, pleins, angles droits). Un par type de dépense, deviné d'après le nom (`deviner()`), modifiable dans la fiche (`categorie`, `NULL` = deviné). Même liste que `CATEGORIES` dans `api.php` (un test le vérifie).
- **Icône** (choisie par lui sur quatre propositions, 1.3.1) : un ticket coupé en deux, bleu et rose, sur fond prune. Fichiers `public/icons/ticket-*.png`. Si elle change encore, changer aussi le nom des fichiers : les téléphones gardent longtemps l'ancienne.
- **Une police**, Archivo variable (`font-stretch` étroit pour les sommes et les titres), hébergée avec l'appli.
- Angles droits, filets fins. Pas de carte, d'ombre, d'arrondi, d'illustration, de capitales, de points médians ni de flèches dans les textes.
- **L'appli parle à celui qui la regarde** : « Maman te doit », « Tu dois » (`quiDoit()`). Seul le récap partagé garde les noms.
- Ajouter et Rembourser toujours en bas de l'écran. Les fenêtres se ferment par une croix en haut à droite, jamais par un bouton « Fermer » en bas.
- Il a refusé (31/12/2026) : photo du ticket (« pas eu besoin depuis 4 ans »), bilan annuel, formulaire d'ajout raccourci. Ne pas les reproposer.

## Frais et aides réguliers

- Table `modeles` : `tous_les` en mois (1, 2, 3, 6, 12) et `prochain` (AAAA-MM).
- `auto = 0` : un parent touche « Ajouter janvier » (jamais « Noter » : Frédéric a demandé le même mot que le bouton du bas), vérifie, enregistre ; `prochain` avance alors de `tous_les` mois. Le serveur refuse (409) un mois qui n'est pas celui attendu, pour éviter les doublons.
- `auto = 1` : la ligne se crée toute seule quand le mois arrive (`ajouter_auto()` dans `app/regulier.php`), à l'ouverture de l'appli ou par la tâche quotidienne. `cree_par` et l'auteur du journal valent alors `NULL`.
- `dernier` et `mensuel` dans l'API ne servent qu'aux téléphones encore en version 1.1 : à retirer dans une prochaine version.
- Quand la forme des données de `GET /api/etat` change, changer le numéro de `COPIE` dans `main.js`.

## Accords entre les parents (depuis 1.3.0)

- **« Bien reçu »** : `recu_le` sur `reglements` et sur les lignes `versement`. Seul celui qui touche l'argent confirme (403 sinon) ; s'il l'a noté lui-même, c'est confirmé d'office. Ne change jamais le solde.
- **« Pas d'accord »** : `depenses.desaccord_de` + table `messages`. Sur une ligne ouverte seulement. La ligne compte toujours dans le solde. Seul celui qui conteste peut clore ; un remboursement total clôt aussi. Proposé sur les lignes que l'autre a créées ou modifiées en dernier.

## Hors ligne et réseau faible (depuis 1.4.0)

- `public/js/attente.js` : les lignes ajoutées sans réseau (ou sans réponse en 6 s) sont gardées dans `localStorage` (`tiagoparents-attente-1`), par parent, et envoyées dans l'ordre par `vider()` après chaque chargement réussi. Essai toutes les 20 s tant que l'appli est à l'écran.
- Pas de doublon : la ligne garde sa `cle`, que le serveur reconnaît (`depenses.cle` unique), même si la première réponse s'est perdue.
- Refus 400 ou 409 : la ligne reste affichée avec la raison, jusqu'à « Retirer ». Session expirée : elle est gardée et part après la connexion. Se déconnecter est refusé tant qu'il en reste.
- Ouverture : la copie s'affiche tout de suite, boutons compris, sans attendre le serveur ; un bandeau prévient au bout de 2,5 s. Ne pas remettre d'appel bloquant avant `rendre()` dans `demarrer()`.

## Alertes

- **Rappel du mois** : `tools/quotidien.php`, lancé par une tâche Cron quotidienne (voir README), entre le 1er et le 7, une fois par parent (`utilisateurs.rappel`, `rappel_le`). `/api/nouveautes` renvoie `rappel` pendant 24 h ; `sw.php` ne l'affiche qu'une fois par téléphone.
- L'alerte envoyée est **vide** : `sw.php` va chercher le texte sur `/api/nouveautes` avec la session du parent. Rien ne passe par Google ou Apple, et un téléphone déconnecté n'affiche qu'un message général.
- `noter()` déclenche l'alerte ; elle part après la réponse, et seulement si l'écriture a réussi. Une alerte ratée ne bloque jamais une dépense.
- Clés du site créées une seule fois, en base (`reglages`, clé `push`). Les perdre oblige chacun à réactiver ses alertes.
- Le serveur n'appelle que les services de `HOTES_PUSH` (sinon un parent pourrait lui faire appeler n'importe quelle adresse).

## Tester avant de pousser

Tout part d'une copie de test locale, jamais du site en ligne. Il faut PHP, Node, MariaDB et Python avec Playwright (présents dans l'espace de travail de Claude).

```bash
tests/navigateur/preparer.sh vider        # base vide + serveur de test ; à relancer avant chaque script ci-dessous
npm test && npm run test:api              # calculs, puis toutes les routes et la sécurité
python3 tests/navigateur/parcours.py      # parcours complet à deux comptes, images dans tests/navigateur/captures/
python3 tests/navigateur/reseau.py        # hors ligne, réseau faible, doublons
python3 tests/navigateur/alertes.py       # activation des alertes
tests/navigateur/mise-a-jour.sh <commit>  # ouvre une base de l'ancienne version avec la nouvelle : rien ne doit changer
tests/navigateur/preparer.sh arreter
```

- `preparer.sh` vide la base : il refuse de démarrer si `config/config.php` n'est pas celui de la copie de test. Ne jamais affaiblir ce contrôle.
- `npm run test:api` change le mot de passe et bloque des connexions : relancer `preparer.sh vider` ensuite.
- Toujours regarder les captures : Frédéric juge d'abord à l'œil.
- `tests/navigateur/pictos.py` dessine la planche des pictos, `tools/icone.py` les icônes de l'appli.
- Maquettes de couleurs montrées à Frédéric : https://claude.ai/artifact/2ygggT4pWN7vgNyyE2TKXU (privé, « Tons A : prune » est celle retenue).

## État au 01/01/2027

- Version 1.4.1 en service. Jamais vérifié sur un vrai téléphone par Claude : bouton Partager, arrivée d'une alerte, rappel du mois, mode avion. Demander à Frédéric ce qu'il en est.
- Deux tâches Cron attendues dans cPanel (voir README) : `git pull` toutes les 5 minutes, et `tools/quotidien.php` une fois par jour. Il n'a pas confirmé les avoir créées.
- Aucune demande en attente.

## Travailler sur un signalement

Frédéric utilise Menu → Signaler → « Partager ou copier la liste » et colle le texte dans une conversation (il ne veut pas voir le nom de Claude dans l'appli). Traiter chaque point, augmenter la version, compléter le CHANGELOG, tester, pousser sur `main`, puis le dire simplement.

## Règles à respecter

1. **Ne jamais modifier une migration déjà en ligne** : ajouter `migrations/00X_description.sql`. Une instruction SQL se termine par `;` en fin de ligne.
2. **Sécurité** :
   - toute donnée insérée dans du HTML passe par `esc()` ; tout SQL passe par `q()` avec des paramètres ;
   - toute saisie passe par `texte()`, `montant()`, `parmi()` ou `jour()` ;
   - toute route non publique exige la connexion, et le jeton CSRF si ce n'est pas un GET ;
   - la politique CSP interdit scripts et styles écrits dans la page : pas de `style="…"` ni de `onclick="…"`, pas de fichier venu d'un autre site.
3. **Les deux parents ont exactement les mêmes droits.** Aucun ne peut réinitialiser ou lire le compte de l'autre.
   Toute écriture passe par `noter()` dans la même transaction : rien ne change sans que l'autre le voie.
   L'appli doit rester introuvable et fermée : pas d'inscription, deux comptes au maximum (`parent` unique en base), `noindex` partout, `install.php` en 404 après l'installation.
4. **Mise en ligne** (dès que `public/`, `app/` ou `migrations/` change) : augmenter `APP_VERSION`, compléter `CHANGELOG.md`, ajouter tout nouveau fichier JS ou CSS à `FICHIERS` dans `public/sw.php`. Pousser sur `main` = mettre en ligne : tester avant.
5. **Simplicité** : ni framework ni compilation. Interface en français, tutoiement, cibles de 44 px, une couleur par parent (`--bleu`, `--rose`).
6. Mot de passe perdu sans e-mail de secours : seul Frédéric peut dépanner, depuis phpMyAdmin (`UPDATE utilisateurs SET mot_de_passe = NULL WHERE parent = 'maman'`), puis « Créer le lien » dans l'appli.
7. Hors ligne : ajouter est possible, modifier et rembourser non. Une ligne en attente est montrée à part, **jamais dans le solde** : ne pas laisser croire qu'une dépense est partagée alors qu'elle ne l'est pas.

## Audit de sécurité (31/12/2026, avant mise en ligne)

- Relecture complète par une seule session (celle qui a écrit le code), méthode « diff review » du skill `security-audit`. Aucun défaut critique, élevé ou moyen ; 5 mineurs, corrigés dans la 1.0.0 : limite d'essais par bloc IPv6 /64, essai enregistré avant comptage, lien de réinitialisation qu'un tiers pouvait annuler, mois des frais mensuels vérifié, journal affiché sur 200 lignes.
- 1.3.0 : relecture des changements par la même session (nouvelles routes, écriture lors d'un GET `etat`, script hors de `public/`), rien à signaler.
- Pas encore fait : relecture par des agents indépendants (environ 8), à lancer seulement si Frédéric le demande.
- Limites connues et acceptées : 30 essais ratés bloquent la connexion d'un compte pendant 15 minutes (les appareils déjà connectés ne sont pas touchés) ; Frédéric administre le serveur et la base, donc il a techniquement accès à tout.
