-- Version 1.2.1 : un signalement supprimé est masqué, pour pouvoir le remettre.

ALTER TABLE signalements ADD supprime_le DATETIME NULL;
