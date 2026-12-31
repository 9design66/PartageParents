// Pictos dessinés pour l'appli : 24 x 24, pleins, angles droits. Un seul tracé, dans la couleur du texte.
const T = {
  // dépenses (mêmes noms que CATEGORIES dans public/api.php)
  ticket: 'M3 1h18v22l-3-2.5-3 2.5-3-2.5L9 23l-3-2.5L3 23zM7 6v2.5h10V6zM7 11v2.5h10V11z',
  ciseaux: '<g fill="none" stroke="currentColor" stroke-width="2.8"><circle cx="5.6" cy="18.2" r="3.2"/><circle cx="18.4" cy="18.2" r="3.2"/><path d="M7.6 15.6 17.6 1.8M16.4 15.6 6.4 1.8"/></g>',
  telephone: 'M5 1h14v22H5zM7.5 4v12.5h9V4zM10 18.5v2h4v-2z',
  goutte: 'M12 1C12 1 4 9.8 4 15a8 8 0 0 0 16 0C20 9.8 12 1 12 1z',
  maison: 'M12 1 .5 11.5H4V23h5.5v-7h5v7H20V11.5h3.5z',
  cadeau: 'M12 6.5 6.5 1 3.5 4 6 6.5H1V12h9.7V6.5zM13.3 6.5V12H23V6.5h-5L20.5 4l-3-3L12 6.5zM3 14h7.7v9H3zM13.3 14H21v9h-7.7z',
  ecole: 'M1 3.5l9.8 2.2V22L1 19.8zM23 3.5l-9.8 2.2V22l9.8-2.2z',
  repas: 'M3 1h2.3v6.5h1.3V1h2.3v6.5h1.3V1h2.3v8.5l-2.7 2.7V23H5.7V12.2L3 9.5zM15.5 1c3.7 1 5.5 5 5.5 9v4.5h-2.2V23h-3.3z',
  sport: '<g fill="none" stroke="currentColor"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="1.3" d="M12 7.4 12 3M16.4 10.6 20.6 9.2M14.7 15.7 17.3 19.3M9.3 15.7 6.7 19.3M7.6 10.6 3.4 9.2"/></g><path d="M12 7 16.8 10.5 14.9 16 9.1 16 7.2 10.5zM7.8 3.6 12 5.1 16.2 3.6zM18.7 5.4 18.6 9.9 21.3 13.4zM20.3 16.4 16.1 17.6 13.6 21.3zM10.4 21.3 7.9 17.6 3.7 16.4zM2.7 13.4 5.4 9.9 5.3 5.4z"/>',
  loisir: 'M1 5h22v4.6a2.5 2.5 0 0 0 0 4.8V19H1v-4.6a2.5 2.5 0 0 0 0-4.8zM14.5 7.2v2.2h2V7.2zM14.5 10.9v2.2h2v-2.2zM14.5 14.6v2.2h2v-2.2z',
  sante: 'M1 1h22v22H1zM9.7 5v4.7H5v4.6h4.7V19h4.6v-4.7H19V9.7h-4.7V5z',
  vetement: 'M8 1.5 .8 5.5l2.6 6 3.1-1.3v12.3h11V10.2l3.1 1.3 2.6-6L16 1.5c-.8 1.8-2.2 2.7-4 2.7s-3.2-.9-4-2.7z',
  transport: 'M3 2h18v17h-1.7v3.5h-4V19H8.7v3.5h-4V19H3zM5.7 5v7h12.6V5zM5.7 14.3v2.2h3v-2.2zM15.3 14.3v2.2h3v-2.2z',
  argent: 'M1 4.5h22v15H1zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3.8 10.5v3h2.2v-3zM18 10.5v3h2.2v-3z',
  virement: 'M1 4.7h12.5V1L22 6.5 13.5 12V8.3H1zM23 15.7H10.5V12L2 17.5l8.5 5.5v-3.7H23z',
  // appli
  plus: 'M9.5 2h5v7.5H22v5h-7.5V22h-5v-7.5H2v-5h7.5z',
  menu: 'M1 3h22v4H1zM1 10h22v4H1zM1 17h22v4H1z',
  croix: 'M4.5 1.5 12 9l7.5-7.5 3 3L15 12l7.5 7.5-3 3L12 15l-7.5 7.5-3-3L9 12 1.5 4.5z',
  partager: 'M12 0l6.5 7h-4.6v8.5h-3.8V7H5.5zM2 10h5v3.6H5.6v6.8h12.8v-6.8H17V10h5v14H2z',
  copier: 'M1 1h15v5h-3V4H4v11h2v3H1zM8 8h15v15H8z',
  coche: 'M8.8 21.3 .6 13l3.2-3.2 5 5L20.2 3.3l3.2 3.2z',
  horloge: 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zM10.5 5.5h3v5.7l4.3 2.6-1.5 2.5-5.8-3.4z',
  boucle: 'M23 .5v9.3h-9.3l3.2-3.2a7 7 0 1 0 1.9 7.1l3.3 1A10.4 10.4 0 1 1 19.4 4.1z',
  bulle: 'M1 2h22v16H11.5L5 23.5V18H1zM10.5 4.8v6.4h3V4.8zM10.5 12.7v2.8h3v-2.8z',
  cloche: 'M10.5 0h3v2.2A7 7 0 0 1 19 9v7l3 3v1.5H2V19l3-3V9a7 7 0 0 1 5.5-6.8zM9 21.7h6L12 24z',
  personne: 'M12 1a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM1.5 23c0-6 4.5-9.3 10.5-9.3S22.5 17 22.5 23z',
};
const dessin = (d) => (d[0] === '<' ? d : `<path fill-rule="evenodd" d="${d}"/>`);
/** Le picto est décoratif : le mot à côté, ou l'aria-label du bouton, dit la même chose. */
export const pic = (nom, classe = '') => `<svg class="pic ${classe}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${dessin(T[nom] || T.ticket)}</svg>`;

