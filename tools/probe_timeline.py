import asyncio, json, os
from playwright.async_api import async_playwright
URL=os.environ.get("PROBE_URL","http://127.0.0.1:8099/index.html")

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/chromium",
            args=["--autoplay-policy=no-user-gesture-required","--no-sandbox"])
        pg=await b.new_page()
        errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL, wait_until="load", timeout=45000)
        await pg.wait_for_timeout(1200)
        await pg.click("#btnSearch"); await pg.wait_for_timeout(300)
        await pg.locator("#searchInput").fill("周杰伦 稻香")
        await pg.click("#btnDoSearch")
        await pg.wait_for_selector("#searchRes .s-item", timeout=30000)
        await pg.locator("#searchRes .s-item").first.click()

        snaps=[]
        for i in range(7):
            await pg.wait_for_timeout(2000)
            s=await pg.evaluate("""()=>{const e=window.__wm.activeEl;const o=document.getElementById('audioO');
              return {t:+(e.currentTime||0).toFixed(1),rs:e.readyState,paused:e.paused,
                      src:(e.currentSrc||e.src||'').slice(-46),
                      graph:!!window.__wm.sourceO, actx:(window.__wm.actx||{}).state||null,
                      st:(document.getElementById('dStatus')||{}).textContent};}""")
            snaps.append(s)
            print(i*2+2,"s",json.dumps(s,ensure_ascii=False))
        print("pageerror:",errs[:3])
        await b.close()

asyncio.run(main())
