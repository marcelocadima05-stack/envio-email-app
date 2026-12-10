import asyncio, json, sys, requests
from playwright.async_api import async_playwright

BASE = "https://3fa6a94e-74e7-4c42-9784-f0e1a9ebab33.preview.emergentagent.com"
OUT = "/tmp/mob"
IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"
AND_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"
DEVICES = {
    "android412": dict(viewport={"width": 412, "height": 915}, device_scale_factor=2, user_agent=AND_UA),
    "android360": dict(viewport={"width": 360, "height": 740}, device_scale_factor=2, user_agent=AND_UA),
    "ios390": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, user_agent=IOS_UA),
    "ios375": dict(viewport={"width": 375, "height": 667}, device_scale_factor=2, user_agent=IOS_UA),
}
CAMAROTES = ["allegria", "aura", "camisa-10", "lounge-carioca", "folia-tropical", "n1", "portela",
             "lounge-viradouro", "atmosfera", "rio", "explode-coracao", "bateria-nota-10"]
PAGES = ["/", "/meus-pedidos.html", "/checkout.html", "/identificacao.html", "/dados.html", "/pagamento.html",
         "/pagamento-final.html", "/pagamento-cartao.html", "/pix.html"] + [f"/camarote/{c}" for c in CAMAROTES]
if len(sys.argv) > 2:
    PAGES = sys.argv[2].split(",")
DEV = sys.argv[1].split(",") if len(sys.argv) > 1 else list(DEVICES)

CART = {"items": [
    {"venueSlug": "allegria", "ticketId": "fem-07", "day": "Camarote Allegria | 07/02/2027 | Domingo", "sector": "Setor 11 · Lugar livre",
     "ticket": "Feminino | Lote 2", "unit": 4040, "qty": 2},
    {"venueSlug": "allegria", "ticketId": "mas-07", "day": "Camarote Allegria | 07/02/2027 | Domingo", "sector": "Setor 11 · Lugar livre",
     "ticket": "Masculino | Lote 2", "unit": 4540, "qty": 1}], "savedAt": 1}
PERSONAL = {"fullName": "Mariana Souza", "email": "delivered@resend.dev", "cpf": "123.456.789-09", "phone": "(11) 98765-4321",
            "cep": "01310-100", "street": "Avenida Paulista", "number": "1000", "district": "Bela Vista", "city": "São Paulo", "state": "SP"}

def make_order():
    p = {"event_slug": "rio-carnaval-2027", "event_title": "Rio Carnaval 2027", "venue": "Sapucaí", "poster": "/p.jpg",
         "session_label": "07/02", "sector_name": "Setor 11", "qty": 3, "subtotal": 12620.0, "service_fee": 0.0, "total": 12620.0,
         "customer_name": "Mariana Souza", "customer_email": "delivered@resend.dev", "billing": PERSONAL}
    r = requests.post(BASE + "/api/orders", json=p, headers={"X-Guest-Id": "g_mobile_audit"})
    d = r.json()
    return d["id"], d.get("reservation_token", "")

JS_OVERFLOW = """() => {
  const vw = document.documentElement.clientWidth; const bad = [];
  document.querySelectorAll('body *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' && r.right <= vw + 1) return;
      bad.push((el.tagName + '.' + (el.className && el.className.baseVal === undefined ? el.className : '')).slice(0, 60) + ' L' + Math.round(r.left) + ' R' + Math.round(r.right));
    }
  });
  const small = [];
  document.querySelectorAll('input,select,textarea').forEach(el => { const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 16 && el.type !== 'hidden' && el.offsetParent) small.push(el.name || el.id || el.type + ':' + fs); });
  return {vw, sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, h: document.documentElement.scrollHeight, bad: bad.slice(0, 8), nbad: bad.length, smallInputs: small.slice(0, 6)};
}"""

async def main():
    import os
    os.makedirs(OUT, exist_ok=True)
    oid, tok = make_order()
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        for dn in DEV:
            ctx = await br.new_context(is_mobile=True, has_touch=True, **DEVICES[dn])
            await ctx.add_init_script(f"""
              try {{
                if (!sessionStorage.getItem('seeded')) {{
                  localStorage.setItem('dr_cart', {json.dumps(json.dumps(CART))});
                  localStorage.setItem('dr_personal', {json.dumps(json.dumps(PERSONAL))});
                  localStorage.setItem('dr_order_backend_id', '{oid}');
                  localStorage.setItem('dr_order_id', '{oid}'); localStorage.setItem('dr_guest_id', 'g_mobile_audit');
                  localStorage.setItem('dr_reservation_token', '{tok}');
                  localStorage.setItem('dr_reservation_deadline', String(Date.now() + 20*60*1000));
                  sessionStorage.setItem('seeded', '1');
                }}
              }} catch (e) {{}}
            """)
            page = await ctx.new_page()
            for path in PAGES:
                name = path.strip("/").replace("/", "_").replace(".html", "") or "home"
                url = BASE + path + ("?token=" + tok if "cartao" in path or "pix" in path else "")
                try:
                    await page.goto(url, wait_until="load", timeout=30000)
                    await page.wait_for_timeout(2000)
                    await page.evaluate("async()=>{const h=document.documentElement.scrollHeight;for(let y=0;y<h;y+=500){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}window.scrollTo(0,0);}")
                    await page.wait_for_timeout(800)
                    m = await page.evaluate(JS_OVERFLOW)
                    await page.screenshot(path=f"{OUT}/{dn}_{name}.jpg", full_page=True, quality=45, type="jpeg")
                    flag = "OVERFLOW" if (m["sw"] > m["vw"] + 1 or m["nbad"]) else "ok"
                    print(f"[{dn}] {path}: {flag} vw={m['vw']} sw={m['sw']} h={m['h']} nbad={m['nbad']} {m['bad'][:4]} small={m['smallInputs']}")
                except Exception as e:
                    print(f"[{dn}] {path}: ERROR {str(e)[:120]}")
            await ctx.close()
        await br.close()

asyncio.run(main())
