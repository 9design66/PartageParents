-- Version 1.1.0 : notes plus longues, alertes sur le téléphone, signalements.

ALTER TABLE depenses MODIFY note VARCHAR(1000) NULL;

ALTER TABLE utilisateurs ADD journal_vu INT NOT NULL DEFAULT 0 COMMENT 'dernier changement que ce parent a marqué comme vu';

CREATE TABLE signalements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id INT NOT NULL,
  type ENUM('bug','idee') NOT NULL,
  texte VARCHAR(2000) NOT NULL,
  contexte VARCHAR(300) NULL COMMENT 'version de l appli et navigateur',
  traite TINYINT(1) NOT NULL DEFAULT 0,
  cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE abonnements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id INT NOT NULL,
  empreinte CHAR(64) NOT NULL UNIQUE,
  adresse VARCHAR(1000) NOT NULL COMMENT 'adresse donnée par le navigateur pour prévenir cet appareil',
  cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reglages (
  cle VARCHAR(50) PRIMARY KEY,
  valeur TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
