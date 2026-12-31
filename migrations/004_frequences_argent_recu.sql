-- Version 1.2.0 : frais réguliers à la fréquence voulue, argent reçu à partager.

ALTER TABLE depenses MODIFY type ENUM('depense','versement','recette') NOT NULL DEFAULT 'depense';

ALTER TABLE modeles ADD type ENUM('depense','recette') NOT NULL DEFAULT 'depense';

ALTER TABLE modeles ADD tous_les TINYINT NOT NULL DEFAULT 1 COMMENT 'en mois : 1, 2, 3, 6 ou 12';

ALTER TABLE modeles ADD prochain CHAR(7) NULL COMMENT 'prochain mois à noter, AAAA-MM';

UPDATE modeles SET prochain = DATE_FORMAT(DATE_ADD(CONCAT(dernier, '-01'), INTERVAL 1 MONTH), '%Y-%m');

ALTER TABLE modeles MODIFY prochain CHAR(7) NOT NULL COMMENT 'prochain mois à noter, AAAA-MM';

ALTER TABLE modeles DROP COLUMN dernier;
