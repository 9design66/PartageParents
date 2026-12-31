// node tests/api.test.mjs : installation, droits, calcul et sécurité, sur une base LOCALE VIDE.
// Prérequis : config/config.php local (code_installation 'code-de-test-123') et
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
assert.match(h, /déjà installée/); ok('seconde installation refusée');

// Sans connexion : rien
const x = new Client();
for (const [m, c] of [['GET', 'etat'], ['GET', 'export'], ['POST', 'depenses'], ['PUT', 'depenses/1'], ['DELETE', 'depenses/25'], ['POST', 'depenses/25/restaurer'], ['POST', 'reglements'], ['DELETE', 'reglements/1'], ['POST', 'modeles'], ['DELETE', 'modeles/1'], ['POST', 'invitation'], ['PUT', 'mon-email'], ['POST', 'mot-de-passe'], ['POST', 'logout']])
  assert.equal((await x.req(m, c)).s, 401, `${m} ${c}`);
ok('toutes les routes privées refusent un inconnu');
assert.equal((await x.req('GET', 'me')).d.utilisateur, null);
assert.equal((await x.req('POST', 'login', { identifiant: 'maman', mot_de_passe: '' })).s, 401); ok('compte pas encore activé : connexion impossible');

const papa = new Client();
assert.equal((await papa.req('POST', 'login', { identifiant: 'fred', mot_de_passe: 'motdepasse1' })).s, 200);
let e = (await papa.req('GET', 'etat')).d;
const sommes = (e_) => { const a = { papa: 0, maman: 0 }; for (const l of e_.depenses.filter((l) => l.reglement_id === null)) a[l.payeur] += l.type === 'versement' || l.partage === 'total' ? l.montant : l.partage === 'aucun' ? 0 : Math.floor((l.montant + 1) / 2); return a.papa - a.maman; };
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
for (const f of [{ montant: 0 }, { montant: -5 }, { montant: 10.5 }, { montant: '100' }, { montant: 1e12 }, { payeur: 'voisin' }, { partage: 'x' }, { date: '2027-02-30' }, { date: ['a'] }, { objet: '' }, { objet: 'x'.repeat(81) }, { objet: ['a'] }, { note: 'x'.repeat(201) }, { cle: 'x' }, { mois: '2027-13' }])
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
for (const mois of ['2027-01', '2027-03', '2099-12', null]) assert.equal((await m2.req('POST', 'depenses', dep({ modele_id: mod.id, mois }))).s, 409, mois);
e = (await papa.req('GET', 'etat')).d; assert.equal(e.modeles[0].dernier, '2027-01'); assert.equal(e.modeles[0].montant, 3300); ok('frais mensuel : mois suivant et montant retenus');

e = (await m2.req('GET', 'etat')).d;
assert.ok(e.journal.some((j) => j.parent === 'papa' && j.texte === 'a modifié « Cantine <b> » : montant 45,51 € → 50,00 €'), JSON.stringify(e.journal));
assert.ok(e.journal.some((j) => j.parent === 'papa' && j.texte.startsWith('a supprimé « Cantine'))); ok('chaque changement est visible de l’autre parent');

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
assert.equal((await papa.req('DELETE', 'reglements/1')).s, 409); ok('annulation du dernier remboursement seulement, jamais de la reprise');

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
for (let i = 0; i < 20; i++) { const v_ = new Client(); if (i % 2) v_.cookie = 'partage_sid=' + randomUUID().replaceAll('-', ''); await v_.req('GET', 'me'); }
assert.equal(sessions(), nb); ok('un visiteur ne crée pas de session sur le serveur');

const page = await fetch(URL_ + '/'); assert.match(page.headers.get('content-security-policy'), /default-src 'none'/); ok('en-têtes de sécurité');
console.log(`\n${n} vérifications réussies`);
