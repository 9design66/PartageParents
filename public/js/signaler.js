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
      copier('Signalements', 'Toute la liste, avec l’état de chacun.', [`Signalements, Suivi des dépenses partagées (version ${donnees().version})`, ...donnees().signalements.map((s, i) =>
        `${i + 1}. ${s.type === 'bug' ? 'Problème' : 'Changement'} (${+s.traite ? 'traité' : 'à traiter'}), ${NOM[s.parent]}, ${enHeure(s.le)}\n${s.texte}\n${s.contexte || ''}`.trim())].join('\n\n'));
      return;
    }
    const { traite, vers, supprimer, remettre } = b.dataset;
    b.disabled = true;
    try {
      if (traite) await api('PUT', `signalements/${+traite}`, { traite: vers === '1' });
      if (supprimer) { await api('DELETE', `signalements/${+supprimer}`); supprimes.set(+supprimer, donnees().signalements.find((s) => +s.id === +supprimer)); }
      if (remettre) { await api('POST', `signalements/${+remettre}/restaurer`); supprimes.delete(+remettre); }
      await recharger();
      lister();
    } catch (err) { erreurDans($('f-signaler'), err.message); b.disabled = false; }
  });
}
/** Supprimés depuis l'ouverture de la fenêtre : encore affichés, pour pouvoir les remettre */
const supprimes = new Map();
function lister() {
  const l = [...donnees().signalements, ...supprimes.values()].sort((a, b) => a.traite - b.traite || b.id - a.id);
  $('l-signalements').innerHTML = !l.length ? '' : `<h3>Déjà signalé</h3>${l.map((s) => supprimes.has(+s.id)
    ? `<article class="signalement"><p class="gris">Signalement supprimé</p><button type="button" class="texte" data-remettre="${+s.id}">Remettre</button></article>`
    : `<article class="signalement">
    <p><b>${s.type === 'bug' ? 'Problème' : 'Changement'}</b>${+s.traite ? ', traité' : ''}</p><p class="note">${esc(s.texte)}</p><p class="gris">${NOM[s.parent]}, ${esc(enHeure(s.le))}</p>
    <div class="rangee"><button type="button" class="texte" data-traite="${+s.id}" data-vers="${+s.traite ? 0 : 1}">${+s.traite ? 'Remettre à traiter' : 'Marquer comme traité'}</button>
    <button type="button" class="texte" data-supprimer="${+s.id}">Supprimer</button></div></article>`).join('')}
    ${donnees().signalements.length ? '<button type="button" id="copier-signalements">Partager ou copier la liste</button>' : ''}`;
}
export function fenetreSignaler() {
  supprimes.clear();
  erreurDans($('f-signaler'), '');
  lister();
  $('dlg-signaler').showModal();
}
