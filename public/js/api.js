// Appels au serveur (/api/...).
let csrf = null;
export const setCsrf = (t) => { csrf = t; };
export class ErreurReseau extends Error {}
const COUPURE = 'Pas de réseau : rien de sûr n’a été enregistré. Réessaie, il n’y aura pas de doublon.';

/** delai : au-delà, on considère que le réseau est coupé (en millisecondes) */
export async function api(method, chemin, corps, { delai = method === 'GET' ? 8000 : 20000, essai = 0 } = {}) {
  const ctrl = new AbortController();
  const minuterie = setTimeout(() => ctrl.abort(), delai);
  const opt = { method, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }, signal: ctrl.signal };
  if (method !== 'GET') {
    opt.headers['Content-Type'] = 'application/json';
    opt.headers['X-CSRF-Token'] = csrf || '';
    opt.body = JSON.stringify(corps ?? {});
  }
  let r, data;
  try {
    r = await fetch('/api/' + chemin, opt);
    data = await r.json();
  } catch {
    throw new ErreurReseau(COUPURE);
  } finally {
    clearTimeout(minuterie);
  }
  if (r.status === 419 && essai === 0) { // jeton périmé : on en reprend un, une seule fois
    csrf = (await api('GET', 'me')).csrf;
    return api(method, chemin, corps, { delai, essai: 1 });
  }
  if (!r.ok) throw Object.assign(new Error(data?.erreur || `Erreur ${r.status}`), { status: r.status });
  return data;
}
