import asyncio, json
from playwright.async_api import async_playwright

BASE = "https://3fa6a94e-74e7-4c42-9784-f0e1a9ebab33.preview.emergentagent.com"
IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"
AND_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"
DEV = {"ios390": ({"width": 390, "height": 844}, IOS_UA), "android412": ({"width": 412, "height": 915}, AND_UA)}
ROUTES = ["/", "/checkout", "/pagamento", "/identificacao", "/dados", "/pagamento-final", "/pagamento-cartao", "/pix", "/meus-pedidos"]
CART = {"items": [{"venueSlug": "allegria", "ticketId": "fem-07", "day": "Camarote Allegria | 07/02/2027 | Domingo", "sector": "Setor 11", "ticket": "Feminino | Lote 2", "unit": 4040, "qty": 2}], "savedAt": 1}

async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        for dn, (vp, ua) in DEV.items():
            ctx = await br.new_context(viewport=vp, user_agent=ua, device_scale_factor=2, is_mobile=True, has_touch=True)
            await ctx.add_init_script(f"localStorage.setItem('dr_cart', {json.dumps(json.dumps(CART))});")
            p = await ctx.new_page()
            errs = []
            p.on("pageerror", lambda e: errs.append(str(e)[:100]))
            for r in ROUTES:
                await p.goto(BASE + r, wait_until="load"); await p.wait_for_timeout(3000)
                info = await p.evaluate("""()=>{const f=document.querySelector('iframe');if(!f)return {noiframe:true,sh:document.documentElement.scrollHeight};
                  const d=f.contentDocument;const loader=!!document.querySelector('[data-testid=page-loader]');
                  return {fh:f.clientHeight,ch:d.documentElement.scrollHeight,cw:d.documentElement.scrollWidth,fw:f.clientWidth,loader}}""")
                print(dn, r, info)
                await p.screenshot(path=f"/tmp/mob/r_{dn}_{r.strip('/') or 'home'}.jpg", quality=45, type="jpeg")
            print(dn, "pageerrors:", errs[:3])
            await ctx.close()
        await br.close()
asyncio.run(main())
