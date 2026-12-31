-- Version 1.3.0 : « Bien reçu », « Pas d'accord », ajout automatique des frais réguliers, rappel du mois, pictos.

ALTER TABLE depenses ADD categorie VARCHAR(20) NULL COMMENT 'picto choisi à la main ; NULL = deviné d après le nom';

ALTER TABLE depenses ADD recu_le DATETIME NULL COMMENT 'versement : quand l autre parent a confirmé';

ALTER TABLE depenses ADD desaccord_de ENUM('papa','maman') NULL COMMENT 'parent qui conteste la ligne ; NULL = tout va bien';

ALTER TABLE modeles ADD categorie VARCHAR(20) NULL;

ALTER TABLE modeles ADD auto TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = la ligne se crée toute seule le mois venu';

ALTER TABLE reglements ADD recu_le DATETIME NULL COMMENT 'quand celui qui est remboursé a confirmé';

-- tout ce qui existe déjà est considéré comme reçu
UPDATE reglements SET recu_le = cree_le;

UPDATE depenses SET recu_le = cree_le WHERE type = 'versement';

ALTER TABLE utilisateurs ADD rappel TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = rappel au début de chaque mois';

ALTER TABLE utilisateurs ADD rappel_le DATETIME NULL COMMENT 'dernier rappel envoyé, heure de Paris';

-- NULL = fait par l'appli elle-même (ajout automatique)
ALTER TABLE journal MODIFY utilisateur_id INT NULL;

CREATE TABLE messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  depense_id INT NOT NULL,
  utilisateur_id INT NOT NULL,
  texte VARCHAR(500) NOT NULL,
  cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (depense_id) REFERENCES depenses(id) ON DELETE CASCADE,
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
