# Suivi des dépenses partagées

Appli perso pour les dépenses partagées entre deux parents : qui a payé quoi, et qui doit combien à qui. Elle remplace le tableau « AchatsTiago ».

- Adresse : https://tiago.9design66.com
- Technique : PHP 8.1+ et MySQL/MariaDB, interface en JavaScript sans compilation, installable sur téléphone (PWA). Même modèle que Courses.

## Installation sur o2switch (première fois)

### 1. Récupérer le code sur le serveur

1. GitHub → dépôt `PartageParents` → *Settings* → *Deploy keys* → *Add deploy key*, sans « Allow write access ». GitHub refuse une clé déjà utilisée sur un autre dépôt : il en faut une nouvelle, dédiée. Dans le Terminal cPanel :
   ```bash
   ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_partage && cat ~/.ssh/id_partage.pub
   cat >> ~/.ssh/config <<'FIN'

   Host github-partage
     Hostname ssh.github.com
     Port 443
     User git
     IdentityFile ~/.ssh/id_partage
     IdentitiesOnly yes
   FIN
   chmod 600 ~/.ssh/config
   ```
   Copier la ligne `ssh-ed25519 …` affichée dans GitHub, puis vérifier : `ssh -T git@github-partage` (répondre `yes` la première fois).
2. Toujours dans le Terminal (marche aussi si le dossier existe déjà) :
   ```bash
   mkdir -p ~/tiagoparents && cd ~/tiagoparents && git init -q
   git remote add origin git@github-partage:9design66/PartageParents.git
   git fetch origin && git checkout -f -B main --track origin/main
   chmod -R u=rwX,go=rX . && mkdir -p storage/sessions && chmod 700 storage/sessions
   ```
   Le dossier `tiagoparents` apparaît alors à la racine du compte, à côté de `appli-courses`.

### 2. Sous-domaine

cPanel → **Domaines** → `tiago.9design66.com` → *Gérer* → racine du document : **`tiagoparents/public`**. Seul ce dossier est visible depuis le web. Vérifier que le certificat HTTPS couvre le sous-domaine.

### 3. PHP

cPanel → **Sélectionner une version de PHP** : 8.1 ou plus, avec `pdo_mysql`, `mbstring`, `curl` et `openssl` (les deux derniers pour les alertes).

### 4. Base de données

cPanel → **Bases de données MySQL** : une base (par exemple `design66_partage`) et un utilisateur dédié, avec **tous les privilèges** sur cette base seulement.

### 5. Configuration

Copier `config/config.sample.php` en `config/config.php` et remplir la base, l'utilisateur, le mot de passe et un **code d'installation** d'au moins 12 caractères. Puis, dans le Terminal : `chmod 600 ~/tiagoparents/config/config.php`.

### 6. Créer son compte

Ouvrir https://tiago.9design66.com/install.php, entrer le code d'installation et créer son compte. Les lignes du tableau sont déjà là. La page répond ensuite « introuvable ».

### 7. Inviter l'autre parent

Dans l'appli : **Créer le lien**, puis l'envoyer par message. Il sert une fois, pendant 7 jours. L'autre parent choisit son mot de passe, que personne d'autre ne connaît.

### 8. Sur le téléphone

Android (Chrome) : menu ⋮ → **Installer l'application**. iPhone (Safari) : bouton Partager → **Sur l'écran d'accueil**.

Puis Menu → **Alertes sur ce téléphone** → Activer. Sur iPhone, les alertes ne marchent que dans l'appli installée (iOS 16.4 ou plus).

## Mettre à jour l'appli

À la main, dans le Terminal : `cd ~/tiagoparents && git pull --ff-only`.

Tout seul : cPanel → **Tâches Cron** → *Ajouter une nouvelle tâche*, « Toutes les 5 minutes » (`*/5 * * * *`), commande :

```bash
umask 022; cd /home/design66/tiagoparents && git pull -q --ff-only >> /home/design66/logs/maj-tiagoparents.log 2>&1
```

Ce qui est poussé sur `main` est alors en ligne dans les 5 minutes. Les changements de base s'appliquent tout seuls.

## Rappel du mois et frais automatiques

cPanel → **Tâches Cron** → *Ajouter une nouvelle tâche*, « Une fois par jour », heure 9 et minute 0 (`0 9 * * *`), commande :

```bash
/usr/local/bin/php /home/design66/tiagoparents/tools/quotidien.php >> /home/design66/logs/maj-tiagoparents.log 2>&1
```

Le 1er du mois, chaque parent qui a activé les alertes reçoit le solde et les frais à ajouter. Chacun peut couper le sien : Menu → *Alertes et rappel du mois*. Pour vérifier la commande, la lancer une fois dans le Terminal : elle affiche la date et ce qu'elle a fait.

Sans cette tâche, seuls les rappels manquent : les frais « ajoutés tout seuls » le sont aussi à l'ouverture de l'appli.

## Tester en local

```bash
tests/navigateur/preparer.sh vider   # crée la base et la configuration de test, puis lance http://127.0.0.1:8080
npm test && npm run test:api
```

Les autres scripts (parcours sur téléphone simulé, coupures de réseau, mise à jour) sont décrits dans `CLAUDE.md`.

## Sauvegardes

- o2switch sauvegarde fichiers et bases (JetBackup dans cPanel).
- Mon compte → *Télécharger le tableau* : toutes les lignes en CSV.
