"""Activation des alertes, avec un navigateur qui fait semblant de les accepter. Avant : preparer.sh vider."""
from pathlib import Path
CAPTURES=Path(__file__).parent/'captures'; CAPTURES.mkdir(exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
U='http://127.0.0.1:8080'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':390,'height':844},locale='fr-FR',timezone_id='Europe/Paris',device_scale_factor=2)
        g=await c.new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e)))
        # navigateur simulé qui accepte les alertes (le vrai service de Google n'est pas joignable d'ici)
        await g.add_init_script("""
          let perm='default', abo=null; const N=function(){}; Object.defineProperty(N,'permission',{get:()=>perm}); N.requestPermission=async()=>perm='granted'; window.Notification=N;
          const pm={getSubscription:async()=>abo,subscribe:async(o)=>{window.__cle=o.applicationServerKey.length; return abo={endpoint:'https://fcm.googleapis.com/fcm/send/essai',unsubscribe:async()=>{abo=null;return true}}}};
          window.PushManager=window.PushManager||function(){}; Object.defineProperty(navigator.serviceWorker,'ready',{get:()=>Promise.resolve({pushManager:pm})});""")
        await g.goto(U+'/install.php'); await g.fill('#code','code-de-test-123'); await g.fill('#identifiant','fred'); await g.fill('#mot_de_passe','motdepasse1'); await g.click('button[type=submit]')
        await g.goto(U+'/'); await g.wait_for_selector('#mdp'); await g.fill('#identifiant','fred'); await g.fill('#mdp','motdepasse1'); await g.click('[type=submit]'); await g.wait_for_selector('#appli:not([hidden])'); await g.wait_for_timeout(700)
        await g.route('**/api/alertes', lambda r: r.continue_()); print('proposé :',await g.is_visible('#proposer'),'|',await g.inner_text('#t-proposer')); await g.locator('#proposer').scroll_into_view_if_needed(); await g.screenshot(path=str(CAPTURES/'alertes-proposer.png'))
        await g.click('#b-alertes-oui'); await g.wait_for_timeout(500); print(await g.inner_text('#toast'),'| clé',await g.evaluate('window.__cle'),'octets | proposition masquée :',await g.is_hidden('#proposer'))
        await g.click('#b-menu'); await g.click('#m-alertes'); await g.wait_for_timeout(300); print(await g.inner_text('#etat-alertes'),'|',await g.inner_text('#b-alertes')); await g.screenshot(path=str(CAPTURES/'alertes-reglage.png'))
        await g.click('#b-alertes'); await g.wait_for_timeout(500); print(await g.inner_text('#toast')); print('erreurs :',err); await b.close()
asyncio.run(main())
