// Démarrage et écran principal.
import { api, setCsrf, ErreurReseau } from './api.js';
import { aujourdhui, autre, bilan, lireMontant, part, plusMois, revientA } from './calcul.js';
import { $, NOM, cleUnique, enDate, enHeure, erreurDans, esc, eur, nomMois, saisie, surEnvoi, toast, typo } from './ui.js';
import { CATEGORIES, deviner, pic, picto } from './pictos.js';
import { connexion, fenetreCompte, jetonDuLien, ouvrirLien } from './compte.js';
import * as attente from './attente.js';
import * as alertes from './alertes.js';
import * as signaler from './signaler.js';

const COPIE = 'tiagoparents-etat-3'; // changer le numéro quand la forme des données change
const MODE = { moitie: 'moitié-moitié', total: 'à rembourser en entier', aucun: 'sans partage' };
const FREQUENCES = { 1: 'chaque mois', 2: 'tous les 2 mois', 3: 'chaque trimestre', 6: 'chaque semestre', 12: 'chaque année' };
let S = null;            // données du serveur
let ouvertes = [];       // lignes encore à régler
let solde = bilan([]);
let horsLigne = false;   // le dernier appel au serveur a échoué
let lent = false;        // il se fait attendre : ce qui est affiché peut dater
let edition = null, modele = null, cle = null;

// ---------- Données ----------
function garder() { try { localStorage.setItem(COPIE, JSON.stringify(S)); } catch { /* stockage indisponible */ } }
function oublier() { S = null; try { localStorage.removeItem(COPIE); for (const v of ['', '-2']) localStorage.removeItem(`tiagoparents-etat${v}`); } catch { /* */ } }
function copie() { try { const c = JSON.parse(localStorage.getItem(COPIE)); return c?.depenses && c.nouveautes && c.messages ? c : null; } catch { return null; } }

function bandeau() {
  const t = horsLigne ? 'Pas de réseau : voici la dernière copie. Tu peux quand même ajouter une dépense.' : lent ? 'Réseau lent : voici la dernière copie, mise à jour en cours.' : '';
  if ($('hors-ligne').textContent !== t) $('hors-ligne').textContent = t;
  $('hors-ligne').hidden = !t;
}
async function charger() {
  const deja = horsLigne, minuterie = setTimeout(() => { lent = true; if (S) bandeau(); }, 2500);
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
  } finally {
    clearTimeout(minuterie);
    lent = false;
    if (S) bandeau();
  }
  if (deja && horsLigne) return; // toujours coupé : rien de neuf à dessiner
  rendre();
  if (!horsLigne) await vider();
}
/** Le réseau est là : ce qui attendait sur ce téléphone part maintenant */
async function vider() {
  if (!attente.aEnvoyer(moi()).length) return;
  let n;
  try { n = await attente.envoyer(moi()); } catch { return sortir(); }
  if (!S) return;
  if (!n) return rendre(); // refusée, ou nouvelle coupure
  toast(n > 1 ? `${n} dépenses en attente envoyées` : 'La dépense en attente est envoyée');
  await charger();
}
function sortir() {
  oublier();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  horsLigne = lent = false;
  bandeau();
  navigator.clearAppBadge?.().catch(() => {});
  connexion(entrer);
}
const moi = () => S.utilisateur.parent;

// ---------- Affichage ----------
/** « Maman te doit 9,00 € », « Tu dois 9,00 € à Papa » : l'appli parle à celui qui la regarde */
const quiDoit = (de, montant, futur = false) => (de === moi() ? `Tu ${futur ? 'devras' : 'dois'} ${eur(montant)} à ${NOM[autre(de)]}` : `${NOM[de]} te ${futur ? 'devra' : 'doit'} ${eur(montant)}`);
/** « payés par Papa », « reçus par Maman » */
const parQui = (r) => `${r.type === 'recette' ? 'reçus' : 'payés'} par ${NOM[r.payeur]}`;
const note = (r) => (r.note ? `<span class="note">${esc(r.note)}</span>` : '');
const messagesDe = (id) => S.messages.filter((m) => m.depense_id === id);
/** Argent noté par l'un, que l'autre n'a pas encore confirmé */
const attendu = (de) => (de === moi() ? `en attente du « Bien reçu » de ${NOM[autre(de)]}` : 'à confirmer en haut de l’écran');

