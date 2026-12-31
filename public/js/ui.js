// Petits outils d'affichage partagés.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Échappe un texte avant de l'insérer dans du HTML. À utiliser pour TOUTE donnée. */
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
/** Texte du journal : espaces insécables, pour ne jamais laisser un guillemet ou un € seul à la ligne */
export const typo = (v) => esc(v).replace(/« /g, '«\u00a0').replace(/ (»|€|:)/g, '\u00a0$1');
export const $ = (id) => document.getElementById(id);
export const NOM = { papa: 'Papa', maman: 'Maman' };

export const eur = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
export const saisie = (c) => (c / 100).toFixed(2).replace('.', ',');
/** « 4 novembre », avec l'année seulement si ce n'est pas l'année en cours */
export function enDate(s, annee = false) {
  if (!s) return '';
  const [a, m, j] = s.split('-').map(Number);
  const d = new Date(a, m - 1, j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...((annee || a !== new Date().getFullYear()) && { year: 'numeric' }) });
  return d.replace(/^1 /, '1er ');
}
export const enHeure = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export const nomMois = (s) => new Date(+s.slice(0, 4), s.slice(5, 7) - 1, 1).toLocaleDateString('fr-FR', { month: 'long' });

/** Identifiant unique d'un envoi : répété après une coupure, il ne crée pas de doublon */
export function cleUnique() {
  const h = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

let minuteur;
export function toast(texte, annuler) {
  const t = $('toast');
  clearTimeout(minuteur);
  t.replaceChildren(Object.assign(document.createElement('span'), { textContent: texte }));
  if (annuler) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'texte', textContent: 'Annuler' });
    b.onclick = () => { t.hidden = true; annuler(); };
    t.append(b);
  }
  t.hidden = false;
  minuteur = setTimeout(() => { t.hidden = true; }, annuler ? 9000 : 4500);
}

/** Message d'erreur dans la fenêtre ouverte (ou en bas d'écran) */
export function erreurDans(zone, texte) {
  const p = zone?.querySelector('.erreur');
  if (!p) { if (texte) toast(texte); return; }
  p.textContent = texte || '';
  p.hidden = !texte;
}

/** Envoi d'un formulaire : bouton bloqué pendant l'envoi, erreur affichée dans le formulaire */
export function surEnvoi(form, action) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = form.querySelector('[type=submit]');
    if (b.disabled) return;
    erreurDans(form, '');
    b.disabled = true;
    try { await action(form); } catch (err) { erreurDans(form, err.message); }
    b.disabled = false;
  });
}

/** Champ mot de passe avec un bouton pour le relire */
export const champMdp = (id, label, auto, min) => `<div><label for="${id}">${label}</label><div class="zone-mdp">
  <input id="${id}" name="${id}" type="password" autocomplete="${auto}" required maxlength="72"${min ? ` minlength="${min}"` : ''}>
  <button type="button" class="voir" data-voir="${id}">Voir</button></div></div>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-voir]');
  if (!b) return;
  const c = $(b.dataset.voir), voir = c.type === 'password';
  c.type = voir ? 'text' : 'password';
  b.textContent = voir ? 'Cacher' : 'Voir';
});