export const CATEGORIES = {
  ticket: 'Autre', ciseaux: 'Coiffeur', telephone: 'Téléphone', goutte: 'Eau', maison: 'Maison', cadeau: 'Cadeau', ecole: 'École', repas: 'Repas',
  sport: 'Sport', loisir: 'Sortie', sante: 'Santé', vetement: 'Habits', transport: 'Transport', argent: 'Argent', virement: 'Virement',
};
// Le premier mot reconnu gagne : l'ordre compte (« Cadeau foot » est un cadeau, « Repas de classe » un repas)
const MOTS = [
  ['cadeau', /cadeau|anniversaire|\bnoel\b/], ['ciseaux', /coiffeu|coupe de cheveux/], ['goutte', /adoucisseur|\beau\b/],
  ['telephone', /telephone|\btel\b|forfait|mobile|\bsim\b|ecran|coque/], ['virement', /\bwero\b|virement|rembours|\bdette/],
  ['repas', /cantine|repas|restau|gouter|pizza|traiteur/], ['sante', /medecin|docteur|dentiste|pharmac|lunettes|ortho|kine|mutuelle|ophtalm|sante|psy|vaccin/],
  ['vetement', /vetement|habit|chaussure|basket|tennis|pantalon|\bjean\b|manteau|blouson|t-?shirt|\bpull\b|survetement|maillot/],
  ['sport', /sport|\bfoot|licence|rugby|judo|piscine|natation|\bvelo\b|danse|\bclub\b/],
  ['transport', /\btrain\b|\bbus\b|\bcar\b|essence|trajet|peage|permis|scooter|transport|navigo/],
  ['ecole', /ecole|college|lycee|scolaire|classe|fourniture|cahier|\blivres?\b|cartable|rentree|etude/],
  ['loisir', /\bpij\b|theatre|cinema|concert|sortie|vacances|colonie|\bcolo\b|centre|console|\bjeux?\b|musique|voyage|parc\b/],
  ['maison', /\blit\b|matelas|bureau|meuble|chambre|electricite|loyer/],
];
export function deviner(objet, type) {
  if (type === 'recette') return 'argent';
  if (type === 'versement') return 'virement';
  const t = String(objet || '').toLowerCase().normalize('NFC').replace(/dû/g, 'dette').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return MOTS.find(([, r]) => r.test(t))?.[0] || 'ticket';
}
export const picto = (r) => (CATEGORIES[r.categorie] ? r.categorie : deviner(r.objet, r.type));