/** Une ligne à régler : elle est dans la colonne du parent à qui la part revient */
function entree(r) {
  const v = r.type === 'versement', recu = r.type === 'recette' ? ` ${parQui(r)}` : '';
  const detail = v ? `versés par ${NOM[r.payeur]}${r.note ? ` (${r.note})` : ''}${r.recu ? ', bien reçus' : `, ${attendu(r.payeur)}`}` : r.partage === 'moitie' ? `la moitié de ${eur(r.montant)}${recu}`
    : r.partage === 'total' ? `en entier${recu && `,${recu}`}` : `sans partage, sur ${eur(r.montant)}${recu}`;
  return `<button type="button" class="entree" data-ligne="${+r.id}">${pic(picto(r))}<b>${v ? 'Versement' : esc(r.objet)}</b>
    <strong>${eur(part(r))}</strong><span>${esc(detail)}</span>${r.date ? `<span>${esc(enDate(r.date))}</span>` : ''}${v ? '' : note(r)}</button>${litige(r)}`;
}
function litige(r) {
  if (!r.desaccord_de) return '';
  const m = messagesDe(r.id).at(-1);
  return `<button type="button" class="litige" data-litige="${+r.id}"><b>${pic('bulle')}<span>${r.desaccord_de === moi() ? 'Tu n’es pas d’accord' : `${NOM[r.desaccord_de]} n’est pas d’accord`}</span></b>
    ${m ? `<span>${m.parent === moi() ? 'Toi' : NOM[m.parent]} : ${esc(m.texte)}</span>` : ''}<u>${m && m.parent !== moi() ? 'Répondre' : 'Voir la discussion'}</u></button>`;
}
/** Une ligne déjà réglée */
function passee(r) {
  const v = r.type === 'versement';
  return `<button type="button" class="passee" data-note="${+r.id}">${pic(picto(r))}<b>${v ? 'Versement' : esc(r.objet)}</b><b>${eur(r.montant)}</b>
    <span>${v ? `de <i class="${r.payeur}">${NOM[r.payeur]}</i>` : `${r.type === 'recette' ? 'reçus' : 'payés'} par <i class="${r.payeur}">${NOM[r.payeur]}</i>, ${MODE[r.partage]}`}${r.date ? `, le ${esc(enDate(r.date))}` : ''}</span>${v ? '' : note(r)}</button>`;
}

/** Toucher le solde : ce que chacun doit à l'autre, puis la différence */
function calcul() {
  const { de, a, montant } = solde, l = (q, c, k = '') => `<dt${k}>${q}</dt><dd${k}>${c}</dd>`;
  const doit = (p) => (p === moi() ? `Tu dois à ${NOM[autre(p)]}` : `${NOM[p]} te doit`);
  $('calcul').innerHTML = l(doit(de), eur(solde[a])) + l(doit(a), `- ${eur(solde[de])}`) + l(montant ? 'Il reste' : 'Vous êtes quittes', eur(montant), ' class="fin"');
}
$('b-calcul').onclick = () => {
  const ouvrir = $('calcul').hidden;
  $('calcul').hidden = !ouvrir;
  $('b-calcul').setAttribute('aria-expanded', ouvrir);
  $('b-calcul').textContent = ouvrir ? 'Cacher le calcul' : 'Voir le calcul';
};
$('phrase').onclick = () => { if (!$('b-calcul').hidden) $('b-calcul').click(); };

/** Remboursements et versements notés par l'autre parent, à confirmer par celui-ci */
function aConfirmer() {
  const l = [...S.reglements.filter((r) => !r.recu_le && r.montant && r.de !== moi()).map((r) => ({ ...r, voie: 'reglements' })),
    ...S.depenses.filter((r) => r.type === 'versement' && !r.recu && r.payeur !== moi()).map((r) => ({ ...r, de: r.payeur, moyen: r.note, voie: 'depenses' }))];
  $('a-confirmer').hidden = !l.length || horsLigne;
  $('a-confirmer').innerHTML = l.map((r) => `<div class="recu"><p><b>${NOM[r.de]} t’a remboursé ${eur(r.montant)}</b><br>${esc([r.moyen && r.moyen !== 'Autre' ? r.moyen.toLowerCase() : '', r.date && `le ${enDate(r.date)}`].filter(Boolean).join(', '))}</p>
    <button type="button" class="plein" data-recu="${r.voie}/${+r.id}">Bien reçu</button></div>`).join('');
}

