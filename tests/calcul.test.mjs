// node tests/calcul.test.mjs : le calcul de l'écran, sur les cas communs.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const src = readFileSync(new URL('../public/js/calcul.js', import.meta.url), 'utf8');
const { bilan, lireMontant, moisSuivant } = await import('data:text/javascript,' + encodeURIComponent(src));
for (const c of JSON.parse(readFileSync(new URL('./cas.json', import.meta.url)))) {
  const b = bilan(c.lignes);
  assert.deepEqual([b.montant, b.de], [c.montant, c.de], c.nom);
  console.log('ok  ' + c.nom);
}
for (const [t, v] of [['31,92', 3192], ['1 234.5 €', 123450], ['18', 1800], ['0', 0], ['', null], ['-5', null], ['1,234', null], ['1e3', null]]) assert.equal(lireMontant(t), v, t);
assert.equal(moisSuivant('2026-12'), '2027-01');
assert.equal(moisSuivant('2027-01'), '2027-02');
console.log('ok  montants et mois');
