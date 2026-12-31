<?php
// Copier ce fichier en config.php (dans le même dossier) et le remplir.
// config.php n'est jamais envoyé sur GitHub (voir .gitignore).
return [
    'db' => [
        'host' => 'localhost',
        'name' => 'cpaneluser_partage',   // nom de la base créée dans cPanel
        'user' => 'cpaneluser_partage',   // utilisateur MySQL créé dans cPanel
        'pass' => 'mot-de-passe-mysql',
    ],
    // Titre affiché en haut de l'appli, une fois connecté
    'titre' => 'Comptes partagés',
    // Adresse du site et expéditeur des mails « Mot de passe oublié »
    'url' => 'https://partage.9design66.com',
    'email_expediteur' => 'partage@9design66.com',
    // Code demandé par install.php : en inventer un d'au moins 12 caractères.
    // Sans lui, n'importe qui pourrait créer le premier compte avant toi.
    'code_installation' => '',
    // true uniquement sur la copie de test (affiche les erreurs détaillées)
    'debug' => false,
];
