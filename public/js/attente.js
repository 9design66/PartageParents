// Dépenses notées sans réseau : gardées sur ce téléphone, envoyées dès que possible.
// Chaque ligne garde son identifiant unique (cle) : la renvoyer ne crée jamais de doublon.
import { api } from './api.js';

const CLE = 'tiagoparents-attente-1';
const lire = () => { try { const l = JSON.parse(localStorage.getItem(CLE)); return Array.isArray(l) ? l.filter((a) => a?.corps?.cle) : []; } catch { return []; } };
function ecrire(l) {
  try { l.length ? localStorage.setItem(CLE, JSON.stringify(l)) : localStorage.removeItem(CLE); return true; } catch { return false; }
}

/** Celles de ce parent seulement : sur un téléphone prêté, rien ne part sous le nom de l'autre */
export const enAttente = (parent) => lire().filter((a) => a.parent === parent);
export const aEnvoyer = (parent) => enAttente(parent).filter((a) => !a.refus);
export function mettreEnAttente(parent, corps) {
  if (!ecrire([...lire().filter((a) => a.corps.cle !== corps.cle), { parent, corps }])) throw new Error('Pas de réseau, et ce téléphone refuse de garder la dépense. Réessaie plus tard.');
}
export const retirer = (cle) => ecrire(lire().filter((a) => a.corps.cle !== cle));

let enCours = null;
/** Envoie tout, dans l'ordre. S'arrête à la première coupure. Renvoie le nombre de lignes parties. */
export function envoyer(parent) {
  enCours ??= (async () => {
    let n = 0;
    for (const { corps } of aEnvoyer(parent)) {
      if (!aEnvoyer(parent).some((a) => a.corps.cle === corps.cle)) continue; // retirée entre-temps
      try {
        await api('POST', 'depenses', corps);
        retirer(corps.cle);
        n++;
      } catch (e) {
        if (e.status === 401) throw e;
        if (e.status !== 400 && e.status !== 409) break; // coupure ou serveur indisponible : on réessaiera
        // refusée pour de bon : elle reste affichée, avec la raison
        ecrire(lire().map((a) => (a.corps.cle === corps.cle ? { ...a, refus: e.message } : a)));
      }
    }
    return n;
  })().finally(() => { enCours = null; });
  return enCours;
}
