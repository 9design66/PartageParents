// Signaler un problème ou une idée sur l'appli, et suivre ce qui a été fait.
import { api } from './api.js';
import { $, NOM, enHeure, erreurDans, esc, surEnvoi, toast } from './ui.js';

let donnees, recharger, copier;
export function brancher(d, r, c) {
  donnees = d; recharger = r; copier = c;
  surEnvoi($('f-signaler'), async (f) => {
    const type = f.querySelector('input[name=type]:checked')?.value, texte = $('s-texte').value.trim();
    if (!type) throw new Error('Choisis s’il s’agit d’un problème ou d’une chose à changer.');
    if (!texte) throw new Error('Écris quelques mots pour expliquer.');
    await api('POST', 'signalements', { type, texte, contexte: `Version ${donnees().version}, écran ${innerWidth} x ${innerHeight}, ${navigator.userAgent}`.slice(0, 300) });
    f.reset();
    toast('Envoyé');
    await recharger();
    lister();
  });
  $('l-signalements').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'copier-signalements') {
      const l = donnees().signalements.filter((s) => !+s.traite);
      copier('Signalements à traiter', 'À coller dans une conversation avec Claude.', [`Signalements de l’appli Suivi des dépenses partagées (version ${donnees().version}) :`, ...l.map((s, i) =>
        `${i + 1}. ${s.type === 'bug' ? 'Problème' : 'Changement demandé'} par ${NOM[s.parent]}, ${enHeure(s.le)}\n${s.texte}\n(${s.contexte || 'contexte inconnu'})`)].join('\n\n'));
      return;
    }
    b.disabled = true;
    try { await api('PUT', `signalements/${+b.dataset.traite}`, { traite: b.dataset.vers === '1' }); await recharger(); lister(); } catch (err) { toast(err.message); b.disabled = false; }
  });
}
function lister() {
  const l = donnees().signalements;
  $('l-signalements').innerHTML = !l.length ? '' : `<h3>Déjà signalé</h3>${l.map((s) => `<article class="signalement">
    <p><b>${s.type === 'bug' ? 'Problème' : 'Changement'}</b>${+s.traite ? ', traité' : ''}</p><p class="note">${esc(s.texte)}</p><p class="gris">${NOM[s.parent]}, ${esc(enHeure(s.le))}</p>
    <button type="button" class="texte" data-traite="${+s.id}" data-vers="${+s.traite ? 0 : 1}">${+s.traite ? 'Remettre à traiter' : 'Marquer comme traité'}</button></article>`).join('')}
    ${l.some((s) => !+s.traite) ? '<button type="button" id="copier-signalements">Copier pour Claude</button>' : ''}`;
}
export function fenetreSignaler() {
  erreurDans($('f-signaler'), '');
  lister();
  $('dlg-signaler').showModal();
}
