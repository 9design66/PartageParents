-- Reprise du tableau « AchatsTiago » au 31/12/2026 : 22 lignes soldées, 3 encore à régler,
-- et les deux frais qui reviennent chaque mois. Solde attendu : Maman doit 31,92 € à Papa.

INSERT INTO reglements (id, cle, de, montant, date, moyen, repris) VALUES (1, 'reprise', 'maman', 0, NULL, NULL, 1);

INSERT INTO depenses (cle, objet, montant, payeur, partage, date, note, reglement_id) VALUES
  ('reprise-s01', 'Théâtre', 8500, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s02', 'Cadeau Noam', 2500, 'maman', 'moitie', NULL, NULL, 1),
  ('reprise-s03', 'Fournitures scolaires', 0, 'papa', 'aucun', NULL, 'Pas de partage, je prends, tu as pris des tennis, je voulais en prendre', 1),
  ('reprise-s04', 'Cadeau Maceo', 2100, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s05', 'Coiffeur 24/07', 1800, 'maman', 'moitie', NULL, NULL, 1),
  ('reprise-s06', 'Coiffeur 05/09', 1800, 'maman', 'moitie', NULL, NULL, 1),
  ('reprise-s07', 'Téléphone Tiago', 7000, 'papa', 'moitie', NULL, 'Tél. pas acheté mais 35€ dans le virement effectué', 1),
  ('reprise-s08', 'Cadeau Mathilde', 2200, 'maman', 'moitie', '2026-09-06', NULL, 1),
  ('reprise-s09', 'Photo de classe', 1500, 'maman', 'moitie', NULL, NULL, 1),
  ('reprise-s10', 'Livre Français 5ème', 660, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s11', 'Cadeau Elia', 2300, 'maman', 'moitie', '2026-10-18', NULL, 1),
  ('reprise-s12', 'Nouveau tel', 6700, 'maman', 'moitie', '2026-10-18', NULL, 1),
  ('reprise-s13', 'Coque + protège écran', 2000, 'maman', 'moitie', '2026-10-18', NULL, 1),
  ('reprise-s14', 'Adoucisseur septembre', 3238, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s15', 'Adoucisseur octobre', 3238, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s16', 'Adoucisseur novembre', 3238, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s17', 'Adoucisseur décembre', 3238, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s18', 'Forfait Tiago octobre', 1300, 'maman', 'moitie', NULL, NULL, 1),
  ('reprise-s19', 'Forfait Tiago novembre', 1300, 'maman', 'moitie', NULL, NULL, 1),
  ('reprise-s20', 'Forfait Tiago décembre', 1300, 'maman', 'moitie', NULL, NULL, 1),
  ('reprise-s21', 'Cadeau Dorian', 2000, 'papa', 'moitie', NULL, NULL, 1),
  ('reprise-s22', 'Coiffeur', 1800, 'maman', 'moitie', '2026-11-04', NULL, 1),
  ('reprise-s23', 'Coiffeur décembre', 1800, 'maman', 'moitie', NULL, NULL, NULL),
  ('reprise-i01', 'Dû erreur wero', 2600, 'papa', 'total', NULL, NULL, NULL),
  ('reprise-i02', 'PIJ décembre', 1492, 'papa', 'total', NULL, NULL, NULL);

INSERT INTO modeles (objet, montant, payeur, partage, dernier) VALUES
  ('Adoucisseur', 3238, 'papa', 'moitie', '2026-12'),
  ('Forfait Tiago', 1300, 'maman', 'moitie', '2026-12');
