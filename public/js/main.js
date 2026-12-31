// Démarrage et écran principal.
import { api, setCsrf, ErreurReseau } from './api.js';
import { aujourdhui, autre, bilan, lireMontant, moisSuivant, part } from './calcul.js';
import { $, NOM, cleUnique, enDate, erreurDans, esc, eur, nomMois, saisie, surEnvoi, toast } from './ui.js';
import { connexion, fenetreCompte, jetonDuLien, ouvrirLien } from './compte.js';

const COPIE = 'partage-etat';
const MODE = { moitie: 'moitié-moitié', total: 'à rembourser en entier', aucun: 'pas de partage' };
let S = null;            // données du serveur
let ouvertes = [];       // lignes encore à régler
let solde = bilan([]);
let horsLigne = false;
let edition = null, modele = null, cle = null;

// ---------- Données ----------
function garder() { try { localStorage.setItem(COPIE, JSON.stringify(S)); } catch { /* stockage indisponible */ } }
function oublier() { S = null; try { localStorage.removeItem(COPIE); } catch { /* */ } }
function copie() { try { const c = JSON.parse(localStorage.getItem(COPIE)); return c?.depenses && c.journal ? c : null; } catch { return null; } }

async function charger() {
  try {
    S = await api('GET', 'etat');
    horsLigne = false;
    garder();
  } catch (e) {
    if (e.status === 401) return sortir();
    if (!(e instanceof ErreurReseau)) throw e;
    S = S || copie();
    horsLigne = true;
    if (!S) throw new Error('Pas de réseau, et aucune copie n’est encore enregistrée sur ce téléphone.');
  }
  rendre();
}
function sortir() {
  oublier();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('hors-ligne').hidden = true;
  connexion(entrer);
}

// ---------- Affichage ----------
const phraseSolde = () => (solde.montant ? `${NOM[solde.de]} doit ${eur(solde.montant)} à ${NOM[solde.a]}` : 'Tout est réglé');

function ligne(r, modifiable) {
  const p = r.payeur, o = autre(p), v = r.type === 'versement', c = part(r);
  const titre = v ? `Versement de ${NOM[p]} à ${NOM[o]}` : esc(r.objet);
  const detail = v ? [enDate(r.date)] : [`${eur(r.montant)} payés par ${NOM[p]}`, MODE[r.partage], enDate(r.date)];
  const droite = !c ? 'rien à rendre' : v ? 'déjà versé' : modifiable ? `${NOM[o]} doit` : `part de ${NOM[o]}`;
  return `<article class="ligne"><div><h3>${titre}</h3><p class="detail">${detail.filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join(' · ')}</p>
    ${r.note ? `<p class="note">${esc(r.note)}</p>` : ''}
    ${modifiable && !horsLigne ? `<button type="button" class="nu" data-${v ? 'suppr' : 'modif'}="${+r.id}" aria-label="${v ? 'Supprimer' : 'Modifier'} ${titre}">${v ? 'Supprimer' : 'Modifier'}</button>` : ''}</div>
    <p class="du ${c ? (v ? p : o) : 'doux'}">${droite}${c ? `<b>${eur(c)}</b>` : ''}</p></article>`;
}

function dessiner() {
  const max = Math.max(solde.papa, solde.maman, 1);
  for (const p of ['papa', 'maman']) {
    const h = 64 + 42 * solde[p] / max, y = 144 - h;
    $(`r-${p}`).setAttribute('y', y);
    $(`r-${p}`).setAttribute('height', h);
    $(`n-${p}`).setAttribute('y', y + h / 2 - 6);
    $(`v-${p}`).setAttribute('y', y + h / 2 + 22);
    $(`v-${p}`).textContent = eur(solde[p]);
  }
  const e = solde.maman - solde.papa;
  $('planche').style.transform = `rotate(${e ? Math.sign(e) * (4 + 7 * Math.abs(e) / max) : 0}deg)`;
}

