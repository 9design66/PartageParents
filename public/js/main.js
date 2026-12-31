// Démarrage et écran principal.
import { api, setCsrf, ErreurReseau } from './api.js';
import { aujourdhui, autre, bilan, lireMontant, moisSuivant, part } from './calcul.js';
import { $, NOM, cleUnique, enDate, enHeure, erreurDans, esc, eur, nomMois, saisie, surEnvoi, toast } from './ui.js';
import { connexion, fenetreCompte, jetonDuLien, ouvrirLien } from './compte.js';
import * as alertes from './alertes.js';
import * as signaler from './signaler.js';

const COPIE = 'tiagoparents-etat';
const MODE = { moitie: 'moitié-moitié', total: 'à rembourser en entier', aucun: 'sans partage' };
let S = null;            // données du serveur
let ouvertes = [];       // lignes encore à régler
let solde = bilan([]);
let horsLigne = false;
let edition = null, modele = null, cle = null;

// ---------- Données ----------
function garder() { try { localStorage.setItem(COPIE, JSON.stringify(S)); } catch { /* stockage indisponible */ } }
function oublier() { S = null; try { localStorage.removeItem(COPIE); } catch { /* */ } }
function copie() { try { const c = JSON.parse(localStorage.getItem(COPIE)); return c?.depenses && c.nouveautes && c.signalements ? c : null; } catch { return null; } }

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
  navigator.clearAppBadge?.().catch(() => {});
  connexion(entrer);
}
const moi = () => S.utilisateur.parent;

// ---------- Affichage ----------
const phraseSolde = () => (solde.montant ? `${NOM[solde.de]} doit ${eur(solde.montant)} à ${NOM[solde.a]}` : 'Tout est réglé');
const note = (r) => (r.note ? `<span class="note">${esc(r.note)}</span>` : '');

/** Une ligne du compte en T : elle est du côté de celui qui a payé, avec ce que l'autre lui doit */
function entree(r) {
  const v = r.type === 'versement', c = part(r);
  const detail = v ? r.note || '' : r.partage === 'moitie' ? `la moitié de ${eur(r.montant)}` : r.partage === 'total' ? 'en entier' : r.montant ? `${eur(r.montant)}, sans partage` : 'sans partage';
  return `<button type="button" class="entree" data-ligne="${+r.id}"><b>${v ? 'Versement' : esc(r.objet)}</b>
    <strong>${eur(c)}</strong><span>${esc(detail)}</span>${r.date ? `<span>${esc(enDate(r.date))}</span>` : ''}${v ? '' : note(r)}</button>`;
}
/** Une ligne déjà réglée */
function passee(r) {
  const v = r.type === 'versement';
  return `<button type="button" class="passee" data-note="${+r.id}"><b>${v ? 'Versement' : esc(r.objet)}</b><b>${eur(r.montant)}</b>
    <span>${v ? `de <i class="${r.payeur}">${NOM[r.payeur]}</i>` : `payés par <i class="${r.payeur}">${NOM[r.payeur]}</i>, ${MODE[r.partage]}`}${r.date ? `, le ${esc(enDate(r.date))}` : ''}</span>${v ? '' : note(r)}</button>`;
}