/** Notées sans réseau : montrées à part, jamais dans le solde tant que l'autre parent ne peut pas les voir */
function enAttente() {
  const l = attente.enAttente(moi()), partent = l.filter((a) => !a.refus).length;
  $('attente').hidden = !l.length;
  $('attente').innerHTML = !l.length ? '' : `<h2>${partent ? 'Pas encore envoyé' : 'Pas enregistré'}</h2>
    ${partent ? `<p>${partent > 1 ? 'Ces lignes partiront toutes seules' : 'Cette ligne partira toute seule'} quand l’appli sera ouverte avec du réseau. En attendant, ${NOM[autre(moi())]} ne ${partent > 1 ? 'les' : 'la'} voit pas et le solde n’en tient pas compte.</p>` : ''}
    ${l.map(({ corps: c, refus }) => `<div class="recu">${pic(picto(c))}<p><b>${esc(c.objet)}</b><br>${esc(`${eur(c.montant)} ${parQui(c)}`)}<br>${MODE[c.partage]}${refus ? `<br><b class="maman">Refusé :</b> ${esc(refus)}` : ''}</p>
      <button type="button" class="texte" data-retirer="${esc(c.cle)}" aria-label="Retirer ${esc(c.objet)}">Retirer</button></div>`).join('')}
    ${partent ? '<div class="rangee"><button type="button" id="b-envoyer">Envoyer maintenant</button></div>' : ''}`;
}

/** À ajouter d'un geste, ou ajouté tout seul */
function frais(m) {
  const note_ = attente.enAttente(moi()).some(({ corps: c }) => c.modele_id === m.id && c.mois === m.prochain);
  const mois = nomMois(m.prochain), an = m.prochain.slice(0, 4), quand = an === aujourdhui().slice(0, 4) ? mois : `${mois} ${an}`;
  return `<article class="mensuel"><span class="case c-${m.payeur}">${pic(picto(m))}</span><div><b>${esc(m.objet)}</b><p>${eur(m.montant)} ${FREQUENCES[m.tous_les]}<br>${m.type === 'recette' ? 'reçus' : 'payés'} par ${NOM[m.payeur]}</p>
    ${m.auto ? `<p>s’ajoute tout seul le 1er ${quand}</p>` : proche(m) ? '' : `<p>prochaine fois : ${quand}</p>`}</div>
    ${m.auto ? '<span></span>' : note_ ? '<span class="gris">en attente</span>' : `<button type="button" data-noter="${+m.id}" aria-label="Ajouter ${esc(m.objet)}, ${quand}">Ajouter${proche(m) ? ` ${mois}` : ''}</button>`}
    <button type="button" class="texte" data-regulier="${+m.id}" aria-label="Modifier le frais régulier ${esc(m.objet)}">Modifier ou arrêter</button></article>`;
}

function rendre() {
  if (!S) return;
  ouvertes = S.depenses.filter((d) => d.reglement_id === null);
  solde = bilan(ouvertes);
  $('porte').hidden = true;
  $('porte').replaceChildren();
  $('appli').hidden = false;
  document.body.classList.remove('page-seule');
  bandeau();
  $('phrase').textContent = solde.montant ? quiDoit(solde.de, solde.montant) : 'Tout est réglé';
  calcul();
  $('b-calcul').hidden = !solde.papa && !solde.maman;
  if ($('b-calcul').hidden) $('calcul').hidden = true;
  $('b-regle').hidden = !ouvertes.length || horsLigne;
  for (const p of ['papa', 'maman']) {
    const l = ouvertes.filter((r) => revientA(r) === p);
    $(`l-${p}`).innerHTML = l.map(entree).join('') || '<p class="vide">Rien en attente</p>';
    $(`t-${p}`).innerHTML = `${p === moi() ? `${NOM[autre(p)]} te doit` : 'Tu lui dois'} <b>${eur(solde[p])}</b>`;
  }
  $('aide-t').hidden = horsLigne || !ouvertes.some((r) => r.type !== 'versement');
  enAttente();
  aConfirmer();
  $('nouveau').hidden = !S.nouveautes.length || horsLigne;
  $('l-nouveau').innerHTML = S.nouveautes.map((n) => `<li>${n.parent ? `<b class="${n.parent}">${NOM[n.parent]}</b> ` : ''}${typo(n.texte)}</li>`).join('');
  (S.nouveautes.length ? navigator.setAppBadge?.(S.nouveautes.length) : navigator.clearAppBadge?.())?.catch(() => {});
  $('mensuel').hidden = !S.modeles.length;
  $('modeles').innerHTML = S.modeles.map(frais).join('');
  $('inviter').hidden = S.autre_actif || horsLigne;
  $('t-inviter').textContent = `${NOM[autre(moi())]} n’a pas encore son accès`;
  histoire();
  $('journal').innerHTML = S.journal.map((j) => `<p class="changement">${j.parent ? `<b class="${j.parent}">${NOM[j.parent]}</b> ` : ''}${typo(j.texte)}<span>${esc(enHeure(j.le))}</span></p>`).join('')
    || '<p class="vide">Aucun changement pour le moment.</p>';
  if ($('dlg-regler').open) aideRegler();
}

