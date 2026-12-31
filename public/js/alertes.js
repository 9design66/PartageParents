// Alertes sur ce téléphone (Web Push) : activer, couper, et garder l'abonnement à jour.
import { api } from './api.js';
import { $, erreurDans, toast } from './ui.js';

const possible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const abonnement = async () => (possible() ? (await navigator.serviceWorker.ready).pushManager.getSubscription() : null);
const octets = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function activer() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Le téléphone a refusé les alertes. Autorise-les pour ce site dans les réglages du navigateur, puis recommence.');
  const { cle } = await api('GET', 'alertes');
  const reg = await navigator.serviceWorker.ready;
  let a = await reg.pushManager.getSubscription();
  a ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) })
    .catch(() => { throw new Error('Ce navigateur n’a pas pu activer les alertes. Réessaie avec Chrome, ou Safari sur iPhone.'); });
  await api('POST', 'alertes', { adresse: a.endpoint });
}
export async function couper() {
  const a = await abonnement().catch(() => null);
  if (!a) return;
  await api('DELETE', 'alertes', { adresse: a.endpoint });
  await a.unsubscribe();
}
/** À chaque ouverture : le navigateur a pu changer l'adresse, ou un autre parent s'être connecté ici */
export async function entretenir() {
  if (!possible() || Notification.permission !== 'granted') return;
  const a = await abonnement();
  if (a) await api('POST', 'alertes', { adresse: a.endpoint });
}

const PLUS_TARD = 'alertes-plus-tard';
export async function proposer(nomAutre) {
  let refuse = false;
  try { refuse = !!localStorage.getItem(PLUS_TARD); } catch { /* */ }
  $('proposer').hidden = refuse || !possible() || Notification.permission === 'denied' || !!(await abonnement().catch(() => null));
  $('t-proposer').textContent = `Être prévenu quand ${nomAutre} ajoute ou change une dépense`;
}
export function brancher() {
  $('b-alertes-non').onclick = () => { try { localStorage.setItem(PLUS_TARD, '1'); } catch { /* */ } $('proposer').hidden = true; toast('Tu pourras les activer dans le Menu'); };
  $('b-alertes-oui').onclick = async (e) => {
    e.target.disabled = true;
    try { await activer(); $('proposer').hidden = true; toast('Alertes activées'); } catch (err) { toast(err.message); }
    e.target.disabled = false;
  };
  $('b-alertes').onclick = async (e) => {
    e.target.disabled = true;
    erreurDans($('dlg-alertes'), '');
    try {
      const a = await abonnement();
      await (a ? couper() : activer());
      $('dlg-alertes').close();
      $('proposer').hidden = true;
      toast(a ? 'Alertes coupées sur ce téléphone' : 'Alertes activées');
    } catch (err) { erreurDans($('dlg-alertes'), err.message); }
    e.target.disabled = false;
  };
}
export async function fenetreAlertes(nomAutre, moi) {
  const p = possible(), a = p && await abonnement().catch(() => null), b = $('b-alertes');
  erreurDans($('dlg-alertes'), '');
  b.hidden = !p;
  b.textContent = a ? 'Couper les alertes' : 'Activer les alertes';
  $('etat-alertes').textContent = !p ? (iphone()
    ? 'Sur iPhone, les alertes marchent une fois l’appli installée : dans Safari, bouton Partager, puis « Sur l’écran d’accueil ». Ouvre ensuite l’appli depuis son icône et reviens ici.'
    : 'Ce navigateur ne permet pas les alertes. Essaie avec Chrome.')
    : a ? `Activées. Ce téléphone te prévient quand ${nomAutre} ajoute, change ou rembourse quelque chose.`
      : `Coupées. Une fois activées, ce téléphone te prévient quand ${nomAutre} ajoute, change ou rembourse quelque chose, même appli fermée.`;
  $('z-rappel').hidden = !a;
  $('rappel').checked = !!moi.rappel;
  $('rappel').onchange = async (e) => {
    try { await api('PUT', 'rappel', { actif: e.target.checked }); moi.rappel = +e.target.checked; } catch (err) { e.target.checked = !e.target.checked; erreurDans($('dlg-alertes'), err.message); }
  };
  $('dlg-alertes').showModal();
}
