"""Dessine les icônes de l’appli (public/icons/ticket-*.png). Si le dessin change, changer aussi le nom des fichiers : les téléphones gardent longtemps l’ancienne."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
ICONES=Path(__file__).resolve().parents[1]/'public/icons'
P,B,R='#4b2440','#b4c6da','#e2a5a8'
Z='l-27.500 -26l-27.500 26l-27.500 -26l-27.500 26'
G,D=f'M136 128H246V376{Z}z',f'M266 148H376V396{Z}z'
T='M160 176H222V200H160zM160 224H222V248H160zM290 196H352V220H290zM290 244H352V268H290z'
def svg(s): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{P}"/><g transform="translate(256 256) scale({s}) translate(-256 -262)"><path fill="{B}" d="{G}"/><path fill="{R}" d="{D}"/><path fill="{P}" d="{T}"/></g></svg>'
# petite marque de la barre d'état Android : blanc sur transparent, traits évidés
BADGE=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><path fill="#fff" fill-rule="evenodd" transform="translate(48 48) scale(.31) translate(-256 -262)" d="{G}{D}{T}"/></svg>'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for nom,t,x in [('ticket-192',192,svg(1.32)),('ticket-512',512,svg(1.32)),('ticket-maskable-512',512,svg(1.08)),('ticket-alerte',96,BADGE)]:
            g=await b.new_page(viewport={'width':t,'height':t}); await g.set_content(f'<style>html,body{{margin:0;background:transparent}}svg{{width:{t}px;height:{t}px;display:block}}</style>'+x)
            await g.screenshot(path=ICONES/f'{nom}.png',omit_background=nom.endswith('alerte'))
        await b.close()
asyncio.run(main())
