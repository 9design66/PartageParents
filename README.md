# Partage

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
   mkdir -p ~/appli-partage && cd ~/appli-partage && git init -q
   git remote add origin git@github-partage:9design66/PartageParents.git
   git fetch origin && git checkout -f -B main --track origin/main
   chmod -R u=rwX,go=rX . && mkdir -p storage/sessions && chmod 700 storage/sessions
   ```

### 2. Sous-domaine

cPanel → **Domaines** → `tiago.9design66.com` → *Gérer* → racine du document : **`appli-partage/public`**. Seul ce dossier est visible depuis le web. Vérifier que le certificat HTTPS couvre le sous-domaine.

### 3. PHP

cPanel → **Sélectionner une version de PHP** : 8.1 ou plus, avec `pdo_mysql` et `mbstring`.

### 4. Base de données

cPanel → **Bases de données MySQL** : une base (par exemple `design66_partage`) et un utilisateur dédié, avec **tous les privilèges** sur cette base seulement.

### 5. Configuration

Copier `config/config.sample.php` en `config/config.php` et remplir la base, l'utilisateur, le mot de passe, le titre (« Comptes de Tiago ») et un **code d'installation** d'au moins 12 caractères. Puis, dans le Terminal : `chmod 600 ~/appli-partage/config/config.php`.

### 6. Créer son compte

Ouvrir https://tiago.9design66.com/install.php, entrer le code d'installation et créer son compte. Les lignes du tableau sont déjà là. La page se désactive ensuite toute seule.

### 7. Inviter l'autre parent

Dans l'appli : **Créer le lien**, puis l'envoyer par message. Il sert une fois, pendant 7 jours. L'autre parent choisit son mot de passe, que personne d'autre ne connaît.

### 8. Sur le téléphone

Android (Chrome) : menu ⋮ → **Installer l'application**. iPhone (Safari) : bouton Partager → **Sur l'écran d'accueil**.

## Mettre à jour l'appli

Ajouter le dossier `appli-partage` à la tâche Cron qui met déjà à jour Courses et Cubermaster : ce qui est poussé sur `main` est alors en ligne dans les 5 minutes. Les changements de base s'appliquent tout seuls.

## Tester en local

```bash
# base MariaDB/MySQL locale VIDE, puis config/config.php avec code_installation 'code-de-test-123'
npm test
PHP_CLI_SERVER_WORKERS=6 php -S 127.0.0.1:8080 -t public tools/dev-router.php
npm run test:api
```

## Sauvegardes

- o2switch sauvegarde fichiers et bases (JetBackup dans cPanel).
- Mon compte → *Télécharger le tableau* : toutes les lignes en CSV.