function rendre() {
  if (!S) return;
  ouvertes = S.depenses.filter((d) => d.reglement_id === null);
  solde = bilan(ouvertes);
  $('porte').hidden = true;
  $('porte').replaceChildren();
  $('appli').hidden = false;
  document.body.classList.remove('page-seule');
  $('hors-ligne').hidden = !horsLigne;
  $('nom').textContent = document.title = S.titre;
  $('phrase').textContent = phraseSolde();
  const mot = (p) => (ouvertes.some((r) => r.type === 'versement' && r.payeur === p) ? 'avancé ou versé' : 'avancé');
  $('explique').textContent = !solde.papa && !solde.maman ? 'Aucun des deux ne doit rien à l’autre.'
    : `Papa a ${mot('papa')} ${eur(solde.papa)} pour Maman. Maman a ${mot('maman')} ${eur(solde.maman)} pour Papa. ${solde.montant ? `La différence, c’est ${eur(solde.montant)}.` : 'Les deux se compensent.'}`;
  dessiner();
  $('b-ajout').hidden = horsLigne;
  $('b-regle').hidden = horsLigne || !ouvertes.length;
  $('nb-ouvertes').textContent = ouvertes.length ? `${ouvertes.length} ligne${ouvertes.length > 1 ? 's' : ''} en attente` : '';
  $('liste').innerHTML = ouvertes.map((r) => ligne(r, true)).join('') || '<p class="vide doux">Rien en attente. La prochaine dépense ajoutée apparaîtra ici.</p>';
  $('mensuel').hidden = !S.modeles.length || horsLigne;
  $('modeles').innerHTML = S.modeles.map((m) => `<article class="ligne"><div><h3>${esc(m.objet)}</h3>
    <p class="detail"><span>${eur(m.montant)} payés par ${NOM[m.payeur]}</span> · <span>${MODE[m.partage]}</span></p>
    <button type="button" class="nu" data-retirer="${+m.id}" aria-label="Retirer ${esc(m.objet)} des frais mensuels">Retirer</button></div>
    <button type="button" data-noter="${+m.id}">Noter ${nomMois(moisSuivant(m.dernier))}</button></article>`).join('');
  $('inviter').hidden = S.autre_actif || horsLigne;
  $('t-inviter').textContent = `${NOM[autre(S.utilisateur.parent)]} n’a pas encore son accès`;
  histoire();
  $('journal').innerHTML = S.journal.map((j) => `<article class="ligne"><div><p><b class="${j.parent}">${NOM[j.parent]}</b> ${esc(j.texte)}</p>
    <p class="detail">${esc(new Date(j.le).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}</p></div></article>`).join('')
    || '<p class="vide doux">Aucun changement pour le moment.</p>';
  if ($('dlg-regler').open) aideRegler();
}

function histoire() {
  const q = $('cherche').value.trim().toLowerCase(), der = S.reglements[0];
  let n = 0;
  $('lots').innerHTML = S.reglements.map((l) => {
    const toutes = S.depenses.filter((d) => d.reglement_id === l.id);
    n += toutes.length;
    const vues = q ? toutes.filter((r) => `${r.objet} ${r.note || ''}`.toLowerCase().includes(q)) : toutes;
    if (!vues.length) return '';
    const t = l.repris ? 'Soldé avant l’appli, repris du tableau' : l.montant ? `${NOM[l.de]} a remboursé ${eur(l.montant)} à ${NOM[autre(l.de)]}` : 'Comptes à zéro';
    return `<div class="lot"><h3>${t}</h3><p class="doux">${[enDate(l.date), l.moyen].filter(Boolean).map(esc).join(' · ')}</p>
      ${l === der && !l.repris && !q && !horsLigne ? `<button type="button" class="nu" data-annuler="${+l.id}">Annuler ce remboursement</button>` : ''}
      ${vues.map((r) => ligne(r, false)).join('')}</div>`;
  }).join('') || (q ? '<p class="vide doux">Aucune dépense ne correspond.</p>' : '');
  $('nb-reglees').textContent = n ? `${n} ligne${n > 1 ? 's' : ''}` : 'rien pour le moment';
}