function encres() {
  const max = Math.max(solde.papa, solde.maman), l = (v) => (max ? 100 * v / max : 0);
  $('b-papa').style.width = `${l(solde.papa)}%`;
  $('b-maman').style.width = `${l(solde.maman)}%`;
  $('b-deux').style.width = `${l(Math.min(solde.papa, solde.maman))}%`;
  $('encres').hidden = !max;
  // ce qui dépasse : la différence, écrite dedans si la place suffit
  const reste = 100 - l(Math.min(solde.papa, solde.maman)), r = $('reste');
  r.className = `de-${solde.a}`;
  r.style.left = `${100 - reste}%`;
  r.style.width = `${reste}%`;
  r.textContent = reste >= 45 && solde.papa && solde.maman ? `reste ${eur(solde.montant)}` : '';
  for (const p of ['papa', 'maman']) $(`e-${p}`).textContent = `${NOM[p]} a avancé ${eur(solde[p])}`;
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
  $('phrase').textContent = phraseSolde();
  encres();
  $('actions').hidden = horsLigne;
  $('b-regle').hidden = !ouvertes.length;
  for (const p of ['papa', 'maman']) {
    const l = ouvertes.filter((r) => r.payeur === p);
    $(`l-${p}`).innerHTML = l.map(entree).join('') || '<p class="vide">Rien en attente</p>';
    $(`t-${p}`).innerHTML = `${NOM[autre(p)]} lui doit <b>${eur(solde[p])}</b>`;
  }
  $('aide-t').hidden = !ouvertes.length || horsLigne;
  $('nouveau').hidden = !S.nouveautes.length || horsLigne;
  $('l-nouveau').innerHTML = S.nouveautes.map((n) => `<li><b class="${n.parent}">${NOM[n.parent]}</b> ${esc(n.texte)}</li>`).join('');
  (S.nouveautes.length ? navigator.setAppBadge?.(S.nouveautes.length) : navigator.clearAppBadge?.())?.catch(() => {});
  $('mensuel').hidden = !S.modeles.length || horsLigne;
  $('modeles').innerHTML = S.modeles.map((m) => `<article class="mensuel"><div><b>${esc(m.objet)}</b><p>${eur(m.montant)} payés par <span class="${m.payeur}">${NOM[m.payeur]}</span></p></div>
    <button type="button" data-noter="${+m.id}">Noter ${nomMois(moisSuivant(m.dernier))}</button>
    <button type="button" class="texte" data-retirer="${+m.id}" aria-label="Retirer ${esc(m.objet)} des frais mensuels">Retirer</button></article>`).join('');
  $('inviter').hidden = S.autre_actif || horsLigne;
  $('t-inviter').textContent = `${NOM[autre(moi())]} n’a pas encore son accès`;
  histoire();
  $('journal').innerHTML = S.journal.map((j) => `<p class="changement"><b class="${j.parent}">${NOM[j.parent]}</b> ${esc(j.texte)}<span>${esc(enHeure(j.le))}</span></p>`).join('')
    || '<p class="vide">Aucun changement pour le moment.</p>';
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
    return `<div class="lot"><h3>${t}</h3><p class="gris">${[l.date && `Le ${enDate(l.date)}`, l.moyen?.toLowerCase()].filter(Boolean).map(esc).join(', ')}</p>
      ${l === der && !l.repris && !q && !horsLigne ? `<button type="button" class="texte" data-annuler="${+l.id}">Annuler ce remboursement</button>` : ''}
      ${vues.map(passee).join('')}</div>`;
  }).join('') || (q ? '<p class="vide">Aucune dépense ne correspond.</p>' : '');
  $('t-reglees').textContent = n ? `Déjà réglé (${n})` : 'Déjà réglé';
}

/** Action sans fenêtre : message en bas d'écran, puis liste rafraîchie (aussi en cas de conflit) */
async function agir(f, ok, annuler) {
  try { await f(); if (ok) toast(ok, annuler); } catch (e) { toast(e.message); if (e instanceof ErreurReseau) return false; }
  await charger();
  return true;
}

// ---------- Fiche dépense ----------
const choix = (n) => document.querySelector(`input[name=${n}]:checked`)?.value;
const cocher = (n, v) => { for (const e of document.querySelectorAll(`input[name=${n}]`)) e.checked = e.value === v; };

function aideDepense() {
  const p = choix('payeur'), s = choix('partage'), c = lireMontant($('montant').value);
  $('l-total').textContent = p ? `${NOM[autre(p)]} rembourse tout` : 'L’autre parent rembourse tout';
  $('resultat').textContent = !p || (c === null && s !== 'aucun') ? ''
    : s === 'aucun' ? 'Personne ne doit rien pour cette dépense.'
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
function nouvelle() { edition = modele = null; ouvrirDepense({ payeur: moi(), date: aujourdhui() }, 'Ajouter une dépense'); }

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

// ---------- Note seule : versements et lignes déjà réglées ----------
let notee = null;
function ouvrirNote(r) {
  notee = r;
  const v = r.type === 'versement';
  $('t-note').textContent = v ? `Versement de ${NOM[r.payeur]}` : r.objet;
  $('i-note').textContent = `${eur(r.montant)}${v ? '' : ` payés par ${NOM[r.payeur]}, ${MODE[r.partage]}`}${r.date ? `, le ${enDate(r.date)}` : ''}`;
  $('note-seule').value = r.note || '';
  $('b-suppr-versement').hidden = !v || r.reglement_id !== null;
  erreurDans($('f-note'), '');
  $('dlg-note').showModal();
}
surEnvoi($('f-note'), async () => {
  await api('PUT', `depenses/${notee.id}/note`, { note: $('note-seule').value });
  $('dlg-note').close();
  toast('Note enregistrée');
  await charger();
});
$('b-suppr-versement').onclick = async () => { if (await supprimer(notee.id)) $('dlg-note').close(); };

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
  if (!choix('moyen')) cocher('moyen', 'Virement');
  erreurDans($('f-regler'), '');
  aideRegler();
  $('dlg-regler').showModal();
};
$('f-regler').addEventListener('input', aideRegler);
surEnvoi($('f-regler'), async () => {
  const montant = lireMontant($('r-montant').value);
  if (montant === null || (!montant && solde.montant)) throw new Error('Entre un montant, par exemple 31,92.');
  try {
    const r = await api('POST', 'reglements', { cle, montant, date: $('r-date').value || null, moyen: choix('moyen'), solde_vu: solde.montant, de: solde.de, lignes_vues: ouvertes.length });
    $('dlg-regler').close();
    toast(r.solde === false ? 'Versement noté' : 'Remboursement noté');
    await charger();
  } catch (e) {
    if (e.status === 409) await charger(); // l'autre parent vient de changer quelque chose : on montre le nouveau solde
    throw e;
  }
});

