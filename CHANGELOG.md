# Journal des versions

## 1.4.1 (02/01/2027)

- Frais réguliers : le bouton « Noter janvier » devient « Ajouter janvier », et le rappel du mois dit « À ajouter ». Le même mot partout.

## 1.4.0 (01/01/2027)

- **Ajouter sans réseau** : la dépense est gardée sur le téléphone, affichée à part sous « Pas encore envoyé », sans compter dans le solde. Elle part toute seule quand l'appli est ouverte avec du réseau, sans doublon. « Noter » un frais régulier marche aussi.
- **Réseau faible** : les boutons sont là dès l'ouverture, au lieu de manquer une quinzaine de secondes. Un bandeau prévient quand la mise à jour traîne.

## 1.3.1 (31/12/2026)

- Nouvelle icône : un ticket coupé en deux, une moitié bleue et une moitié rose. Reprise sur l'écran de connexion et dans les alertes.

## 1.3.0 (31/12/2026)

- **Nouveau graphisme** : prune pour le solde et les boutons, bleu doux pour Papa, rose pour Maman. Titre plus petit, colonnes « Papa » et « Maman », moins de texte. Nouvelle icône.
- **Pictos** : un par type de dépense, choisi d'après le nom. On peut le changer en touchant le picto dans la fiche.
- **Partager** : le récap, les signalements et le lien d'invitation partent par WhatsApp, SMS ou mail. « Copier » reste à côté.
- **L'appli parle à chacun** : « Maman te doit 31,92 € » pour l'un, « Tu dois 31,92 € à Papa » pour l'autre. Toucher le solde montre le calcul.
- **« Bien reçu »** : celui qui est remboursé confirme d'un geste.
- **« Pas d'accord »** : on conteste une ligne avec un mot d'explication, l'autre répond, et tout reste sur la dépense.
- **Frais réguliers ajoutés tout seuls** : une case à cocher sur chaque frais. Sinon, le bouton « Noter » reste.
- **Rappel du mois** : le 1er, une alerte avec le solde et les frais à noter (demande une tâche Cron, voir README). Chacun peut couper le sien.
- « On fait comment ? » devient une liste déroulante, sur moitié-moitié par défaut.
- Ajouter et Rembourser toujours en bas de l'écran, et une croix en haut à droite pour fermer le menu et les fenêtres.

## 1.2.1 (31/12/2026)

- **Signalements** : « Supprimer », que le signalement soit traité ou non, avec « Remettre » tant que la fenêtre est ouverte.
- Le bouton s'appelle maintenant « Copier les signalements » et copie toute la liste, avec l'état de chacun.

## 1.2.0 (31/12/2026)

- **Fréquence au choix** pour les frais réguliers : chaque mois, tous les 2 mois, chaque trimestre, semestre ou année. « Modifier ou arrêter » change le montant, la fréquence, la prochaine fois ou qui paie. Arrêter ne supprime que le rappel, jamais les dépenses déjà notées.
- **Argent reçu** (prime de rentrée, bourse, mutuelle) : on indique qui l'a touché, et la part qui revient à l'autre se calcule. Peut aussi être régulier.
- **« A déjà viré sa part »** : la ligne va directement dans « Déjà réglé », sans toucher au solde.
- Les deux colonnes s'appellent maintenant « Revient à Papa » et « Revient à Maman ». Chaque ligne dit qui a payé ou reçu.
- Tout remboursement noté peut s'annuler, pas seulement le dernier.
- L'appli se recharge toute seule quand une nouvelle version est installée.

## 1.1.1 (31/12/2026)

- **Appli introuvable** : consignes aux moteurs de recherche renforcées (ni résultat, ni extrait, ni image, ni copie en cache).
- **Aucun compte en plus** : la page d'installation répond « introuvable » dès que le premier compte existe. La base elle-même n'accepte que deux comptes, un par parent.

## 1.1.0 (31/12/2026)

- **Nouveau nom** : « Suivi des dépenses partagées » (« Dépenses » sous l'icône du téléphone).
- **Nouveau graphisme** : un compte en T (à gauche ce que Papa a payé, à droite ce que Maman a payé) et deux encres superposées qui montrent ce qui se compense et ce qui reste dû. Une seule police, angles droits, ni carte ni illustration.
- **Notes** : jusqu'à 1 000 caractères, sur plusieurs lignes, visibles sous la dépense. Une ligne déjà réglée peut aussi recevoir une note (toucher la ligne).
- **Alertes sur le téléphone** quand l'autre parent ajoute, change ou rembourse quelque chose, même appli fermée. À activer sur chaque téléphone.
- **Depuis ta dernière visite** : les changements de l'autre parent, en haut de l'écran, jusqu'à « J'ai vu ».
- **Signaler un problème ou une idée** (Menu) : suivi partagé, et bouton « Copier pour Claude ».

## 1.0.0 (31/12/2026)

Première version, sur le modèle de Courses.

- **Le solde en une phrase** (« Maman doit 31,92 € à Papa »), une balançoire qui penche du côté de celui qui a le plus avancé, et le calcul expliqué dessous.
- **Dépenses** : moitié-moitié, à rembourser en entier, ou sans partage. Le résultat s'affiche avant d'enregistrer.
- **Remboursements** : en totalité (les lignes passent dans « Déjà réglé ») ou en partie.
- **Frais mensuels** : un bouton « Noter janvier » avec le montant du mois d'avant.
- **Récap à envoyer** : le détail en texte, à coller dans un message.
- **Derniers changements** : tout ajout, modification ou suppression est visible des deux parents, avec son auteur.
- **Deux comptes** avec les mêmes droits. L'autre parent reçoit un lien et choisit son mot de passe.
- Reprise du tableau « AchatsTiago » au 31/12/2026 : 25 lignes et 2 frais mensuels.
