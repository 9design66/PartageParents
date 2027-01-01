// node tests/api.test.mjs : installation, droits, calcul et sécurité, sur une base LOCALE VIDE.
// Prérequis : config/config.php local (code_installation 'code-de-test-123', 'debug' et 'alertes_test' à true) et
// PHP_CLI_SERVER_WORKERS=6 php -S 127.0.0.1:8080 -t public tools/dev-router.php
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const URL_ = 'http://127.0.0.1:8080';
let n = 0;
const ok = (nom) => { n++; console.log('ok  ' + nom); };

class Client {
  cookie = ''; csrf = '';
  async req(method, chemin, corps, entetes = {}) {
    const r = await fetch(`${URL_}/api/${chemin}`, { method, headers: { Cookie: this.cookie, ...(method !== 'GET' && { 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf }), ...entetes }, body: method === 'GET' ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps ?? {}) });
    for (const c of r.headers.getSetCookie()) this.cookie = c.split(';')[0];
    const t = await r.text();
    let d = null; try { d = JSON.parse(t); } catch { d = t; }
    if (d?.csrf) this.csrf = d.csrf;
    return { s: r.status, d, h: r.headers };
  }
}
const installer = (f) => fetch(`${URL_}/install.php`, { method: 'POST', body: new URLSearchParams(f) }).then((r) => r.text());
const dep = (x) => ({ cle: randomUUID(), objet: 'Test', montant: 1000, payeur: 'papa', partage: 'moitie', date: '2027-01-02', note: '', ...x });

// Installation
let h = await installer({ code: 'mauvais', parent: 'papa', identifiant: 'fred', mot_de_passe: 'motdepasse1' });
assert.match(h, /code d’installation n’est pas/); ok('installation refusée sans le bon code');
h = await installer({ code: 'code-de-test-123', parent: 'papa', identifiant: 'fred', mot_de_passe: 'motdepasse1' });
assert.match(h, /C’est prêt/); ok('installation avec le bon code');
h = await installer({ code: 'code-de-test-123', parent: 'papa', identifiant: 'pirate', mot_de_passe: 'motdepasse1' });
assert.doesNotMatch(h, /<form|C’est prêt/);
assert.equal((await fetch(`${URL_}/install.php`)).status, 404); ok('après l’installation, la page n’existe plus');

// Sans connexion : rien
const x = new Client();
for (const [m, c] of [['GET', 'etat'], ['GET', 'export'], ['POST', 'depenses'], ['PUT', 'depenses/1'], ['DELETE', 'depenses/25'], ['POST', 'depenses/25/restaurer'], ['POST', 'reglements'], ['DELETE', 'reglements/1'], ['POST', 'modeles'], ['DELETE', 'modeles/1'], ['POST', 'invitation'], ['PUT', 'mon-email'], ['POST', 'mot-de-passe'], ['POST', 'logout'], ['PUT', 'depenses/25/note'], ['GET', 'nouveautes'], ['POST', 'vu'], ['GET', 'alertes'], ['POST', 'alertes'], ['DELETE', 'alertes'], ['POST', 'signalements'], ['PUT', 'signalements/1'], ['POST', 'depenses/25/recu'], ['POST', 'reglements/1/recu'], ['POST', 'depenses/25/desaccord'], ['DELETE', 'depenses/25/desaccord'], ['POST', 'depenses/25/messages'], ['PUT', 'rappel']])
  assert.equal((await x.req(m, c)).s, 401, `${m} ${c}`);
ok('toutes les routes privées refusent un inconnu');
assert.equal((await x.req('GET', 'me')).d.utilisateur, null);
assert.equal((await x.req('POST', 'login', { identifiant: 'maman', mot_de_passe: '' })).s, 401); ok('compte pas encore activé : connexion impossible');

const papa = new Client();
assert.equal((await papa.req('POST', 'login', { identifiant: 'fred', mot_de_passe: 'motdepasse1' })).s, 200);
let e = (await papa.req('GET', 'etat')).d;
const sommes = (e_) => { const a = { papa: 0, maman: 0 }; for (const l of e_.depenses.filter((l) => l.reglement_id === null)) a[l.type === 'recette' ? { papa: 'maman', maman: 'papa' }[l.payeur] : l.payeur] += l.type === 'versement' || l.partage === 'total' ? l.montant : l.partage === 'aucun' ? 0 : Math.floor((l.montant + 1) / 2); return a.papa - a.maman; };
const ouv = (e_) => e_.depenses.filter((l) => l.reglement_id === null).length;
assert.equal(e.depenses.length, 25); assert.equal(ouv(e), 3); assert.equal(sommes(e), 3192); assert.equal(e.autre_actif, false);
assert.ok(!JSON.stringify(e).includes('mot_de_passe')); ok('reprise du tableau : 25 lignes, 3 ouvertes, solde 31,92 €');

// CSRF et format
const bon = papa.csrf; papa.csrf = 'faux';
assert.equal((await papa.req('POST', 'depenses', dep())).s, 419); papa.csrf = bon;
assert.equal((await papa.req('POST', 'depenses', dep(), { 'Content-Type': 'text/plain' })).s, 415); ok('envoi refusé sans jeton CSRF ou hors JSON');