// ---------- Textes à copier : récap, invitation, signalements ----------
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
function recap() {
  const l = ouvertes.map((r) => {
    const p = NOM[r.payeur], o = NOM[autre(r.payeur)], q = r.date ? ` (${enDate(r.date)})` : '', c = part(r);
    return r.type === 'versement' ? `- Versement de ${p} à ${o}${q} : ${eur(r.montant)}`
      : `- ${r.objet}${q} : ${eur(r.montant)} payés par ${p}, ${MODE[r.partage]}.${c ? ` ${o} doit ${eur(c)}.` : ''}${r.note ? `\n  Note : ${r.note.replace(/\n/g, ' ')}` : ''}`;
  });
  aCopier('Récap à envoyer', 'À coller dans un SMS, WhatsApp ou un mail.', [`Dépenses partagées au ${enDate(aujourdhui(), true)}`, `${phraseSolde()}.`,
    ...(l.length ? ['', 'Le détail :', ...l] : []),
    ...(solde.papa && solde.maman && solde.montant ? ['', `Le calcul : ${eur(solde[solde.a])} - ${eur(solde[solde.de])} = ${eur(solde.montant)}`] : [])].join('\n'));
}
$('b-inviter').onclick = async (e) => {
  e.target.disabled = true;
  try {
    const { lien } = await api('POST', 'invitation');
    const nom = NOM[autre(moi())];
    aCopier(`Lien pour ${nom}`, `Envoie-le seulement à ${nom}. Il sert une fois et marche pendant 7 jours. En créer un autre annule celui-ci.`, lien);
  } catch (err) { toast(err.message); await charger().catch(() => {}); }
  e.target.disabled = false;
};

// ---------- Menu et clics ----------
const duMenu = (id, f) => { $(id).onclick = () => { $('dlg-menu').close(); f(); }; };
const enLigne = (f) => () => (horsLigne ? toast('Disponible au retour du réseau') : f());
$('b-menu').onclick = () => $('dlg-menu').showModal();
duMenu('m-recap', recap);
duMenu('m-signaler', enLigne(signaler.fenetreSignaler));
duMenu('m-alertes', enLigne(() => alertes.fenetreAlertes(NOM[autre(moi())])));
duMenu('m-compte', enLigne(() => fenetreCompte(S, sortir)));
signaler.brancher(() => S, charger, aCopier);
alertes.brancher();
$('b-ajout').onclick = nouvelle;
$('b-vu').onclick = () => agir(() => api('POST', 'vu', { id: Math.max(...S.nouveautes.map((n) => +n.id)) }));
$('cherche').oninput = histoire;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, trouver = (l, id) => l.find((x) => x.id === +id);
  if ('fermer' in d) b.closest('dialog').close();
  else if ((d.ligne || d.note) && horsLigne) toast('Modification possible au retour du réseau');
  else if (d.ligne) {
    const r = trouver(ouvertes, d.ligne);
    if (r.type === 'versement') return ouvrirNote(r);
    edition = r;
    modele = null;
    ouvrirDepense(r, 'Modifier la dépense');
  } else if (d.note) ouvrirNote(trouver(S.depenses, d.note));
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
/** Après la connexion : données fraîches, alertes à jour, puis raccourci « Ajouter » éventuel */
async function entrer() {
  await charger();
  if (!S || horsLigne) return;
  alertes.entretenir().catch(() => {});
  alertes.proposer(NOM[autre(moi())]).catch(() => {});
  if (location.hash === '#/ajouter') { history.replaceState(null, '', '/'); nouvelle(); }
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
  $('porte').innerHTML = `<h1>Suivi des dépenses partagées</h1><p>${esc(e.message)}</p><div class="pile"><button type="button" class="plein" id="reessayer">Réessayer</button></div>`;
  $('reessayer').onclick = () => location.reload();
}
const rafraichir = () => { if (S && document.visibilityState === 'visible') charger().catch(panne); };
document.addEventListener('visibilitychange', rafraichir); // l'autre parent a pu ajouter une ligne
window.addEventListener('online', rafraichir);
window.addEventListener('hashchange', () => { if (/^#\/acces\//.test(location.hash)) demarrer().catch(panne); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.php', { scope: '/' }).catch(() => {});
demarrer().catch(panne);
