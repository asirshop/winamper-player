import asyncio, json, sys
from playwright.async_api import async_playwright

URL=__import__("os").environ.get("PROBE_URL","https://asirshop.github.io/winamper-player/")
KW=sys.argv[1] if len(sys.argv)>1 else "周杰伦 晴天"

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/chromium",
            args=["--autoplay-policy=no-user-gesture-required","--no-sandbox"])
        pg=await b.new_page()
        logs=[]
        pg.on("console", lambda m: logs.append(("console",m.type,m.text[:300])))
        pg.on("pageerror", lambda e: logs.append(("pageerror","",str(e)[:300])))
        pg.on("requestfailed", lambda r: logs.append(("reqfail", r.failure or "", r.url[:220])))
        pg.on("response", lambda r: logs.append(("resp", str(r.status), r.url[:220])) if r.status>=400 or '/api.php' in r.url else None)
        await pg.goto(URL, wait_until="load", timeout=45000)
        await pg.wait_for_timeout(2500)
        # 打开搜索浮层
        await pg.click("#btnSearch")
        await pg.wait_for_timeout(500)
        inp=pg.locator("#searchInput").first
        await inp.fill(KW)
        await pg.click("#btnDoSearch")
        await pg.wait_for_selector("#searchRes .s-item", timeout=30000)
        print("results:", await pg.locator("#searchRes .s-item").count())
        first=pg.locator("#searchRes .s-item").first
        await first.click()
        await pg.wait_for_timeout(9000)
        st=await pg.evaluate("""()=>{
          const o=document.getElementById('audioO'), a=document.getElementById('audio'), b=document.getElementById('audioB');
          const f=(e)=>e?{src:(e.currentSrc||e.src||'').slice(0,160),rs:e.readyState,ns:e.networkState,t:e.currentTime,d:e.duration,paused:e.paused,err:e.error&&e.error.code,muted:e.muted,vol:e.volume}:null;
          return {O:f(o),A:f(a),B:f(b),dStatus:(document.getElementById('dStatus')||{}).textContent,
                  playing:(window.state&&window.state.playing), hasActx:!!(window.actx)};
        }""")
        print(json.dumps(st,ensure_ascii=False,indent=1))
        media=[l for l in logs if l[0]!='resp' or int(l[1] or 0)>=400]
        print("---- logs ----")
        for l in media[-40:]: print(l)
        await b.close()

asyncio.run(main())
