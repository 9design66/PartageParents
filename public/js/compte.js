// Connexion, mot de passe oublié, lien d'accès (invitation ou réinitialisation), fenêtre « Mon compte ».
import { api, setCsrf } from './api.js';
import { couper } from './alertes.js';
import { pic } from './pictos.js';
import { $, NOM, champMdp, erreurDans, esc, surEnvoi, toast } from './ui.js';

const porte = () => $('porte');
function ecran(html) {
  $('appli').hidden = true;
  document.body.classList.add('page-seule');
  porte().innerHTML = html;
  porte().hidden = false;
}

export function connexion(apres, identifiant = '') {
  ecran(`<span class="marque" aria-hidden="true"></span><h1>Suivi des dépenses partagées</h1>
    <form><div><label for="identifiant">Identifiant</label><input id="identifiant" autocomplete="username" autocapitalize="none" required value="${esc(identifiant)}"></div>
    ${champMdp('mdp', 'Mot de passe', 'current-password')}
    <p class="erreur" role="alert" hidden></p>
    <div class="pied"><button class="plein" type="submit">Se connecter</button><button type="button" class="texte" id="oublie">Mot de passe oublié ?</button></div></form>`);
  surEnvoi(porte().querySelector('form'), async () => {
    setCsrf((await api('POST', 'login', { identifiant: $('identifiant').value, mot_de_passe: $('mdp').value })).csrf);
    await apres();
  });
  $('oublie').onclick = () => oublie(apres, $('identifiant').value);
}

function oublie(apres, identifiant) {
  ecran(`<h1>Mot de passe oublié</h1><p>Tu vas recevoir un lien pour en choisir un nouveau, à l’adresse e-mail enregistrée dans ton compte.</p>
    <form><div><label for="identifiant">Identifiant ou adresse e-mail</label><input id="identifiant" autocomplete="username" autocapitalize="none" required value="${esc(identifiant)}"></div>
    <p class="erreur" role="alert" hidden></p>
    <div class="pied"><button class="plein" type="submit">Envoyer le lien</button><button type="button" id="retour">Retour</button></div></form>`);
  $('retour').onclick = () => connexion(apres, identifiant);
  surEnvoi(porte().querySelector('form'), async () => {
    await api('POST', 'mot-de-passe-oublie', { identifiant: $('identifiant').value });
    ecran(`<h1>Regarde tes mails</h1><p>Si ce compte existe et a une adresse e-mail, le lien vient de partir. Il est valable une heure. Rien reçu ? Regarde dans les spams.</p>
      <div class="pile"><button type="button" class="plein" id="retour">Retour à la connexion</button></div>`);
    $('retour').onclick = () => connexion(apres);
  });
}

/** Jeton d'un lien reçu (#/acces/xxxx), retiré aussitôt de la barre d'adresse et de l'historique */
export function jetonDuLien() {
  const j = location.hash.match(/^#\/acces\/([a-f0-9]{64})$/)?.[1] || null;
  if (j) history.replaceState(null, '', '/');
  return j;
}

export async function ouvrirLien(jeton, apres) {
  let a;
  try { a = await api('POST', 'acces/verifier', { jeton }); } catch (e) {
    ecran(`<h1>Lien inutilisable</h1><p>${esc(e.message)}</p><div class="pile"><button type="button" class="plein" id="retour">Continuer</button></div>`);
    $('retour').onclick = apres;
    return;
  }
  const inv = a.type === 'invitation';
  ecran(`<h1>${inv ? `Bienvenue ${esc(NOM[a.parent])}` : 'Nouveau mot de passe'}</h1>
    ${inv ? '<p>Choisis comment te connecter. Tu verras ensuite toutes les dépenses, et tu pourras en ajouter.</p>' : ''}
    <form><div><label for="identifiant">Identifiant</label><input id="identifiant" autocomplete="username" autocapitalize="none" maxlength="50" required value="${esc(a.identifiant)}"${inv ? '' : ' readonly'}></div>
    ${champMdp('mdp', 'Mot de passe (8 caractères minimum)', 'new-password', 8)}
    ${inv ? '<div><label for="email">Ton e-mail, pour retrouver ton mot de passe (facultatif)</label><input id="email" type="email" autocomplete="email"></div>' : ''}
    <p class="erreur" role="alert" hidden></p>
    <button class="plein" type="submit">${inv ? 'Voir les comptes' : 'Enregistrer'}</button></form>`);
  surEnvoi(porte().querySelector('form'), async () => {
    setCsrf((await api('POST', 'acces', { jeton, nouveau: $('mdp').value, ...(inv && { identifiant: $('identifiant').value, email: $('email').value }) })).csrf);
    await apres();
  });
}

export function fenetreCompte(S, quitter, resteAEnvoyer) {
  const u = S.utilisateur, d = $('dlg-compte');
  $('compte').innerHTML = `<div class="tete"><h2 id="t-compte">${esc(NOM[u.parent])}</h2><button type="button" class="icone" data-fermer aria-label="Fermer">${pic('croix')}</button></div><p>Tu te connectes avec l’identifiant « ${esc(u.identifiant)} ».</p>
    <section><h3>E-mail de secours</h3><p class="gris">${u.email ? `Actuel : ${esc(u.email)}` : 'Aucun. Sans lui, un mot de passe oublié ne peut pas être récupéré.'}</p>
      <form id="f-email"><div><label for="c-email">Adresse e-mail</label><input id="c-email" type="email" autocomplete="email" value="${esc(u.email)}"></div>
      ${champMdp('c-mdp1', 'Mot de passe actuel', 'current-password')}<p class="erreur" role="alert" hidden></p><div><button type="submit">Enregistrer l’e-mail</button></div></form></section>
    <section><h3>Changer de mot de passe</h3>
      <form id="f-mdp">${champMdp('c-mdp2', 'Mot de passe actuel', 'current-password')}${champMdp('c-neuf', 'Nouveau (8 caractères minimum)', 'new-password', 8)}
      <p class="erreur" role="alert" hidden></p><div><button type="submit">Changer</button></div></form></section>
    <section><h3>Installer sur le téléphone</h3><p>Android, dans Chrome : menu ⋮, puis « Installer l’application ». iPhone, dans Safari : bouton Partager, puis « Sur l’écran d’accueil ».</p></section>
    <section><h3>Garder une copie</h3><p>Toutes les lignes dans un fichier pour Excel ou Google Sheets.</p><a class="bouton" href="/api/export" download>Télécharger le tableau</a></section>
    <div class="pied"><button type="button" id="b-quitter">Se déconnecter</button></div><p class="gris">Version ${esc(S.version)}</p>`;
  surEnvoi($('f-email'), async () => {
    const email = $('c-email').value.trim();
    await api('PUT', 'mon-email', { email, mot_de_passe: $('c-mdp1').value });
    u.email = email || null;
    d.close();
    toast('E-mail enregistré');
  });
  surEnvoi($('f-mdp'), async () => {
    setCsrf((await api('POST', 'mot-de-passe', { mot_de_passe: $('c-mdp2').value, nouveau: $('c-neuf').value })).csrf);
    d.close();
    toast('Mot de passe changé');
  });
  $('b-quitter').onclick = async () => {
    if (resteAEnvoyer()) { d.close(); return toast('Une dépense n’est pas encore envoyée. Attends son envoi, ou retire-la, avant de te déconnecter.'); }
    try { await couper().catch(() => {}); await api('POST', 'logout'); d.close(); quitter(); } catch (e) { erreurDans(null, e.message); }
  };
  d.showModal();
}