/** Action sans fenêtre : message en bas d'écran, puis liste rafraîchie (aussi en cas de conflit) */
async function agir(f, ok, annuler) {
  try { await f(); toast(ok, annuler); } catch (e) { toast(e.message); if (e instanceof ErreurReseau) return false; }
  await charger();
  return true;
}

// ---------- Fiche dépense ----------
const choix = (n) => document.querySelector(`input[name=${n}]:checked`)?.value;
const cocher = (n, v) => { for (const e of document.querySelectorAll(`input[name=${n}]`)) e.checked = e.value === v; };

function aideDepense() {
  const p = choix('payeur'), s = choix('partage'), c = lireMontant($('montant').value);
  $('l-total').textContent = p ? `${NOM[autre(p)]} rembourse tout` : 'L’autre parent rembourse tout';
  $('resultat').textContent = !p ? 'Choisis qui a payé pour voir le résultat.'
    : s === 'aucun' ? 'Personne ne doit rien pour cette dépense.'
      : c === null ? `Entre le montant pour voir ce que ${NOM[autre(p)]} doit.`
        : `${NOM[autre(p)]} devra ${eur(part({ montant: c, partage: s }))} à ${NOM[p]}.`;
}
function ouvrirDepense(v, titre) {
  cle = cleUnique();
  $('t-depense').textContent = titre;
  $('objet').value = v.objet || '';
  $('montant').value = v.montant == null ? '' : saisie(v.montant);
  $('date').value = v.date || '';
  $('note').value = v.note || '';
  $('mensuel-oui').checked = false;
  cocher('payeur', v.payeur);
  cocher('partage', v.partage || 'moitie');
  $('b-suppr').hidden = !edition;
  $('z-mensuel').hidden = !!(edition || modele);
  $('auteur').hidden = !edition?.cree_par;
  $('auteur').textContent = edition?.cree_par ? `Ligne ajoutée par ${NOM[edition.cree_par]}` : '';
  erreurDans($('f-depense'), '');
  aideDepense();
  $('dlg-depense').showModal();
}
function nouvelle() { edition = modele = null; ouvrirDepense({ payeur: S.utilisateur.parent, date: aujourdhui() }, 'Ajouter une dépense'); }

$('f-depense').addEventListener('input', () => { erreurDans($('f-depense'), ''); aideDepense(); });
surEnvoi($('f-depense'), async () => {
  const payeur = choix('payeur'), partage = choix('partage'), objet = $('objet').value.trim(), brut = $('montant').value.trim();
  const montant = !brut && partage === 'aucun' ? 0 : lireMontant(brut);
  if (!objet) throw new Error('Indique à quoi correspond la dépense.');
  if (montant === null || (!montant && partage !== 'aucun')) throw new Error('Entre un montant, par exemple 18 ou 18,50.');
  if (!payeur) throw new Error('Choisis qui a payé.');
  if (!$('date').validity.valid) throw new Error('La date n’est pas valable.');
  const d = { objet, montant, payeur, partage, date: $('date').value || null, note: $('note').value };
  try {
    if (edition) await api('PUT', `depenses/${edition.id}`, { ...d, version: edition.version });
    else await api('POST', 'depenses', { ...d, cle, ...(modele ? { modele_id: modele.id, mois: modele.mois } : { mensuel: $('mensuel-oui').checked }) });
  } catch (e) {
    if (e.status === 409) await charger(); // l'autre parent vient de changer cette ligne : la liste est remise à jour
    throw e;
  }
  $('dlg-depense').close();
  toast(edition ? 'Dépense modifiée' : 'Dépense ajoutée');
  await charger();
});

