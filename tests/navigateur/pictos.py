"""Planche de tous les pictos, pour les juger à l’œil : captures/pictos.png"""
from pathlib import Path
CAPTURES=Path(__file__).parent/'captures'; CAPTURES.mkdir(exist_ok=True)
import asyncio,subprocess
from playwright.async_api import async_playwright
JS=str(Path(__file__).resolve().parents[2]/'public/js/pictos.js')
h=subprocess.run(['node','--input-type=module','-e','''
import {readFileSync} from "node:fs"; const m=await import("data:text/javascript,"+encodeURIComponent(readFileSync(process.argv[1],"utf8")));
const n=[...readFileSync(process.argv[1],"utf8").matchAll(/^  (\\w+): '[M<]/gm)].map(x=>x[1]);
console.log(n.map(x=>`<div>${m.pic(x)}<p>${x}</p></div>`).join(""));''',JS],capture_output=True,text=True); print(h.stderr[:500])
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await b.new_page(viewport={'width':900,'height':640},device_scale_factor=1.5)
        await g.set_content('<style>body{margin:20px;display:grid;grid-template-columns:repeat(8,1fr);gap:16px;font:13px sans-serif;background:#b4c6da}div{text-align:center}svg{width:72px;height:72px}p{margin:4px}</style>'+h.stdout); await g.screenshot(path=CAPTURES/'pictos.png'); await b.close()
asyncio.run(main())
