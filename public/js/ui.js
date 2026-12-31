// Petits outils d'affichage partagés.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Échappe un texte avant de l'insérer dans du HTML. À utiliser pour TOUTE donnée. */
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const $ = (id) => document.getElementById(id);
export const NOM = { papa: 'Papa', maman: 'Maman' };

export const eur = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
export const saisie = (c) => (c / 100).toFixed(2).replace('.', ',');
export function enDate(s) {
  if (!s) return '';
  const [a, m, j] = s.split('-').map(Number);
  return new Date(a, m - 1, j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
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
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'nu', textContent: 'Annuler' });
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

const OEIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="barre" d="M4 4l16 16"/></svg>';
/** Champ mot de passe avec un œil pour l'afficher */
export const champMdp = (id, label, auto, min) => `<div><label for="${id}">${label}</label><div class="zone-mdp">
  <input id="${id}" name="${id}" type="password" autocomplete="${auto}" required maxlength="72"${min ? ` minlength="${min}"` : ''}>
  <button type="button" class="oeil" data-oeil="${id}" aria-label="Afficher le mot de passe" aria-pressed="false">${OEIL}</button></div></div>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-oeil]');
  if (!b) return;
  const voir = b.getAttribute('aria-pressed') !== 'true';
  $(b.dataset.oeil).type = voir ? 'text' : 'password';
  b.setAttribute('aria-pressed', voir);
});