/** À ajouter ce mois-ci ou le mois prochain ? */
const proche = (m) => m.prochain <= plusMois(aujourdhui().slice(0, 7), 1);

function histoire() {
  const q = $('cherche').value.trim().toLowerCase();
  let n = 0;
  $('lots').innerHTML = S.reglements.map((l) => {
    const toutes = S.depenses.filter((d) => d.reglement_id === l.id);
    n += toutes.length;
    const vues = q ? toutes.filter((r) => `${r.objet} ${r.note || ''}`.toLowerCase().includes(q)) : toutes;
    if (!vues.length) return '';
    const t = l.repris ? 'Soldé avant l’appli, repris du tableau' : l.montant ? `${NOM[l.de]} a remboursé ${eur(l.montant)} à ${NOM[autre(l.de)]}` : 'Comptes à zéro';
    return `<div class="lot"><h3>${t}</h3><p class="gris">${[l.date && `Le ${enDate(l.date)}`, l.moyen?.toLowerCase()].filter(Boolean).map(esc).join(', ')}</p>
      ${!l.repris && l.montant ? `<p class="gris">${l.recu_le ? `Bien reçu par ${NOM[autre(l.de)]}` : esc(attendu(l.de).replace(/^./, (x) => x.toUpperCase()))}</p>` : ''}
      ${!l.repris && !q && !horsLigne ? `<button type="button" class="texte" data-annuler="${+l.id}">Annuler ce remboursement</button>` : ''}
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

/** Picto : deviné d'après le nom tant qu'il n'a pas été choisi (null) */
let picChoisi = null;
function dessinerPic() {
  const c = picChoisi || deviner($('objet').value, choix('type-ligne'));
  $('b-pic').innerHTML = pic(c);
  $('b-pic').setAttribute('aria-label', `Picto : ${CATEGORIES[c]}. Changer`);
  for (const b of $('choix-pic').children) b.setAttribute('aria-pressed', b.dataset.cat === c);
}
$('choix-pic').innerHTML = Object.entries(CATEGORIES).map(([c, n]) => `<button type="button" data-cat="${c}">${pic(c)}${n}</button>`).join('');
const ouvrirPics = (oui) => { $('choix-pic').hidden = !oui; $('b-pic').setAttribute('aria-expanded', oui); };
$('b-pic').onclick = () => ouvrirPics($('choix-pic').hidden);
$('choix-pic').onclick = (e) => {
  const c = e.target.closest('[data-cat]')?.dataset.cat;
  if (!c) return;
  picChoisi = c;
  ouvrirPics(false);
  dessinerPic();
  $('b-pic').focus();
};

const PARTAGE_TOTAL = (type, p) => (!p ? 'Tout revient à l’autre parent' : type === 'recette' ? `Tout revient à ${NOM[autre(p)]}` : `${NOM[autre(p)]} rembourse tout`);
function aideDepense() {
  const type = choix('type-ligne'), recu = type === 'recette', p = choix('payeur'), s = $('partage').value, c = lireMontant($('montant').value);
  $('l-payeur').textContent = recu ? 'Qui l’a reçu ?' : 'Qui a payé ?';
  $('l-objet').textContent = recu ? 'Ça vient d’où ?' : 'C’est pour quoi ?';
  $('objet').placeholder = recu ? 'Prime de rentrée, bourse, mutuelle' : 'Coiffeur, cadeau, cantine';
  $('l-total').textContent = PARTAGE_TOTAL(type, p);
  dessinerPic();
  $('z-auto').hidden = $('z-frequence').hidden || $('frequence').value === '0';
  const de = p && (recu ? p : autre(p)), vire = !edition && !!p && s !== 'aucun';
  $('z-vire').hidden = !vire;
  if (vire) $('l-vire').textContent = `${NOM[de]} a déjà viré sa part à ${NOM[autre(de)]}`;
  $('resultat').textContent = !p || (c === null && s !== 'aucun') ? ''
    : s === 'aucun' ? `Personne ne doit rien pour ${recu ? 'cet argent' : 'cette dépense'}.`
      : vire && $('deja-vire').checked ? `Le solde ne bouge pas : ${eur(part({ type, montant: c, partage: s }))} déjà virés par ${NOM[de]}. La ligne ira dans « Déjà réglé ».`
        : `${quiDoit(de, part({ type, montant: c, partage: s }), true)}.`;
}
function ouvrirDepense(v, titre) {
  cle = cleUnique();
  $('t-depense').textContent = titre;
  $('objet').value = v.objet || '';
  $('montant').value = v.montant == null ? '' : saisie(v.montant);
  $('date').value = v.date || '';
  $('note').value = v.note || '';
  $('frequence').value = '0';
  $('deja-vire').checked = false;
  cocher('type-ligne', v.type || 'depense');
  cocher('payeur', v.payeur);
  $('partage').value = v.partage || 'moitie';
  picChoisi = CATEGORIES[v.categorie] ? v.categorie : null;
  ouvrirPics(false);
  $('auto').checked = true;
  $('b-suppr').hidden = !edition;
  // contester ce que l'autre a écrit ; sa propre ligne se modifie, tout simplement
  $('b-pas-accord').hidden = !edition || !!edition.desaccord_de || (edition.cree_par === moi() && edition.modifie_par !== autre(moi()));
  $('z-frequence').hidden = !!(edition || modele);
  $('auteur').hidden = !edition?.cree_par;
  $('auteur').textContent = edition?.cree_par ? `Ligne ajoutée par ${NOM[edition.cree_par]}` : '';
  erreurDans($('f-depense'), '');
  aideDepense();
  $('dlg-depense').showModal();
}
function nouvelle() { edition = modele = null; ouvrirDepense({ payeur: moi(), date: aujourdhui() }, 'Ajouter'); }

$('f-depense').addEventListener('input', () => { erreurDans($('f-depense'), ''); aideDepense(); });
surEnvoi($('f-depense'), async () => {
  const type = choix('type-ligne'), payeur = choix('payeur'), partage = $('partage').value, objet = $('objet').value.trim(), brut = $('montant').value.trim();
  const montant = !brut && partage === 'aucun' ? 0 : lireMontant(brut);
  if (!objet) throw new Error('Indique de quoi il s’agit.');
  if (montant === null || (!montant && partage !== 'aucun')) throw new Error('Entre un montant, par exemple 18 ou 18,50.');
  if (!payeur) throw new Error(type === 'recette' ? 'Choisis qui a reçu l’argent.' : 'Choisis qui a payé.');
  if (!$('date').validity.valid) throw new Error('La date n’est pas valable.');
  const d = { type, objet, montant, payeur, partage, date: $('date').value || null, note: $('note').value, categorie: picChoisi };
  let garde = false;
  try {
    if (edition) await api('PUT', `depenses/${edition.id}`, { ...d, version: edition.version });
    else garde = await ajouter({ ...d, cle, deja_vire: !$('z-vire').hidden && $('deja-vire').checked, ...(modele ? { modele_id: modele.id, mois: modele.mois } : { tous_les: +$('frequence').value, auto: $('auto').checked }) });
  } catch (e) {
    if (e.status === 409) await charger(); // l'autre parent vient de changer cette ligne : la liste est remise à jour
    throw e;
  }
  $('dlg-depense').close();
  toast(garde ? 'Pas de réseau : gardé sur ce téléphone, ça partira tout seul' : edition ? 'Ligne modifiée' : type === 'recette' ? 'Argent reçu ajouté' : 'Dépense ajoutée');
  if (garde) rendre();
  charger().catch(panne); // sans attendre : on peut déjà noter la suivante
});
/** Envoie une nouvelle ligne, ou la garde sur le téléphone si le réseau manque (renvoie alors true) */
async function ajouter(corps) {
  if (!horsLigne) {
    try { await api('POST', 'depenses', corps, { delai: 6000 }); return false; } catch (e) {
      if (!(e instanceof ErreurReseau)) throw e; // refusée : la raison s'affiche dans la fiche
      horsLigne = true;
    }
  }
  attente.mettreEnAttente(moi(), corps);
  return true;
}

const supprimer = (id) => agir(() => api('DELETE', `depenses/${id}`), 'Ligne supprimée', () => agir(() => api('POST', `depenses/${id}/restaurer`), 'Ligne remise'));
$('b-suppr').onclick = async () => { if (await supprimer(edition.id)) $('dlg-depense').close(); };

// ---------- Frais réguliers ----------
let regulier = null;
function aideModele() {
  $('l-m-payeur').textContent = regulier.type === 'recette' ? 'Qui le reçoit ?' : 'Qui paie ?';
  $('l-m-total').textContent = PARTAGE_TOTAL(regulier.type, choix('m-payeur'));
  const m = $('m-prochain').value, passe = m <= aujourdhui().slice(0, 7);
  $('l-m-auto').textContent = `L’ajouter tout seul, le 1er du mois${$('m-auto').checked ? (passe ? ` : ${nomMois(m)} s’ajoutera dès l’enregistrement` : ` : la première fois en ${nomMois(m)}`) : ''}`;
}
function ouvrirModele(m) {
  regulier = m;
  const debut = plusMois(aujourdhui().slice(0, 7), -1), mois = Array.from({ length: 27 }, (_, i) => plusMois(debut, i));
  if (!mois.includes(m.prochain)) mois.unshift(m.prochain);
  $('m-prochain').innerHTML = mois.map((x) => `<option value="${esc(x)}">${nomMois(x)} ${esc(x.slice(0, 4))}</option>`).join('');
  $('m-prochain').value = m.prochain;
  $('m-frequence').value = m.tous_les;
  $('m-objet').value = m.objet;
  $('m-montant').value = saisie(m.montant);
  cocher('m-payeur', m.payeur);
  $('m-partage').value = m.partage;
  $('m-auto').checked = !!m.auto;
  erreurDans($('f-modele'), '');
  aideModele();
  $('dlg-modele').showModal();
}
$('f-modele').addEventListener('input', aideModele);
surEnvoi($('f-modele'), async () => {
  const objet = $('m-objet').value.trim(), montant = lireMontant($('m-montant').value);
  if (!objet) throw new Error('Donne un nom à ce frais.');
  if (montant === null) throw new Error('Entre un montant, par exemple 32,38.');
  await api('PUT', `modeles/${regulier.id}`, { type: regulier.type, objet, montant, payeur: choix('m-payeur'), partage: $('m-partage').value, tous_les: +$('m-frequence').value, prochain: $('m-prochain').value, auto: $('m-auto').checked });
  $('dlg-modele').close();
  toast('Frais régulier modifié');
  await charger();
});
$('b-arreter').onclick = async () => {
  const { id, ...m } = regulier;
  if (await agir(() => api('DELETE', `modeles/${id}`), 'Frais régulier arrêté', () => agir(() => api('POST', 'modeles', { ...m, auto: !!m.auto }), 'Frais régulier remis'))) $('dlg-modele').close();
};

// ---------- Note seule : versements et lignes déjà réglées ----------
let notee = null;
function ouvrirNote(r) {
  notee = r;
  const v = r.type === 'versement';
  $('t-note').textContent = v ? `Versement de ${NOM[r.payeur]}` : r.objet;
  $('i-note').textContent = `${eur(r.montant)}${v ? '' : ` ${parQui(r)}, ${MODE[r.partage]}`}${r.date ? `, le ${enDate(r.date)}` : ''}`;
  $('note-seule').value = r.note || '';
  fil('l-note-messages', messagesDe(r.id)); // la discussion reste lisible une fois la ligne réglée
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

// ---------- « Pas d'accord » : la discussion reste sur la ligne ----------
let discutee = null;
function fil(zone, l) {
  $(zone).innerHTML = l.map((m) => `<div class="message"><b class="${m.parent}">${NOM[m.parent]}</b><p>${esc(m.texte)}</p><span>${esc(enHeure(m.le))}</span></div>`).join('');
  $(zone).hidden = !l.length;
}
function ouvrirAccord(r) {
  discutee = r;
  const ouverte = !!r.desaccord_de, l = messagesDe(r.id);
  $('t-accord').textContent = r.objet;
  $('i-accord').textContent = `${eur(r.montant)} ${parQui(r)}, ${MODE[r.partage]}${r.date ? `, le ${enDate(r.date)}` : ''}`;
  fil('l-messages', l);
  $('l-message').textContent = ouverte ? 'Ta réponse' : 'Qu’est-ce qui ne va pas ?';
  $('message').placeholder = ouverte ? '' : 'Je croyais qu’on partageait, le montant n’est pas le bon…';
  $('message').value = '';
  $('b-accord').hidden = r.desaccord_de !== moi();
  $('b-corriger').hidden = !ouverte;
  erreurDans($('f-accord'), '');
  if (!$('dlg-accord').open) $('dlg-accord').showModal();
}
$('b-pas-accord').onclick = () => { const r = edition; $('dlg-depense').close(); ouvrirAccord(r); };
$('b-corriger').onclick = () => { $('dlg-accord').close(); modifier(discutee); };
$('b-accord').onclick = async () => { if (await agir(() => api('DELETE', `depenses/${discutee.id}/desaccord`), 'C’est noté, tu es d’accord')) $('dlg-accord').close(); };
surEnvoi($('f-accord'), async () => {
  const texte = $('message').value.trim();
  if (!texte) throw new Error(discutee.desaccord_de ? 'Écris ta réponse.' : 'Écris quelques mots pour expliquer.');
  try {
    await api('POST', `depenses/${discutee.id}/${discutee.desaccord_de ? 'messages' : 'desaccord'}`, { texte });
  } catch (e) {
    if (e.status === 409) await charger();
    throw e;
  }
  $('dlg-accord').close();
  toast(`Envoyé à ${NOM[autre(moi())]}`);
  await charger();
});

// ---------- Remboursement ----------
function aideRegler() {
  const c = lireMontant($('r-montant').value), { de, a, montant } = solde, n = ouvertes.length, d = ouvertes.filter((r) => r.desaccord_de).length;
  const classe = `${n > 1 ? `Les ${n} lignes passeront` : 'La ligne passera'} dans « Déjà réglé »${d ? `, ${d > 1 ? `les ${d} désaccords compris` : 'le désaccord compris'}` : ''}.`;
  $('r-resultat').textContent = !montant ? `Les comptes sont à zéro. ${classe}`
    : !c ? `${quiDoit(de, montant)}.`
      : c === montant ? `${NOM[de]} rembourse ${NOM[a]} et tout est réglé. ${classe}`
        : c < montant ? `${NOM[de]} verse ${eur(c)} à ${NOM[a]}. Il restera ${eur(montant - c)} à payer.`
          : `${NOM[de]} verse ${eur(c - montant)} de trop. ${quiDoit(a, c - montant, true)}.`;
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
  $('l-copier').textContent = 'Copier';
  $('b-partager').hidden = !navigator.share; // sur ordinateur, il ne reste souvent que « Copier »
  $('b-copier').classList.toggle('plein', !navigator.share);
  $('dlg-copier').showModal();
}
/** Feuille de partage du téléphone : WhatsApp, SMS, mail */
$('b-partager').onclick = async () => {
  try {
    await navigator.share({ text: $('a-copier').textContent });
    $('dlg-copier').close();
  } catch (e) { if (e.name !== 'AbortError') toast('Le partage n’a pas marché. Utilise « Copier ».'); }
};
$('b-copier').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('a-copier').textContent);
    $('dlg-copier').close();
    toast('Copié, prêt à coller dans un message');
  } catch {
    getSelection().selectAllChildren($('a-copier'));
    $('l-copier').textContent = 'Texte sélectionné, copie-le à la main';
  }
};
function recap() {
  const l = ouvertes.map((r) => {
    const p = NOM[r.payeur], o = NOM[autre(r.payeur)], doit = NOM[autre(revientA(r))], q = r.date ? ` (${enDate(r.date)})` : '', c = part(r);
    return r.type === 'versement' ? `- Versement de ${p} à ${o}${q} : ${eur(r.montant)}`
      : `- ${r.objet}${q} : ${eur(r.montant)} ${parQui(r)}, ${MODE[r.partage]}.${c ? ` ${doit} doit ${eur(c)}.` : ''}${r.note ? `\n  Note : ${r.note.replace(/\n/g, ' ')}` : ''}`;
  });
  // envoyé à quelqu'un d'autre : les noms, jamais « tu »
  aCopier('Récap', 'Où en sont les comptes aujourd’hui, avec le détail.', [`Dépenses partagées au ${enDate(aujourdhui(), true)}`, solde.montant ? `${NOM[solde.de]} doit ${eur(solde.montant)} à ${NOM[solde.a]}.` : 'Tout est réglé.',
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
$('b-recap').onclick = recap;
duMenu('m-signaler', enLigne(signaler.fenetreSignaler));
duMenu('m-alertes', enLigne(() => alertes.fenetreAlertes(NOM[autre(moi())], S.utilisateur)));
duMenu('m-compte', enLigne(() => fenetreCompte(S, sortir, () => attente.enAttente(moi()).length > 0)));
signaler.brancher(() => S, charger, aCopier);
alertes.brancher();
$('b-ajout').onclick = nouvelle;
$('b-vu').onclick = () => agir(() => api('POST', 'vu', { id: Math.max(...S.nouveautes.map((n) => +n.id)) }));
$('cherche').oninput = histoire;
function modifier(r) {
  edition = r;
  modele = null;
  ouvrirDepense(r, 'Modifier');
}
async function envoyerMaintenant(b) {
  b.disabled = true;
  await charger().catch(panne);
  b.disabled = false;
  if (horsLigne) toast('Toujours pas de réseau');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset, trouver = (l, id) => l.find((x) => x.id === +id);
  if ('fermer' in d) b.closest('dialog').close();
  else if (b.id === 'b-envoyer') envoyerMaintenant(b);
  else if (d.retirer) {
    const a = attente.enAttente(moi()).find((x) => x.corps.cle === d.retirer);
    attente.retirer(d.retirer);
    rendre();
    toast('Ligne retirée, rien ne sera envoyé', () => { attente.mettreEnAttente(a.parent, a.corps); rendre(); });
  } else if ((d.ligne || d.note || d.litige || d.regulier) && horsLigne) toast('Modification possible au retour du réseau');
  else if (d.ligne) {
    const r = trouver(ouvertes, d.ligne);
    if (r.type === 'versement') return ouvrirNote(r);
    modifier(r);
  } else if (d.litige) ouvrirAccord(trouver(ouvertes, d.litige));
  else if (d.recu) agir(() => api('POST', `${d.recu}/recu`), 'C’est confirmé');
  else if (d.note) ouvrirNote(trouver(S.depenses, d.note));
  else if (d.noter) {
    const m = trouver(S.modeles, d.noter), mois = m.prochain, auj = aujourdhui();
    edition = null;
    modele = { id: m.id, mois };
    const quand = +m.tous_les === 12 ? mois.slice(0, 4) : nomMois(mois); // « Prime de rentrée 2027 », « Adoucisseur janvier »
    ouvrirDepense({ ...m, objet: `${m.objet} ${quand}`, date: auj.startsWith(mois) ? auj : `${mois}-01` }, `Ajouter ${nomMois(mois)} ${mois.slice(0, 4)}`);
  } else if (d.regulier) ouvrirModele(trouver(S.modeles, d.regulier));
  else if (d.annuler) {
    const n = S.depenses.filter((x) => x.reglement_id === +d.annuler).length;
    $('aide-annuler').textContent = `${n > 1 ? `Les ${n} lignes redeviendront` : 'La ligne redeviendra'} à régler, comme avant.`;
    erreurDans($('dlg-annuler'), '');
    $('b-annuler').onclick = async () => { if (await agir(() => api('DELETE', `reglements/${d.annuler}`), 'Remboursement annulé')) $('dlg-annuler').close(); };
    $('dlg-annuler').showModal();
  }
});

// ---------- Démarrage ----------
for (const e of document.querySelectorAll('[data-pic]')) e.innerHTML = pic(e.dataset.pic);

/** Après la connexion : données fraîches, alertes à jour, puis raccourci « Ajouter » éventuel */
async function entrer() {
  await charger();
  raccourci();
  if (!S || horsLigne) return;
  alertes.entretenir().catch(() => {});
  alertes.proposer(NOM[autre(moi())]).catch(() => {});
}
function raccourci() {
  if (S && location.hash === '#/ajouter') { history.replaceState(null, '', '/'); nouvelle(); }
}
async function demarrer() {
  const jeton = jetonDuLien();
  if (jeton) return ouvrirLien(jeton, () => demarrer().catch(panne));
  S = copie();
  const me = api('GET', 'me').then((m) => { setCsrf(m.csrf); return m; });
  if (S) {
    // une copie sur le téléphone : l'appli s'affiche tout de suite, boutons compris, puis se met à jour.
    // Le serveur vérifie tout : agir sur une copie dépassée est refusé, jamais enregistré de travers.
    me.catch(() => {});
    rendre();
    raccourci();
  } else {
    try { if (!(await me).utilisateur) return sortir(); } catch (e) { if (!(e instanceof ErreurReseau)) throw e; }
  }
  await entrer();
}
function panne(e) {
  if (S) return toast(e.message);
  $('porte').innerHTML = `<h1>Suivi des dépenses partagées</h1><p>${esc(e.message)}</p><div class="pile"><button type="button" class="plein" id="reessayer">Réessayer</button></div>`;
  $('reessayer').onclick = () => location.reload();
}
// Nouvelle version installée en arrière-plan : la page se recharge d'elle-même, jamais pendant une saisie
let aRecharger = false;
const recharger = () => { if (aRecharger && !document.querySelector('dialog[open]')) location.reload(); };
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { aRecharger = true; recharger(); });

const rafraichir = () => {
  recharger();
  if (S && document.visibilityState === 'visible') charger().catch(panne);
};
document.addEventListener('visibilitychange', rafraichir); // l'autre parent a pu ajouter une ligne
window.addEventListener('online', rafraichir);
// un réseau trop faible ne prévient pas quand il revient : on réessaie tant que l'appli est à l'écran
setInterval(() => {
  if (S && document.visibilityState === 'visible' && navigator.onLine && (horsLigne || attente.aEnvoyer(moi()).length)) charger().catch(() => {});
}, 20000);
window.addEventListener('hashchange', () => { if (/^#\/acces\//.test(location.hash)) demarrer().catch(panne); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.php', { scope: '/' }).catch(() => {});
demarrer().catch(panne);
