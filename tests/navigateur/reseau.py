"""Hors ligne, réseau faible, réponse perdue, session expirée. Avant : preparer.sh vider. Le résultat attendu : rien de perdu, aucun doublon."""
from pathlib import Path
CAPTURES=Path(__file__).parent/'captures'; CAPTURES.mkdir(exist_ok=True)
import asyncio,json,time
from playwright.async_api import async_playwright
U='http://127.0.0.1:8080'; D=str(CAPTURES/'reseau-')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); errs=[]
        async def tel(nom):
            c=await b.new_context(viewport={'width':390,'height':844},locale='fr-FR',timezone_id='Europe/Paris',device_scale_factor=2); g=await c.new_page(); g.on('pageerror',lambda e:errs.append(nom+' '+str(e))); return c,g
        async def entrer(g,i,m):
            await g.wait_for_selector('#mdp'); await g.fill('#identifiant',i); await g.fill('#mdp',m); await g.click('[type=submit]'); await g.wait_for_selector('#appli:not([hidden])'); await g.wait_for_timeout(900)
        c,g=await tel('papa'); await g.goto(U+'/install.php'); await g.fill('#code','code-de-test-123'); await g.fill('#identifiant','fred'); await g.fill('#mot_de_passe','motdepasse1'); await g.click('button[type=submit]')
        await g.goto(U+'/'); await entrer(g,'fred','motdepasse1'); await g.wait_for_timeout(1200)
        etat=lambda q=None:(q or g).evaluate("fetch('/api/etat').then(r=>r.json())")
        local=lambda:g.evaluate("JSON.parse(localStorage.getItem('tiagoparents-attente-1')||'[]').length")
        vis=lambda s:g.is_visible(s); T=lambda s:g.inner_text(s)
        async def ajouter(nom,m,wait=500):
            await g.click('#b-ajout'); await g.fill('#objet',nom); await g.fill('#montant',m); await g.click('#f-depense [type=submit]'); await g.wait_for_selector('#dlg-depense',state='hidden',timeout=15000); await g.wait_for_timeout(wait)
        solde0=await T('#phrase')
        # 1. avion, rechargement, retour
        await c.set_offline(True); await g.reload(); await g.wait_for_timeout(700)
        print('1. hors ligne :',await T('#hors-ligne'),'| Ajouter',await vis('#b-ajout'),'| Rembourser',await vis('#b-regle'))
        await ajouter('Coiffeur janvier','18'); await ajouter('Cantine','45,50'); print('   toast :',await T('#toast')); print('   solde inchangé :',solde0==await T('#phrase'),'|',(await T('#attente')).replace('\n',' / ')); await g.screenshot(path=D+'1.png')
        await g.click('[data-regulier]'); print('   modifier un frais :',await T('#toast'))
        await g.locator('[data-noter]').first.click(); await g.wait_for_timeout(100); await g.click('#f-depense [type=submit]'); await g.wait_for_timeout(500); print('   frais noté hors ligne :',(await T('#modeles')).replace('\n',' / ')[:90]); await g.locator('#mensuel').scroll_into_view_if_needed(); await g.screenshot(path=D+'1b.png')
        await g.reload(); await g.wait_for_timeout(600); print('   après rechargement :',await local(),'en attente'); await g.locator('[data-retirer]').nth(1).click(); await g.wait_for_timeout(100); print('   retirée :',await local(),'|',await T('#toast')); await g.click('#toast button'); print('   remise :',await local())
        await c.set_offline(False); await g.wait_for_timeout(2500); e=await etat(); print('   retour :',await T('#toast'),'| reste',await local(),'| reçues',[d['objet'] for d in e['depenses'][:3]],'| bandeau',await vis('#hors-ligne'),'|',await T('#phrase')); assert await local()==0 and len([d for d in e['depenses'] if d['objet'] in ('Cantine','Coiffeur janvier')])==2
        # 2. réponse perdue : le serveur a enregistré, le téléphone ne le sait pas
        n=len(e['depenses']); perdu={'n':1}
        async def perdre(r):
            if r.request.method=='POST' and perdu['n']>0: perdu['n']-=1; await r.fetch(); await r.abort()
            else: await r.continue_()
        await g.route('**/api/depenses',perdre); await ajouter('Réponse perdue','10',2500); await g.unroute('**/api/depenses'); await g.wait_for_timeout(500); e=await etat(); print('2. réponse perdue : lignes en plus',len(e['depenses'])-n,'| reste',await local(),'|',await T('#toast')); assert len(e['depenses'])-n==1 and await local()==0
        # 3. réseau très faible
        async def lent(r):
            await asyncio.sleep(40)
            try: await r.abort()
            except Exception: pass
        await g.route('**/api/**',lent); t=time.time(); await g.reload(wait_until='commit'); await g.wait_for_selector('#b-ajout',state='visible'); print('3. réseau faible : bouton visible après %.1f s'%(time.time()-t),'| bandeau',await vis('#hors-ligne')); await g.wait_for_timeout(3000); print('   puis :',await T('#hors-ligne')); await g.screenshot(path=D+'3.png')
        t=time.time(); await ajouter('Réseau faible','12',100); print('   ajout accepté en %.1f s'%(time.time()-t),'|',await T('#toast')); await g.unroute('**/api/**'); t=time.time()
        while await local() and time.time()-t<40: await g.wait_for_timeout(500)
        await g.wait_for_timeout(1500); e=await etat(); print('   parti seul en %.0f s'%(time.time()-t),'|',sum(d['objet']=='Réseau faible' for d in e['depenses']),'ligne | bandeau',await vis('#hors-ligne')); assert sum(d['objet']=='Réseau faible' for d in e['depenses'])==1
        # 4. refusée : l'autre a déjà noté ce frais
        m=[x for x in e['modeles'] if x['objet']=='Forfait Tiago'][0]; await c.set_offline(True); await g.reload(); await g.wait_for_timeout(600); await g.click(f"[data-noter='{m['id']}']"); await g.click('#f-depense [type=submit]'); await g.wait_for_timeout(300)
        import urllib.request,http.cookiejar,uuid
        o=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        def api(me,ch,co=None,cs=''):
            return json.loads(o.open(urllib.request.Request(U+'/api/'+ch,data=None if co is None else json.dumps(co).encode(),method=me,headers={'Content-Type':'application/json','X-CSRF-Token':cs})).read())
        cs=api('POST','login',{'identifiant':'fred','mot_de_passe':'motdepasse1'})['csrf']; api('POST','depenses',{'cle':str(uuid.uuid4()),'objet':'Forfait','montant':1300,'payeur':'maman','partage':'moitie','date':None,'note':'','modele_id':m['id'],'mois':m['prochain']},cs)
        await c.set_offline(False); await g.wait_for_timeout(2500); print('4. refusée :',(await T('#attente')).replace('\n',' / ')); await g.evaluate('scrollTo(0,0)'); await g.screenshot(path=D+'4.png')
        await g.click('#b-menu'); await g.click('#m-compte'); await g.click('#b-quitter'); await g.wait_for_timeout(200); print('   déconnexion retenue :',await T('#toast')); await g.click('[data-retirer]'); await g.wait_for_timeout(200)
        # 5. session expirée avec une ligne en attente
        await c.set_offline(True); await g.reload(); await g.wait_for_timeout(600); await ajouter('Session expirée','7'); await c.clear_cookies(); await c.set_offline(False); await g.wait_for_selector('#mdp'); print('5. session expirée : gardée',await local(),'| bandeau',await vis('#hors-ligne')); await entrer(g,'fred','motdepasse1'); await g.wait_for_timeout(1200); e=await etat(); print('   après connexion : reste',await local(),'|',e['depenses'][0]['objet']); assert await local()==0 and e['depenses'][0]['objet']=='Session expirée'
        # 6. raccourci « Ajouter » sans réseau
        await c.set_offline(True); await g.goto(U+'/#/ajouter'); await g.reload(); await g.wait_for_timeout(700); print('6. raccourci hors ligne :',await vis('#dlg-depense')); await g.click('#dlg-depense .icone')
        # 7. l'autre parent sur le même téléphone ne voit ni n'envoie rien
        await ajouter('Pour plus tard','5'); await g.evaluate("(()=>{const k='tiagoparents-attente-1',l=JSON.parse(localStorage.getItem(k));l.forEach(a=>a.parent='maman');localStorage.setItem(k,JSON.stringify(l))})()"); await c.set_offline(False); await g.reload(); await g.wait_for_timeout(2000); print('7. ligne de l’autre parent : visible',await vis('#attente'),'| gardée',await local())
        print('erreurs :',errs); assert not errs; await b.close()
asyncio.run(main())
