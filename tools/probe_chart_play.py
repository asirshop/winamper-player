import asyncio, json, os
from playwright.async_api import async_playwright
URL=os.environ.get("PROBE_URL","https://asirshop.github.io/winamper-player/")

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/chromium",
            args=["--autoplay-policy=no-user-gesture-required","--no-sandbox"])
        pg=await b.new_page()
        errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
        await pg.goto(URL, wait_until="load", timeout=45000)
        await pg.wait_for_timeout(1500)
        await pg.click("#btnChart")
        await pg.wait_for_selector("#chartList .chart-row", timeout=30000)
        n=await pg.locator("#chartList .chart-row").count()
        first=await pg.evaluate("""()=>{const r=document.querySelector('#chartList .chart-row');
          return {name:(r.querySelector('.cr-name')||{}).textContent, art:(r.querySelector('.cr-art')||{}).textContent};}""")
        print("榜单曲目数:",n,"首行:",json.dumps(first,ensure_ascii=False))
        await pg.locator("#chartList .chart-row .cr-add").first.click()
        await pg.wait_for_timeout(800)
        await pg.click("#btnCloseChart")
        await pg.wait_for_timeout(500)
        # 播最后一首（刚加入的）
        r=await pg.evaluate("""async()=>{const p=window.__wm.plistsRaw; const t=(p&&p[0]&&p[0].tracks)||[];
          if(!t.length) return {err:'no track'};
          const n=t.length-1; window.__wm.loadTrack(n);
          const t0=Date.now();
          while(Date.now()-t0<25000){
            await new Promise(r=>setTimeout(r,500));
            const e=window.__wm.activeEl;
            if(e && e.currentTime>1.5) return {ok:true,ms:Date.now()-t0,cur:e.currentTime,rs:e.readyState,name:t[n].name};
          }
          const e=window.__wm.activeEl; return {ok:false,cur:e&&e.currentTime,rs:e&&e.readyState,err:e&&e.error&&e.error.code,name:t[n].name};
        }""")
        print(json.dumps(r,ensure_ascii=False))
        print("pageerror:",errs[:2])
        await b.close()
asyncio.run(main())
