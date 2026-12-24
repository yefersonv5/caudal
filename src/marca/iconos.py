"""Genera los íconos de la app desde logo.svg: python3 src/marca/iconos.py (desde la raíz del repo).

Todos van a sangre (sin esquinas): el sistema las redondea. El dibujo ya cabe en la zona segura de Android.
Usa Playwright (Chromium) solo para rasterizar el SVG.
"""
import os, re, asyncio
from playwright.async_api import async_playwright

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
svg = re.sub(r'<!--.*?-->', '', open(os.path.join(here, 'logo.svg'), encoding='utf-8').read(), flags=re.S).strip()
sangre = svg.replace(' rx="22"', '')  # fondo cuadrado completo: el sistema redondea

SALIDAS = [('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180), ('icon-maskable.png', 512)]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']) if os.path.exists('/usr/bin/google-chrome') else await p.chromium.launch()
        for nombre, lado in SALIDAS:
            pg = await b.new_page(viewport={'width': lado, 'height': lado})
            await pg.set_content('<style>html,body{margin:0}svg{display:block;width:%dpx;height:%dpx}</style>%s' % (lado, lado, sangre))
            await pg.screenshot(path=os.path.join(root, nombre), omit_background=False)
            await pg.close()
            print('listo', nombre, lado)
        await b.close()

asyncio.run(main())