// Invitation
const l1 = (await papa.req('POST', 'invitation')).d.lien, l2 = (await papa.req('POST', 'invitation')).d.lien;
const jeton = l2.split('/acces/')[1], maman = new Client();
assert.equal((await maman.req('POST', 'acces/verifier', { jeton: l1.split('/acces/')[1] })).s, 410);
assert.deepEqual((await maman.req('POST', 'acces/verifier', { jeton })).d, { type: 'invitation', identifiant: 'maman', parent: 'maman' });
assert.equal((await maman.req('POST', 'acces', { jeton, identifiant: 'fred', nouveau: 'motdepasse2' })).s, 400); // identifiant pris : le lien reste valable
assert.equal((await maman.req('POST', 'acces', { jeton, identifiant: 'maman66', nouveau: 'court' })).s, 400);
const deuxFois = await Promise.all([maman, new Client()].map((c) => c.req('POST', 'acces', { jeton, identifiant: 'maman66', nouveau: 'motdepasse2' })));
assert.deepEqual(deuxFois.map((r) => r.s).sort(), [200, 410]);
const m2 = new Client();
assert.equal((await m2.req('POST', 'login', { identifiant: 'maman66', mot_de_passe: 'motdepasse2' })).s, 200); ok('invitation : usage unique, un nouveau lien annule l’ancien');
assert.equal((await papa.req('POST', 'invitation')).s, 409); ok('Papa ne peut plus créer de lien une fois le compte de Maman activé');

// Dépenses
const d1 = dep({ objet: 'Cantine <b>', montant: 4551, payeur: 'maman' });
const id = (await m2.req('POST', 'depenses', d1)).d.id;
assert.equal((await m2.req('POST', 'depenses', d1)).d.id, id);
e = (await papa.req('GET', 'etat')).d; assert.equal(ouv(e), 4); assert.equal(sommes(e), 3192 - 2276); ok('envoi répété : pas de doublon, l’autre parent voit la ligne');
for (const f of [{ montant: 0 }, { montant: -5 }, { montant: 10.5 }, { montant: '100' }, { montant: 1e12 }, { payeur: 'voisin' }, { partage: 'x' }, { date: '2027-02-30' }, { date: ['a'] }, { objet: '' }, { objet: 'x'.repeat(81) }, { objet: ['a'] }, { note: 'x'.repeat(1001) }, { note: ['a'] }, { cle: 'x' }, { type: 'versement' }, { tous_les: 5 }])
  assert.equal((await papa.req('POST', 'depenses', dep(f))).s, 400, JSON.stringify(f));
assert.equal((await papa.req('POST', 'depenses', '{"a":')).s, 400);
assert.equal((await papa.req('POST', 'depenses', dep({ note: 'x'.repeat(30000) }))).s, 413); ok('saisies invalides refusées');
const v = e.depenses.find((l) => l.id === id).version;
assert.equal((await papa.req('PUT', `depenses/${id}`, { ...d1, montant: 5000, version: v })).s, 200);
assert.equal((await m2.req('PUT', `depenses/${id}`, { ...d1, montant: 6000, version: v })).s, 409); ok('deux modifications en même temps : la seconde est prévenue');
assert.equal((await papa.req('PUT', 'depenses/1', { ...d1, version: 1 })).s, 409);
assert.equal((await papa.req('DELETE', 'depenses/1')).s, 409); ok('une ligne déjà réglée ne se modifie plus');
assert.equal((await papa.req('DELETE', `depenses/${id}`)).s, 200);
assert.equal((await papa.req('POST', `depenses/${id}/restaurer`)).s, 200); ok('suppression annulable');
const mod = e.modeles[0];
await papa.req('POST', 'depenses', dep({ objet: 'Adoucisseur janvier', montant: 3300, modele_id: mod.id, mois: '2027-01' }));
for (const mois of ['2027-01', '2027-03', '2099-12', '2027-13', null]) assert.equal((await m2.req('POST', 'depenses', dep({ modele_id: mod.id, mois }))).s, 409, mois);
e = (await papa.req('GET', 'etat')).d; { const m_ = e.modeles.find((x_) => x_.id === mod.id); assert.equal(m_.prochain, '2027-02'); assert.equal(m_.montant, 3300); } ok('frais mensuel : mois suivant et montant retenus');

e = (await m2.req('GET', 'etat')).d;
assert.ok(e.journal.some((j) => j.parent === 'papa' && j.texte === 'a modifié « Cantine <b> » : montant 45,51 € → 50,00 €'), JSON.stringify(e.journal));
assert.ok(e.journal.some((j) => j.parent === 'papa' && j.texte.startsWith('a supprimé « Cantine'))); ok('chaque changement est visible de l’autre parent');

// Notes : plusieurs lignes, et aussi sur une ligne déjà réglée, sans toucher au calcul
await papa.req('PUT', 'depenses/1/note', { note: 'Première ligne\r\nDeuxième \u0007 ligne' });
let ln = (await m2.req('GET', 'etat')).d.depenses.find((l) => l.id === 1);
assert.equal(ln.note, 'Première ligne\nDeuxième   ligne'); assert.equal(ln.reglement_id, 1); assert.equal(ln.montant, 8500);
await papa.req('PUT', 'depenses/1/note', { note: '' }); assert.equal((await m2.req('GET', 'etat')).d.depenses.find((l) => l.id === 1).note, null); ok('note sur une ligne réglée, retours à la ligne gardés');

// Nouveautés : celles de l'autre seulement, jusqu'à « J'ai vu »
let nv = (await m2.req('GET', 'nouveautes')).d.nouveautes;
assert.ok(nv.length > 0 && nv.every((n) => n.parent === 'papa'));
await m2.req('POST', 'vu', { id: nv[0].id }); assert.equal((await m2.req('GET', 'nouveautes')).d.nouveautes.length, 0);
await m2.req('POST', 'vu', { id: 1 }); assert.equal((await m2.req('GET', 'nouveautes')).d.nouveautes.length, 0);
await m2.req('POST', 'vu', { id: 9999999 }); // un numéro inventé ne masque pas les changements à venir

