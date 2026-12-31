// Le calcul, en centimes. Même règle que app/calcul.php : les deux sont vérifiés
// avec les mêmes cas (tests/cas.json). Changer l'un = changer l'autre.
export const autre = (p) => (p === 'papa' ? 'maman' : 'papa');

/** Ce que l'autre parent doit à celui qui a payé, pour une ligne */
export function part(r) {
  if (r.type === 'versement' || r.partage === 'total') return r.montant;
  return r.partage === 'aucun' ? 0 : Math.floor((r.montant + 1) / 2);
}

/** Avances de chacun, et qui doit combien à qui */
export function bilan(lignes) {
  const a = { papa: 0, maman: 0 };
  for (const r of lignes) a[r.payeur] += part(r);
  const d = a.papa - a.maman;
  return { ...a, montant: Math.abs(d), de: d >= 0 ? 'maman' : 'papa', a: d >= 0 ? 'papa' : 'maman' };
}

/** « 31,92 », « 1 234.5 € » -> centimes ; null si ce n'est pas un montant */
export function lireMontant(t) {
  const s = t.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.');
  return /^\d{1,5}(\.\d{1,2})?$/.test(s) ? Math.round(parseFloat(s) * 100) : null;
}

const deux = (n) => String(n).padStart(2, '0');
export const aujourdhui = (d = new Date()) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
/** « 2026-12 » -> « 2027-01 » */
export function moisSuivant(s) {
  const [a, m] = s.split('-').map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${deux(m + 1)}`;
}