const supprimer = (id) => agir(() => api('DELETE', `depenses/${id}`), 'Ligne supprimée', () => agir(() => api('POST', `depenses/${id}/restaurer`), 'Ligne remise'));
$('b-suppr').onclick = async () => { if (await supprimer(edition.id)) $('dlg-depense').close(); };

// ---------- Remboursement ----------
function aideRegler() {
  const c = lireMontant($('r-montant').value), { de, a, montant } = solde, n = ouvertes.length;
  const classe = `${n > 1 ? `Les ${n} lignes passeront` : 'La ligne passera'} dans « Déjà réglé ».`;
  $('r-resultat').textContent = !montant ? `Les comptes sont à zéro. ${classe}`
    : !c ? `${NOM[de]} doit ${eur(montant)} à ${NOM[a]}.`
      : c === montant ? `${NOM[de]} rembourse ${NOM[a]} et tout est réglé. ${classe}`
        : c < montant ? `${NOM[de]} verse ${eur(c)} à ${NOM[a]}. Il restera ${eur(montant - c)} à payer.`
          : `${NOM[de]} verse ${eur(c - montant)} de trop : ${NOM[a]} lui devra cette somme.`;
}
$('b-regle').onclick = () => {
  cle = cleUnique();
  $('r-montant').value = saisie(solde.montant);
  $('r-montant').readOnly = !solde.montant;
  $('r-date').value = aujourdhui();
  erreurDans($('f-regler'), '');
  aideRegler();
  $('dlg-regler').showModal();
};
$('f-regler').addEventListener('input', aideRegler);
surEnvoi($('f-regler'), async () => {
  const montant = lireMontant($('r-montant').value);
  if (montant === null || (!montant && solde.montant)) throw new Error('Entre un montant, par exemple 31,92.');
  try {
    const r = await api('POST', 'reglements', { cle, montant, date: $('r-date').value || null, moyen: $('r-moyen').value, solde_vu: solde.montant, de: solde.de, lignes_vues: ouvertes.length });
    $('dlg-regler').close();
    toast(r.solde === false ? 'Versement noté' : 'Remboursement noté');
    await charger();
  } catch (e) {
    if (e.status === 409) await charger(); // l'autre parent vient de changer quelque chose : on montre le nouveau solde
    throw e;
  }
});

// ---------- Textes à copier : récap et invitation ----------
function aCopier(titre, aide, texte) {
  $('t-copier').textContent = titre;
  $('aide-copier').textContent = aide;
  $('a-copier').textContent = texte;
  $('b-copier').textContent = 'Copier';
  $('dlg-copier').showModal();
}
$('b-copier').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('a-copier').textContent);
    $('dlg-copier').close();
    toast('Copié, prêt à coller dans un message');
  } catch {
    getSelection().selectAllChildren($('a-copier'));
    $('b-copier').textContent = 'Texte sélectionné, copie-le à la main';
  }
};
$('b-recap').onclick = () => {
  const l = ouvertes.map((r) => {
    const p = NOM[r.payeur], o = NOM[autre(r.payeur)], q = r.date ? ` (${enDate(r.date)})` : '', c = part(r);
    return r.type === 'versement' ? `- Versement de ${p} à ${o}${q} : ${eur(r.montant)}`
      : `- ${r.objet}${q} : ${eur(r.montant)} payés par ${p}, ${MODE[r.partage]}.${c ? ` ${o} doit ${eur(c)}.` : ''}`;
  });
  aCopier('Récap à envoyer', 'À coller dans un SMS, WhatsApp ou un mail.', [`${S.titre}, au ${enDate(aujourdhui())}`, `${phraseSolde()}.`,
    ...(l.length ? ['', 'Le détail :', ...l] : []),
    ...(solde.papa && solde.maman && solde.montant ? ['', `Le calcul : ${eur(solde[solde.a])} - ${eur(solde[solde.de])} = ${eur(solde.montant)}`] : [])].join('\n'));
};
$('b-inviter').onclick = async (e) => {
  e.target.disabled = true;
  try {
    const { lien } = await api('POST', 'invitation');
    const nom = NOM[autre(S.utilisateur.parent)];
    aCopier(`Lien pour ${nom}`, `Envoie-le seulement à ${nom} : il sert une fois et marche pendant 7 jours. En créer un autre annule celui-ci.`, lien);
  } catch (err) { toast(err.message); await charger().catch(() => {}); }
  e.target.disabled = false;
};