// Signalements
assert.equal((await m2.req('POST', 'signalements', { type: 'x', texte: 'a' })).s, 400);
assert.equal((await m2.req('POST', 'signalements', { type: 'bug', texte: ' ' })).s, 400);
assert.equal((await m2.req('POST', 'signalements', { type: 'bug', texte: 'Le bouton\nne marche pas', contexte: 'Version test' })).s, 201);
let sg = (await papa.req('GET', 'etat')).d.signalements; assert.equal(sg.length, 1); assert.equal(sg[0].parent, 'maman'); assert.equal(sg[0].texte, 'Le bouton\nne marche pas');
await papa.req('PUT', `signalements/${sg[0].id}`, { traite: true }); assert.equal(+(await m2.req('GET', 'etat')).d.signalements[0].traite, 1); ok('signalements : envoi, suivi et validation');
await papa.req('POST', 'signalements', { type: 'idee', texte: 'Autre idée' });
for (const traite of [true, false]) { // supprimable qu'il soit traité ou non
  const { signalements } = (await m2.req('GET', 'etat')).d, cible = signalements.find((s_) => !!+s_.traite === traite);
  assert.equal((await m2.req('DELETE', `signalements/${cible.id}`)).s, 200); assert.equal((await papa.req('DELETE', `signalements/${cible.id}`)).s, 409);
  assert.ok(!(await papa.req('GET', 'etat')).d.signalements.some((s_) => s_.id === cible.id));
  assert.equal((await papa.req('POST', `signalements/${cible.id}/restaurer`)).s, 200); assert.equal((await papa.req('POST', `signalements/${cible.id}/restaurer`)).s, 409);
  assert.ok((await m2.req('GET', 'etat')).d.signalements.some((s_) => s_.id === cible.id && !!+s_.traite === traite));
}
assert.equal((await x.req('DELETE', 'signalements/1')).s, 401); ok('signalement supprimé, traité ou non, puis remis');

