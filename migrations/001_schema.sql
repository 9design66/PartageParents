-- Structure de départ de la base.
-- Règle : on ne modifie JAMAIS une migration déjà appliquée. Pour changer la
-- structure, on ajoute un nouveau fichier 00X_description.sql (voir CLAUDE.md).
-- Tous les montants sont en centimes (3238 = 32,38 €).

CREATE TABLE utilisateurs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  parent ENUM('papa','maman') NOT NULL UNIQUE,
  identifiant VARCHAR(50) NOT NULL UNIQUE,
  mot_de_passe VARCHAR(255) NULL COMMENT 'NULL tant que le parent n a pas ouvert son invitation',
  email VARCHAR(190) NULL,
  mdp_change_le BIGINT NOT NULL DEFAULT 0,
  cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tentatives_connexion (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ip VARCHAR(45) NOT NULL,
  identifiant VARCHAR(50) NOT NULL,
  le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (ip, le),
  INDEX (identifiant, le)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE acces (
  id INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id INT NULL,
  type ENUM('mdp','invitation') NOT NULL DEFAULT 'mdp',
  empreinte CHAR(64) NULL UNIQUE,
  ip VARCHAR(45) NOT NULL,
  cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expire_le DATETIME NOT NULL,
  utilise_le DATETIME NULL,
  INDEX (ip, cree_le),
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reglements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cle CHAR(36) NOT NULL UNIQUE COMMENT 'évite les doublons quand un envoi est répété',
  de ENUM('papa','maman') NOT NULL,
  montant INT UNSIGNED NOT NULL,
  date DATE NULL,
  moyen VARCHAR(20) NULL,
  repris TINYINT(1) NOT NULL DEFAULT 0,
  cree_par INT NULL,
  cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE depenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cle CHAR(36) NOT NULL UNIQUE,
  type ENUM('depense','versement') NOT NULL DEFAULT 'depense',
  objet VARCHAR(80) NOT NULL,
  montant INT UNSIGNED NOT NULL,
  payeur ENUM('papa','maman') NOT NULL,
  partage ENUM('moitie','total','aucun') NOT NULL DEFAULT 'moitie',
  date DATE NULL,
  note VARCHAR(200) NULL,
  reglement_id INT NULL COMMENT 'NULL = encore à régler',
  version INT NOT NULL DEFAULT 1,
  cree_par INT NULL,
  modifie_par INT NULL,
  cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  supprime_le DATETIME NULL,
  INDEX (reglement_id),
  FOREIGN KEY (reglement_id) REFERENCES reglements(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE modeles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  objet VARCHAR(60) NOT NULL,
  montant INT UNSIGNED NOT NULL,
  payeur ENUM('papa','maman') NOT NULL,
  partage ENUM('moitie','total','aucun') NOT NULL DEFAULT 'moitie',
  dernier CHAR(7) NOT NULL COMMENT 'dernier mois noté, AAAA-MM'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE journal (
  id INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id INT NOT NULL,
  texte VARCHAR(500) NOT NULL,
  le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
