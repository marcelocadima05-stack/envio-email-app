import asyncio, sys
from playwright.async_api import async_playwright

BASE = "https://3fa6a94e-74e7-4c42-9784-f0e1a9ebab33.preview.emergentagent.com"
IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"
AND_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"
DEV = {"ios375": ({"width": 375, "height": 667}, IOS_UA), "android360": ({"width": 360, "height": 740}, AND_UA)}

async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        for dn in sys.argv[1].split(","):
            vp, ua = DEV[dn]
            ctx = await br.new_context(viewport=vp, user_agent=ua, device_scale_factor=2, is_mobile=True, has_touch=True)
            p = await ctx.new_page()
            await p.goto(BASE + "/camarote/allegria", wait_until="load"); await p.wait_for_timeout(2500)
            await p.click('[data-testid="date-07-02-2027"]'); await p.wait_for_timeout(600)
            await p.screenshot(path=f"/tmp/mob/i_{dn}_1_expanded.jpg", quality=50, type="jpeg")
            await p.click('[data-testid="inc-fem-07"]'); await p.click('[data-testid="inc-fem-07"]'); await p.click('[data-testid="inc-mas-07"]')
            await p.wait_for_timeout(600)
            await p.screenshot(path=f"/tmp/mob/i_{dn}_2_cartbar.jpg", quality=50, type="jpeg")
            await p.click('[data-testid="global-cart-toggle"]'); await p.wait_for_timeout(600)
            await p.screenshot(path=f"/tmp/mob/i_{dn}_3_cartpanel.jpg", quality=50, type="jpeg")
            await p.click('[data-testid="global-cart-close"]'); await p.wait_for_timeout(400)
            await p.goto(BASE + "/", wait_until="load"); await p.wait_for_timeout(2500)
            fr = p.frame_locator("iframe").first
            try:
                await fr.locator("#dr-hamb-btn").click(timeout=4000); await p.wait_for_timeout(700)
                await p.screenshot(path=f"/tmp/mob/i_{dn}_4_menu.jpg", quality=50, type="jpeg")
            except Exception as e:
                print("menu fail", str(e)[:100])
            await ctx.close()
        await br.close()

asyncio.run(main())