// ---------- Clics ----------
$('b-ajout').onclick = nouvelle;
$('b-compte').onclick = () => (horsLigne ? toast('Disponible au retour du réseau') : fenetreCompte(S, sortir));
$('cherche').oninput = histoire;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, trouver = (l, id) => l.find((x) => x.id === +id);
  if ('fermer' in d) b.closest('dialog').close();
  else if (d.modif) { edition = trouver(ouvertes, d.modif); modele = null; ouvrirDepense(edition, 'Modifier la dépense'); }
  else if (d.suppr) supprimer(+d.suppr);
  else if (d.noter) {
    const m = trouver(S.modeles, d.noter), mois = moisSuivant(m.dernier), auj = aujourdhui();
    edition = null;
    modele = { id: m.id, mois };
    ouvrirDepense({ ...m, objet: `${m.objet} ${nomMois(mois)}`, date: auj.startsWith(mois) ? auj : `${mois}-01` }, `Noter ${nomMois(mois)}`);
  } else if (d.retirer) {
    const { id, ...m } = trouver(S.modeles, d.retirer);
    agir(() => api('DELETE', `modeles/${id}`), 'Frais mensuel retiré', () => agir(() => api('POST', 'modeles', m), 'Frais mensuel remis'));
  } else if (d.annuler) {
    const n = S.depenses.filter((x) => x.reglement_id === +d.annuler).length;
    $('aide-annuler').textContent = `${n > 1 ? `Les ${n} lignes redeviendront` : 'La ligne redeviendra'} à régler, comme avant.`;
    erreurDans($('dlg-annuler'), '');
    $('b-annuler').onclick = async () => { if (await agir(() => api('DELETE', `reglements/${d.annuler}`), 'Remboursement annulé')) $('dlg-annuler').close(); };
    $('dlg-annuler').showModal();
  }
});

// ---------- Démarrage ----------
/** Après la connexion : données fraîches, puis raccourci « Ajouter » éventuel */
async function entrer() {
  await charger();
  if (S && !horsLigne && location.hash === '#/ajouter') { history.replaceState(null, '', '/'); nouvelle(); }
}
async function demarrer() {
  const jeton = jetonDuLien();
  if (jeton) return ouvrirLien(jeton, () => demarrer().catch(panne));
  // une copie sur le téléphone : l'appli s'affiche tout de suite, puis se met à jour
  S = copie();
  if (S) { horsLigne = true; rendre(); $('hors-ligne').hidden = true; }
  try {
    const me = await api('GET', 'me');
    if (!me.utilisateur) return sortir();
    setCsrf(me.csrf);
  } catch (e) { if (!(e instanceof ErreurReseau)) throw e; }
  await entrer();
}
function panne(e) {
  if (S) return toast(e.message);
  $('porte').innerHTML = `<h1>Partage</h1><p>${esc(e.message)}</p><div class="pile"><button type="button" class="fort" id="reessayer">Réessayer</button></div>`;
  $('reessayer').onclick = () => location.reload();
}
const rafraichir = () => { if (S && document.visibilityState === 'visible') charger().catch(panne); };
document.addEventListener('visibilitychange', rafraichir); // l'autre parent a pu ajouter une ligne
window.addEventListener('online', rafraichir);
window.addEventListener('hashchange', () => { if (/^#\/acces\//.test(location.hash)) demarrer().catch(panne); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.php', { scope: '/' }).catch(() => {});
demarrer().catch(panne);
