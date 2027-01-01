"""Parcours complet sur un téléphone simulé, avec les deux comptes. Avant : preparer.sh vider. Affiche ce que voit chaque parent ; images dans captures/."""
from pathlib import Path
CAPTURES=Path(__file__).parent/'captures'; CAPTURES.mkdir(exist_ok=True)
import asyncio,sys
from playwright.async_api import async_playwright
U='http://127.0.0.1:8080'; D=str(CAPTURES/'parcours-')
PARTAGE="navigator.share=async(d)=>{window.__partage=d.text};"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); errs=[]
        async def ctx(nom,**k):
            c=await b.new_context(viewport={'width':390,'height':844},locale='fr-FR',timezone_id='Europe/Paris',device_scale_factor=2,**k); g=await c.new_page()
            g.on('pageerror',lambda e:errs.append(nom+' JS '+str(e))); g.on('console',lambda m:errs.append(nom+' '+m.text) if m.type=='error' else None); await g.add_init_script(PARTAGE); return g
        g=await ctx('papa'); w=lambda ms=350:g.wait_for_timeout(ms); T=lambda s,q=None:(q or g).inner_text(s)
        await g.goto(U+'/install.php'); await g.screenshot(path=D+'install.png'); await g.fill('#code','code-de-test-123'); await g.fill('#identifiant','fred'); await g.fill('#mot_de_passe','motdepasse1'); await g.click('button[type=submit]')
        async def entrer(q,i,m):
            await q.goto(U+'/'); await q.wait_for_selector('#mdp'); await q.wait_for_timeout(200); await q.screenshot(path=D+'connexion.png'); await q.fill('#identifiant',i); await q.fill('#mdp',m); await q.click('[type=submit]'); await q.wait_for_selector('#appli:not([hidden])'); await q.wait_for_timeout(600)
        await entrer(g,'fred','motdepasse1')
        print('PAPA  :',await T('#phrase'),'|',await T('#t-papa'),'|',await T('#t-maman')); await g.screenshot(path=D+'accueil.png'); await g.screenshot(path=D+'accueil-long.png',full_page=True)
        await g.click('#b-calcul'); await w(100); print('calcul :',(await T('#calcul')).replace('\n',' ')); await g.screenshot(path=D+'calcul.png',clip={'x':0,'y':0,'width':390,'height':420}); await g.click('#phrase'); print('refermé :',await g.is_hidden('#calcul'))
        await g.click('#b-menu'); await w(150); await g.screenshot(path=D+'menu.png'); a=await g.locator('#b-menu').bounding_box(); z=await g.locator('#dlg-menu .icone').bounding_box(); print('croix au même endroit que le menu :',a,z); await g.click('#dlg-menu .icone'); print('menu fermé :',await g.is_hidden('#dlg-menu'))
        await g.click('#b-recap'); await w(150); await g.screenshot(path=D+'recap.png'); await g.click('#b-partager'); await w(150); print('partagé :',(await g.evaluate('window.__partage'))[:120].replace('\n',' / '))
        # invitation
        await g.click('#b-inviter'); await w(500); await g.click('#b-partager'); await w(100); lien=await g.evaluate('window.__partage'); print('lien partagé :',lien[:60])
        m=await ctx('maman'); await m.goto(lien.replace('https://tiago.9design66.com',U)); await m.wait_for_selector('#mdp'); await m.wait_for_timeout(200); await m.fill('#identifiant','maman66'); await m.fill('#mdp','motdepasse2'); await m.click('[type=submit]'); await m.wait_for_selector('#appli:not([hidden])'); await m.wait_for_timeout(600)
        print('MAMAN :',await T('#phrase',m),'|',await T('#t-papa',m),'|',await T('#t-maman',m))
        # ajouter : picto deviné, puis choisi ; liste déroulante
        await g.reload(); await w(700); await g.click('#b-ajout'); await w(150); print('partage par défaut :',await g.input_value('#partage'),'|',(await g.locator('#partage option').all_inner_texts())); await g.fill('#objet','Licence de foot'); await g.fill('#montant','120'); print('picto :',await g.get_attribute('#b-pic','aria-label'),'|',await T('#resultat')); await g.screenshot(path=D+'ajouter.png')
        await g.click('#b-pic'); await w(100); await g.screenshot(path=D+'pictos.png'); await g.click('[data-cat=loisir]'); print('picto choisi :',await g.get_attribute('#b-pic','aria-label'))
        await g.select_option('#frequence','12'); print('auto proposé :',await g.is_visible('#z-auto')); await g.evaluate("document.getElementById('dlg-depense').scrollTo(0,9999)"); await w(100); await g.screenshot(path=D+'ajouter2.png'); await g.click('#f-depense [type=submit]'); await w(700); print('PAPA  :',await T('#phrase')); print('réguliers :',(await T('#modeles')).replace('\n',' / '))
        # frais automatique
        await g.click('[data-regulier]'); await w(150); await g.check('#m-auto'); print(await T('#l-m-auto')); await g.screenshot(path=D+'regulier.png'); await g.click('#f-modele [type=submit]'); await w(600); print('réguliers :',(await T('#modeles')).replace('\n',' / ')[:260])
        # pas d'accord (Maman)
        await m.reload(); await m.wait_for_timeout(700); await m.locator('.entree',has_text='Licence').click(); await m.wait_for_timeout(150); print('contester possible :',await m.is_visible('#b-pas-accord')); await m.evaluate("document.getElementById('dlg-depense').scrollTo(0,9999)"); await m.screenshot(path=D+'modifier.png'); await m.click('#b-pas-accord'); await m.wait_for_timeout(150); await m.fill('#message','On avait dit que tu la prenais en charge cette année <b>'); await m.screenshot(path=D+'contester.png'); await m.click('#f-accord [type=submit]'); await m.wait_for_timeout(600); await m.evaluate('scrollTo(0,0)'); await m.screenshot(path=D+'maman.png')
        await g.reload(); await w(800); await g.screenshot(path=D+'desaccord.png'); await g.locator('.litige').scroll_into_view_if_needed(); await g.screenshot(path=D+'desaccord2.png'); print('PAPA voit :',(await T('.litige')).replace('\n',' / ')); await g.click('.litige'); await w(150); print('accord réservé à Maman :',await g.is_hidden('#b-accord')); await g.fill('#message','Oui mais le prix a doublé, on partage ?'); await g.screenshot(path=D+'discussion.png'); await g.click('#f-accord [type=submit]'); await w(600)
        await m.reload(); await m.wait_for_timeout(700); await m.click('.litige'); await m.wait_for_timeout(150); await m.screenshot(path=D+'discussion2.png'); await m.click('#b-accord'); await m.wait_for_timeout(600); print('désaccord levé :',await m.locator('.litige').count())
        # remboursement noté par Maman, confirmé par Papa
        await m.click('#b-regle'); await m.wait_for_timeout(150); print(await T('#r-resultat',m)); await m.screenshot(path=D+'rembourser.png'); await m.click('#f-regler [type=submit]'); await m.wait_for_timeout(700); print('MAMAN :',await T('#phrase',m)); await m.evaluate('scrollTo(0,0)'); await m.screenshot(path=D+'zero.png'); await m.click('#d-reglees summary'); await m.wait_for_timeout(100); print((await T('#lots .lot',m)).replace('\n',' / ')[:260])
        await g.reload(); await w(700); print('PAPA  :',(await T('#a-confirmer')).replace('\n',' / ')); await g.evaluate('scrollTo(0,0)'); await g.screenshot(path=D+'recu.png'); await g.click('[data-recu]'); await w(700); print('confirmé :',await T('#toast'),await g.is_hidden('#a-confirmer')); await g.click('#d-reglees summary'); await g.locator('#d-reglees').scroll_into_view_if_needed(); await w(100); print((await T('#lots .lot')).replace('\n',' / ')[:200]); await g.screenshot(path=D+'regle.png')
        await g.click('#b-menu'); await g.click('#m-compte'); await w(150); await g.screenshot(path=D+'compte.png'); await g.click('#dlg-compte .icone'); await g.click('#b-menu'); await g.click('#m-signaler'); await w(150); await g.screenshot(path=D+'signaler.png'); await g.click('#dlg-signaler .icone')
        for l in (320,360,1100):
            await g.set_viewport_size({'width':l,'height':800}); await w(200); await g.evaluate('scrollTo(0,0)'); await g.screenshot(path=D+f'{l}.png'); print(l,'débordement :',await g.evaluate('document.documentElement.scrollWidth-innerWidth'))
        print('erreurs :',errs); await b.close()
asyncio.run(main())