// Alertes : adresses autorisées seulement, message vide, signature valable, abonnement expiré effacé
{
  const { createServer } = await import('node:http');
  const { webcrypto } = await import('node:crypto');
  const recus = [];
  const srv = createServer((q_, r_) => { let c = ''; q_.on('data', (x_) => { c += x_; }); q_.on('end', () => { recus.push({ url: q_.url, m: q_.method, h: q_.headers, c }); r_.writeHead(q_.url === '/perime' ? 410 : 201); r_.end(); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const { cle } = (await m2.req('GET', 'alertes')).d;
  assert.equal(Buffer.from(cle, 'base64url').length, 65); assert.equal((await papa.req('GET', 'alertes')).d.cle, cle);
  for (const adresse of ['http://fcm.googleapis.com/a', 'https://exemple.fr/a', 'https://fcm.googleapis.com.exemple.fr/a', 'https://fcm.googleapis.com@exemple.fr/a', 'https://fcm.googleapis.com:8443/a', 'https://127.0.0.1/a', 'https://localhost/a', 'file:///etc/passwd', 'gopher://push.apple.com/', 'https://fcm.googleapis.com\\@exemple.fr/', 'https://fcm.googleapis.com/a b', 'x'.repeat(2000), null, ['a']])
    assert.equal((await m2.req('POST', 'alertes', { adresse })).s, 400, String(adresse));
  for (const adresse of ['https://fcm.googleapis.com/fcm/send/abc:DEF', 'https://web.push.apple.com/QAbc', 'https://updates.push.services.mozilla.com/wpush/v2/gAAA'])
    { assert.equal((await m2.req('POST', 'alertes', { adresse })).s, 201, adresse); assert.equal((await m2.req('DELETE', 'alertes', { adresse })).s, 200); }
  for (const u of ['/maman', '/perime']) assert.equal((await m2.req('POST', 'alertes', { adresse: base + u })).s, 201);
  await papa.req('POST', 'alertes', { adresse: base + '/papa' });
  const prov = (await papa.req('POST', 'depenses', dep({ objet: 'Alerte', partage: 'aucun' }))).d.id;
  await new Promise((r) => setTimeout(r, 900));
  assert.deepEqual(recus.map((r) => r.url).sort(), ['/maman', '/perime']); ok('alerte envoyée à l’autre parent, pas à l’auteur');
  const r = recus.find((x_) => x_.url === '/maman'); assert.equal(r.c, ''); assert.equal(r.m, 'POST'); assert.equal(r.h.ttl, '86400');
  const [, t, k] = r.h.authorization.match(/^vapid t=(\S+), k=(\S+)$/); assert.equal(k, cle);
  const [e_, p_, g_] = t.split('.'), pj = JSON.parse(Buffer.from(p_, 'base64url')); assert.equal(pj.aud, base); assert.match(pj.sub, /^mailto:.+@/); assert.ok(pj.exp > Date.now() / 1000 && pj.exp < Date.now() / 1000 + 86400);
  const pk = await webcrypto.subtle.importKey('raw', Buffer.from(cle, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pk, Buffer.from(g_, 'base64url'), Buffer.from(`${e_}.${p_}`))); ok('alerte vide (rien ne passe par Google ou Apple) et signature valable');
  recus.length = 0; await papa.req('DELETE', `depenses/${prov}`); await new Promise((r_) => setTimeout(r_, 900));
  assert.deepEqual(recus.map((x_) => x_.url), ['/maman']); ok('appareil désabonné oublié tout seul');
  recus.length = 0; assert.equal((await papa.req('PUT', 'depenses/1', { ...dep(), version: 1 })).s, 409); await new Promise((r_) => setTimeout(r_, 500)); assert.equal(recus.length, 0); ok('pas d’alerte si rien n’a changé');
  assert.ok((await m2.req('GET', 'nouveautes')).d.nouveautes.some((n) => n.texte.includes('Alerte')));
  srv.close();
  recus.length = 0; assert.equal((await papa.req('PUT', 'depenses/1/note', { note: 'x' })).s, 200); ok('service d’alerte injoignable : la modification passe quand même');
  await m2.req('DELETE', 'alertes', { adresse: base + '/maman' }); await papa.req('DELETE', 'alertes', { adresse: base + '/papa' });
}

// Remboursements : solde = 3192 - 2500 + 1650 = 2342, dû par Maman
assert.equal(sommes(e), 2342);
const reg = (o) => ({ cle: randomUUID(), montant: 2342, date: '2027-01-05', moyen: 'Wero', solde_vu: 2342, de: 'maman', lignes_vues: ouv(e), ...o });
assert.equal((await papa.req('POST', 'reglements', reg({ solde_vu: 9999, montant: 9999 }))).s, 409);
assert.equal((await papa.req('POST', 'reglements', reg({ lignes_vues: 1 }))).s, 409); ok('remboursement refusé si les comptes ont changé entre-temps');
assert.equal((await papa.req('POST', 'reglements', reg({ montant: 1000 }))).d.solde, false);
e = (await papa.req('GET', 'etat')).d; assert.equal(sommes(e), 1342); ok('versement partiel');
const total = { montant: 1342, solde_vu: 1342, lignes_vues: ouv(e) };
const course = await Promise.all([papa, m2, papa, m2].map((c) => c.req('POST', 'reglements', reg(total))));
assert.deepEqual(course.map((r) => r.s).sort(), [201, 409, 409, 409]);
e = (await papa.req('GET', 'etat')).d; assert.equal(ouv(e), 0); assert.equal(e.reglements.length, 2); ok('quatre remboursements au même instant : un seul enregistré');
assert.equal((await papa.req('DELETE', 'reglements/1')).s, 409);
assert.equal((await papa.req('DELETE', `reglements/${e.reglements[0].id}`)).s, 200);
e = (await papa.req('GET', 'etat')).d; assert.equal(sommes(e), 1342); assert.equal(ouv(e), 6);
assert.equal((await papa.req('DELETE', 'reglements/1')).s, 409); ok('annulation d’un remboursement, jamais de la reprise');

// Argent reçu : prime de 350 € touchée par Maman, la moitié revient à Papa
{
  const avant = sommes((await papa.req('GET', 'etat')).d), prime = { type: 'recette', objet: 'Prime de rentrée', montant: 35000, payeur: 'maman' };
  const pid = (await m2.req('POST', 'depenses', dep(prime))).d.id;
  let x_ = (await papa.req('GET', 'etat')).d; assert.equal(sommes(x_) - avant, 17500);
  assert.ok(x_.journal[0].texte.includes('350,00 € reçus par Maman')); ok('argent reçu par Maman : elle doit la moitié à Papa');
  const lg = x_.depenses.find((l) => l.id === pid);
  assert.equal((await papa.req('PUT', `depenses/${pid}`, { ...dep(prime), type: 'versement', version: lg.version })).s, 400);
  assert.equal((await papa.req('PUT', `depenses/${pid}`, { ...dep(prime), type: 'depense', version: lg.version })).s, 200);
  assert.equal(sommes((await papa.req('GET', 'etat')).d) - avant, -17500); ok('dépense changée en argent reçu, et inversement');
  await papa.req('DELETE', `depenses/${pid}`);
  // déjà viré : le solde ne bouge pas, la ligne est réglée tout de suite
  const p2 = dep({ ...prime, deja_vire: true }), nr = (await papa.req('GET', 'etat')).d.reglements.length;
  const id2 = (await m2.req('POST', 'depenses', p2)).d.id; assert.equal((await m2.req('POST', 'depenses', p2)).d.id, id2);
  x_ = (await papa.req('GET', 'etat')).d; assert.equal(sommes(x_), avant); assert.equal(x_.reglements.length, nr + 1);
  assert.deepEqual([x_.reglements[0].de, x_.reglements[0].montant, x_.depenses.find((l) => l.id === id2).reglement_id], ['maman', 17500, x_.reglements[0].id]);
  assert.equal((await papa.req('DELETE', `reglements/${x_.reglements[0].id}`)).s, 200);
  assert.equal(sommes((await papa.req('GET', 'etat')).d) - avant, 17500); await papa.req('DELETE', `depenses/${id2}`); ok('part déjà virée : réglée d’office, et annulable');
}

// Frais réguliers : fréquence, modification, mois suivant
{
  const lire = async () => (await papa.req('GET', 'etat')).d.modeles;
  await papa.req('POST', 'depenses', dep({ objet: 'Licence de foot', montant: 12000, date: '2026-09-10', tous_les: 12, partage: 'aucun' }));
  let l = (await lire()).find((x_) => x_.objet === 'Licence de foot'); assert.deepEqual([l.prochain, l.tous_les], ['2027-09', 12]);
  for (const f of [{ tous_les: 5 }, { tous_les: '3' }, { tous_les: 0 }, { prochain: '2027-13' }, { prochain: null, dernier: null }, { objet: '' }, { type: 'versement' }]) assert.equal((await papa.req('PUT', `modeles/${l.id}`, { ...l, ...f })).s, 400, JSON.stringify(f));
  assert.equal((await papa.req('PUT', `modeles/${l.id}`, { ...l, tous_les: 3, prochain: '2026-11', montant: 4000 })).s, 200);
  l = (await lire()).find((x_) => x_.id === l.id); assert.deepEqual([l.prochain, l.tous_les, l.montant], ['2026-11', 3, 4000]);
  assert.equal((await papa.req('POST', 'depenses', dep({ modele_id: l.id, mois: '2026-11', partage: 'aucun' }))).s, 201);
  assert.equal((await lire()).find((x_) => x_.id === l.id).prochain, '2027-02');
  assert.ok((await papa.req('GET', 'etat')).d.journal.some((j) => j.texte.includes('fréquence chaque année → chaque trimestre, prochaine fois 09/2027 → 11/2026')));
  assert.equal((await papa.req('DELETE', `modeles/${l.id}`)).s, 200); assert.equal((await papa.req('PUT', `modeles/${l.id}`, l)).s, 409); ok('frais réguliers : fréquence modifiable, arrêt, prochain mois calculé');
  // téléphone resté en version 1.1
  await papa.req('POST', 'depenses', dep({ objet: 'Vieux', partage: 'aucun', mensuel: true, date: '2026-12-02' }));
  l = (await lire()).find((x_) => x_.objet === 'Vieux'); assert.deepEqual([l.prochain, l.dernier, l.tous_les], ['2027-01', '2026-12', 1]); await papa.req('DELETE', `modeles/${l.id}`); ok('ancienne version de l’appli encore comprise');
}

// « Pas d'accord » : la discussion reste sur la ligne, et seul celui qui conteste peut la clore
{
  const lire = async () => (await papa.req('GET', 'etat')).d, solde0 = sommes(await lire());
  const did = (await papa.req('POST', 'depenses', dep({ objet: 'Contestée', montant: 4000 }))).d.id, ligne = async () => (await lire()).depenses.find((l) => l.id === did);
  assert.equal((await papa.req('POST', `depenses/${did}/messages`, { texte: 'a' })).s, 409);
  for (const texte of ['', ' ', ['a'], 'x'.repeat(501)]) assert.equal((await m2.req('POST', `depenses/${did}/desaccord`, { texte })).s, 400);
  const course = await Promise.all([1, 2].map(() => m2.req('POST', `depenses/${did}/desaccord`, { texte: 'Trop cher\npour moi' })));
  assert.deepEqual(course.map((r) => r.s).sort(), [201, 409]); assert.equal((await ligne()).desaccord_de, 'maman');
  assert.equal(sommes(await lire()), solde0 + 2000); ok('désaccord : noté une seule fois, le solde ne bouge pas');
  assert.equal((await papa.req('POST', `depenses/${did}/messages`, { texte: 'Pourquoi ?' })).s, 201);
  assert.deepEqual((await lire()).messages.filter((x_) => x_.depense_id === did).map((x_) => [x_.parent, x_.texte]), [['maman', 'Trop cher\npour moi'], ['papa', 'Pourquoi ?']]);
  assert.equal((await papa.req('DELETE', `depenses/${did}/desaccord`)).s, 403); assert.equal((await m2.req('DELETE', `depenses/${did}/desaccord`)).s, 200);
  assert.equal((await ligne()).desaccord_de, null); assert.equal((await papa.req('POST', `depenses/${did}/messages`, { texte: 'a' })).s, 409); ok('désaccord : réponse, puis accord donné par celui qui contestait');
  await m2.req('POST', `depenses/${did}/desaccord`, { texte: 'Encore' }); await papa.req('DELETE', `depenses/${did}`);
  assert.ok(!(await lire()).messages.some((x_) => x_.depense_id === did)); assert.equal((await m2.req('POST', `depenses/${did}/messages`, { texte: 'a' })).s, 409);
  assert.equal((await m2.req('POST', 'depenses/1/desaccord', { texte: 'a' })).s, 409); ok('pas de discussion sur une ligne supprimée ou déjà réglée');
}

// « Bien reçu » : seulement par celui qui touche l'argent
{
  let x_ = (await papa.req('GET', 'etat')).d; const s0 = sommes(x_); assert.ok(s0 > 500);
  assert.ok(x_.reglements.every((r) => r.recu_le)); // tout ce qui existait avant est considéré comme reçu
  const rg = (o) => ({ cle: randomUUID(), date: '2027-01-06', moyen: 'Wero', de: 'maman', ...o });
  await m2.req('POST', 'reglements', rg({ montant: 500, solde_vu: s0, lignes_vues: ouv(x_) }));
  x_ = (await papa.req('GET', 'etat')).d; let v_ = x_.depenses[0]; assert.deepEqual([v_.type, v_.recu], ['versement', 0]);
  assert.equal((await m2.req('POST', `depenses/${v_.id}/recu`)).s, 403); assert.equal((await papa.req('POST', `depenses/${v_.id}/recu`)).s, 200);
  assert.equal((await papa.req('POST', 'depenses/25/recu')).s, 409); // une dépense n'est pas un versement
  x_ = (await papa.req('GET', 'etat')).d; assert.equal(x_.depenses[0].recu, 1); assert.equal(x_.journal.filter((j) => j.texte === 'a bien reçu 5,00 € de Maman').length, 1);
  await papa.req('POST', `depenses/${v_.id}/recu`); assert.equal((await papa.req('GET', 'etat')).d.journal.filter((j) => j.texte.startsWith('a bien reçu')).length, 1); ok('versement confirmé par celui qui le reçoit, une seule fois');
  await papa.req('POST', 'reglements', rg({ montant: 100, solde_vu: s0 - 500, lignes_vues: ouv(x_) }));
  x_ = (await papa.req('GET', 'etat')).d; assert.equal(x_.depenses[0].recu, 1); ok('noté par celui qui reçoit : pas besoin de confirmer');
  await m2.req('POST', 'reglements', rg({ montant: s0 - 600, solde_vu: s0 - 600, lignes_vues: ouv(x_) }));
  x_ = (await papa.req('GET', 'etat')).d; const r_ = x_.reglements[0]; assert.equal(ouv(x_), 0); assert.equal(r_.recu_le, null);
  assert.equal((await m2.req('POST', `reglements/${r_.id}/recu`)).s, 403); assert.equal((await papa.req('POST', `reglements/${r_.id}/recu`)).s, 200);
  assert.ok((await m2.req('GET', 'etat')).d.reglements[0].recu_le); assert.equal((await papa.req('POST', 'reglements/9999/recu')).s, 409); ok('remboursement total confirmé');
  assert.equal((await papa.req('DELETE', `reglements/${r_.id}`)).s, 200);
}

// Pictos : même liste dans l'appli et sur le serveur
{
  const { readFileSync } = await import('node:fs');
  const P = await import('data:text/javascript,' + encodeURIComponent(readFileSync(new URL('../public/js/pictos.js', import.meta.url), 'utf8')));
  assert.deepEqual([...readFileSync(new URL('../public/api.php', import.meta.url), 'utf8').match(/const CATEGORIES = \[(.+?)\]/)[1].matchAll(/'(\w+)'/g)].map((m_) => m_[1]).sort(), Object.keys(P.CATEGORIES).sort());
  for (const [n_, c_] of [['Coiffeur 24/07', 'ciseaux'], ['Dû erreur wero', 'virement'], ['Du pain', 'ticket'], ['Téléphone Tiago', 'telephone'], ['Livre Français 5ème', 'ecole'], ['Cadeau foot', 'cadeau'], ['<b>', 'ticket']]) assert.equal(P.deviner(n_, 'depense'), c_, n_);
  assert.equal((await papa.req('POST', 'depenses', dep({ categorie: 'pirate' }))).s, 400); assert.equal((await papa.req('POST', 'depenses', dep({ categorie: ['sport'] }))).s, 400);
  const pid = (await papa.req('POST', 'depenses', dep({ categorie: 'sport', partage: 'aucun' }))).d.id, lg = async () => (await papa.req('GET', 'etat')).d.depenses.find((l) => l.id === pid);
  const { cle, ...sans } = dep({ partage: 'aucun' });
  await papa.req('PUT', `depenses/${pid}`, { ...sans, montant: 1200, version: 1 }); assert.equal((await lg()).categorie, 'sport');
  await papa.req('PUT', `depenses/${pid}`, { ...sans, montant: 1200, categorie: 'sante', version: 2 }); assert.equal((await lg()).categorie, 'sante');
  assert.equal((await papa.req('GET', 'etat')).d.journal[0].texte, 'a changé le picto de « Test »'); await papa.req('DELETE', `depenses/${pid}`); ok('pictos : devinés, choisis, et gardés par une ancienne version de l’appli');
}

// Frais automatiques, rappel du mois
{
  const { execFileSync } = await import('node:child_process');
  const php = (code) => execFileSync('php', ['-r', ['bootstrap', 'calcul', 'alertes', 'regulier'].map((f) => `require '${new URL(`../app/${f}.php`, import.meta.url).pathname}';`).join('') + code]).toString();
  const lire = async () => (await papa.req('GET', 'etat')).d, mois = php("echo date('Y-m');"), avant_ = php("echo plus_mois(date('Y-m'), -1);"), apres = php("echo plus_mois(date('Y-m'), 1);"), nom = php("echo MOIS[(int)date('n') - 1];");
  let x_ = await lire(); const s0 = sommes(x_), n0 = x_.depenses.length, m_ = x_.modeles.find((x) => x.objet === 'Forfait Tiago');
  assert.equal(m_.auto, 0);
  assert.equal((await papa.req('PUT', `modeles/${m_.id}`, { ...m_, auto: true, montant: 0 })).s, 400);
  assert.equal((await papa.req('PUT', `modeles/${m_.id}`, { ...m_, auto: true, prochain: apres })).s, 200);
  assert.equal((await lire()).depenses.length, n0); ok('frais automatique : rien avant le mois prévu');
  await papa.req('PUT', `modeles/${m_.id}`, { ...m_, auto: true, prochain: avant_ });
  await Promise.all([papa, m2, papa, m2, papa, m2].map((c) => c.req('GET', 'etat')));
  x_ = await lire(); assert.equal(x_.depenses.length, n0 + 2); assert.equal(sommes(x_), s0 - 1300);
  assert.deepEqual([x_.depenses[0].objet, x_.depenses[0].date, x_.depenses[0].cree_par], [`Forfait Tiago ${nom}`, `${mois}-01`, null]);
  assert.equal(x_.modeles.find((x) => x.id === m_.id).prochain, apres);
  assert.ok(x_.nouveautes.some((n_) => n_.parent === null && n_.texte.includes('s’est ajouté tout seul'))); ok('frais automatique : ajouté une seule fois, même avec six ouvertures simultanées, mois manqué rattrapé');
  const { auto, ...vieux } = x_.modeles.find((x) => x.id === m_.id); await papa.req('PUT', `modeles/${m_.id}`, { ...vieux, montant: 1400 });
  assert.deepEqual((({ auto: a_, montant }) => [a_, montant])((await lire()).modeles.find((x) => x.id === m_.id)), [1, 1400]); await papa.req('PUT', `modeles/${m_.id}`, { ...m_, auto: false }); 
  await papa.req('POST', 'depenses', dep({ objet: 'Cantine janvier', partage: 'aucun', tous_les: 1, auto: true, date: '2025-01-10' }));
  const c_ = (await lire()).modeles.find((x) => x.objet === 'Cantine'); assert.equal(c_.auto, 1); assert.ok(c_.prochain >= mois); await papa.req('DELETE', `modeles/${c_.id}`); ok('créé en automatique : le mois est retiré du nom, et le passé n’est pas rattrapé');

  // rappel
  const { createServer } = await import('node:http'); const recus = [];
  const srv = createServer((q_, r_) => { recus.push(q_.url); q_.resume(); r_.writeHead(201); r_.end(); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const { execFile } = await import('node:child_process'), { promisify } = await import('node:util');
  const phpA = async (code) => (await promisify(execFile)('php', ['-r', ['bootstrap', 'calcul', 'alertes', 'regulier'].map((f) => `require '${new URL(`../app/${f}.php`, import.meta.url).pathname}';`).join('') + code])).stdout;
  assert.equal((await papa.req('GET', 'nouveautes')).d.rappel, null);
  await papa.req('POST', 'alertes', { adresse: base + '/papa' }); await m2.req('POST', 'alertes', { adresse: base + '/maman' }); await m2.req('PUT', 'rappel', { actif: false });
  assert.equal(await phpA('echo envoyer_rappels(8);'), '0'); assert.equal(await phpA('echo envoyer_rappels(1);'), '1'); assert.equal(await phpA('echo envoyer_rappels(2);'), '0');
  assert.deepEqual(recus, ['/papa']);
  const rp = (await papa.req('GET', 'nouveautes')).d.rappel; assert.match(rp.titre, /^(Maman te doit|Tu dois) .+ €( à Maman)?$/); assert.equal(rp.mois, mois);
  assert.equal((await m2.req('GET', 'nouveautes')).d.rappel, null); await m2.req('PUT', 'rappel', { actif: true }); assert.equal(await phpA('echo envoyer_rappels(3);'), '1');
  assert.match((await m2.req('GET', 'nouveautes')).d.rappel.titre, /^(Papa te doit|Tu dois) .+ €( à Papa)?$/); ok('rappel du mois : une fois par parent, coupé pour celui qui n’en veut pas');
  await papa.req('DELETE', 'alertes', { adresse: base + '/papa' }); await m2.req('DELETE', 'alertes', { adresse: base + '/maman' }); srv.close();
  assert.match(execFileSync('php', [new URL('../tools/quotidien.php', import.meta.url).pathname]).toString(), /0 frais ajouté\(s\), 0 rappel\(s\) envoyé\(s\)/); ok('tâche quotidienne : se lance sans erreur, et ne répète rien');
}

// Renvoi d'une ligne notée hors ligne : même clé, une seule ligne, même supprimée entre-temps
{
  const d_ = dep({ objet: 'Hors ligne', partage: 'aucun', tous_les: 1 }), lire = async () => (await papa.req('GET', 'etat')).d;
  const rep = await Promise.all([1, 2, 3, 4, 5].map(() => papa.req('POST', 'depenses', d_)));
  assert.ok(rep.some((r) => r.s === 201) && rep.every((r) => r.s === 201 || r.s >= 500)); // jamais « refusée » : le téléphone réessaiera
  const { s: s_, d: { id } } = await papa.req('POST', 'depenses', d_); assert.equal(s_, 201);
  let x_ = await lire(); assert.equal(x_.depenses.filter((l) => l.objet === 'Hors ligne').length, 1); assert.equal(x_.modeles.filter((m_) => m_.objet === 'Hors ligne').length, 1);
  await papa.req('DELETE', `depenses/${id}`); assert.equal((await papa.req('POST', 'depenses', d_)).s, 201);
  x_ = await lire(); assert.ok(!x_.depenses.some((l) => l.objet === 'Hors ligne')); await papa.req('DELETE', `modeles/${x_.modeles.find((m_) => m_.objet === 'Hors ligne').id}`);
  ok('ligne renvoyée cinq fois en même temps : enregistrée une seule fois');
}

// Export
await papa.req('POST', 'depenses', dep({ objet: '=1+1', partage: 'aucun', montant: 0 }));
const csv = (await papa.req('GET', 'export')).d; assert.match(csv, /'=1\+1/); assert.match(csv, /Coiffeur décembre/); ok('export CSV, formules neutralisées');

// Mot de passe : les autres appareils sont déconnectés
const papa2 = new Client(); await papa2.req('POST', 'login', { identifiant: 'fred', mot_de_passe: 'motdepasse1' });
await new Promise((r) => setTimeout(r, 1100));
assert.equal((await papa.req('POST', 'mot-de-passe', { mot_de_passe: 'faux', nouveau: 'nouveaumdp' })).s, 400);
assert.equal((await papa.req('POST', 'mot-de-passe', { mot_de_passe: 'motdepasse1', nouveau: 'nouveaumdp' })).s, 200);
assert.equal((await papa.req('GET', 'etat')).s, 200); assert.equal((await papa2.req('GET', 'etat')).s, 401); ok('changement de mot de passe : autres appareils déconnectés');
const avant = papa.cookie; await papa.req('POST', 'logout'); const vieux = new Client(); vieux.cookie = avant;
assert.equal((await vieux.req('GET', 'etat')).s, 401); ok('déconnexion effective côté serveur');

// Mot de passe oublié : même réponse dans tous les cas
assert.deepEqual((await x.req('POST', 'mot-de-passe-oublie', { identifiant: 'inconnu' })).d, { ok: true });
assert.deepEqual((await x.req('POST', 'mot-de-passe-oublie', { identifiant: 'fred' })).d, { ok: true }); ok('mot de passe oublié ne révèle pas les comptes');

// Liens de réinitialisation : une seconde demande n'annule pas la première, l'usage de l'une annule l'autre
{
  const { execFileSync } = await import('node:child_process');
  const php = (code) => execFileSync('php', ['-r', `require '${new URL('../app/bootstrap.php', import.meta.url).pathname}'; require '${new URL('../app/acces.php', import.meta.url).pathname}'; ${code}`]).toString();
  const [a_, b_] = php("$u = (int)q('SELECT id FROM utilisateurs WHERE parent = \"maman\"')->fetchColumn(); echo acces_creer($u, 'mdp', 'x'), ' ', acces_creer($u, 'mdp', 'x');").split(' ').map((l) => l.split('/acces/')[1]);
  assert.ok((await x.req('POST', 'acces/verifier', { jeton: a_ })).s === 200);
  assert.equal((await new Client().req('POST', 'acces', { jeton: a_, nouveau: 'motdepasse3' })).s, 200);
  assert.equal((await x.req('POST', 'acces/verifier', { jeton: b_ })).s, 410);
  assert.equal((await m2.req('GET', 'etat')).s, 401); ok('réinitialisation : les liens reçus restent valables, puis tous annulés, et les sessions fermées');
}

// Force brute, en rafale simultanée
const rafale = await Promise.all(Array.from({ length: 24 }, () => new Client().req('POST', 'login', { identifiant: 'fred', mot_de_passe: 'essai' })));
assert.ok(rafale.filter((r) => r.s === 401).length <= 10, 'trop d’essais acceptés : ' + rafale.filter((r) => r.s === 401).length);
assert.equal((await new Client().req('POST', 'login', { identifiant: 'fred', mot_de_passe: 'nouveaumdp' })).s, 429); ok('force brute freinée, même en rafale');

const { readdirSync } = await import('node:fs');
const sessions = () => readdirSync(new URL('../storage/sessions', import.meta.url)).length;
const nb = sessions();
for (let i = 0; i < 20; i++) { const v_ = new Client(); if (i % 2) v_.cookie = 'tiagoparents_sid=' + randomUUID().replaceAll('-', ''); await v_.req('GET', 'me'); }
assert.equal(sessions(), nb); ok('un visiteur ne crée pas de session sur le serveur');

// Service worker : l'alerte vide va chercher son texte ; sans session, message général
{
  const { runInNewContext } = await import('node:vm');
  const code = await (await fetch(URL_ + '/sw.php')).text();
  const boite = new Map();
  const recevoir = async (reponse) => {
    const ecoute = {}, vues = [];
    const self = { addEventListener: (n_, f) => { ecoute[n_] = f; }, registration: { showNotification: async (t, o) => vues.push([t, o.body]) }, navigator: { setAppBadge: async () => {} }, skipWaiting() {}, clients: {} };
    runInNewContext(code, { self, caches: { open: async () => ({ match: async (k) => boite.get(k), put: async (k, v) => boite.set(k, v) }) }, Response, location: { origin: URL_ }, fetch: reponse, Request, URL });
    let fini; ecoute.push({ waitUntil: (p) => { fini = p; } }); await fini;
    return vues[0];
  };
  const json = (nouveautes) => async () => ({ ok: true, json: async () => ({ nouveautes }) });
  assert.deepEqual(await recevoir(json([{ parent: 'maman', texte: 'a ajouté « Coiffeur »' }])), ['Maman a ajouté « Coiffeur »', 'Suivi des dépenses partagées']);
  assert.deepEqual(await recevoir(json([{ parent: 'papa', texte: 'b' }, { parent: 'papa', texte: 'a' }, { parent: 'papa', texte: 'c' }])), ['Papa b', 'et 2 autres changements']);
  assert.deepEqual(await recevoir(json([{ parent: null, texte: '« Forfait janvier » s’est ajouté tout seul' }])), ['« Forfait janvier » s’est ajouté tout seul', 'Suivi des dépenses partagées']);
  const rappel = async () => ({ ok: true, json: async () => ({ nouveautes: [{ parent: 'papa', texte: 'b' }], rappel: { titre: 'Tu dois 5,00 € à Papa', texte: 'Rappel du mois', mois: '2027-01' } }) });
  assert.deepEqual(await recevoir(rappel), ['Tu dois 5,00 € à Papa', 'Rappel du mois']); assert.deepEqual(await recevoir(rappel), ['Papa b', 'Suivi des dépenses partagées']);
  assert.match((await recevoir(async () => ({ ok: false })))[1], /du nouveau/);
  assert.match((await recevoir(async () => { throw new Error('réseau'); }))[1], /du nouveau/); ok('alerte affichée sur le téléphone, avec ou sans réseau');
}

for (const chemin of ['inscription', 'register', 'signup', 'utilisateurs', 'comptes']) for (const m of ['GET', 'POST', 'PUT']) assert.equal((await new Client().req(m, chemin, { identifiant: 'intrus', mot_de_passe: 'motdepasse9' })).s, 404, chemin);
{ // même en écrivant directement dans la base, un troisième compte est refusé
  const { execFileSync } = await import('node:child_process');
  const r = execFileSync('php', ['-r', `require '${new URL('../app/bootstrap.php', import.meta.url).pathname}'; foreach (['papa', 'maman', 'autre'] as $p) { try { q('INSERT INTO utilisateurs (parent, identifiant) VALUES (?, ?)', [$p, "intrus$p"]); echo 'accepté '; } catch (PDOException $e) { echo 'refusé '; } }`]).toString();
  assert.equal(r, 'refusé refusé refusé '); ok('aucune inscription possible, et la base refuse un troisième compte');
}
for (const c of ['/', '/index.html', '/manifest.webmanifest', '/js/main.js', '/sw.php', '/api/me', '/install.php']) assert.match((await fetch(URL_ + c)).headers.get('x-robots-tag') || '', /noindex/, c);
ok('consigne « ne pas indexer » sur chaque adresse');
const page = await fetch(URL_ + '/'); assert.match(page.headers.get('content-security-policy'), /default-src 'none'/); ok('en-têtes de sécurité');
console.log(`\n${n} vérifications réussies`);
