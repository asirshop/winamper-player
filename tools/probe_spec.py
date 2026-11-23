import asyncio, json, os
from playwright.async_api import async_playwright
URL=os.environ.get("PROBE_URL","http://127.0.0.1:8099/index.html")

JS_STAT = """(mode)=>{
  const c=document.getElementById('eqCanvas'); const g=c.getContext('2d');
  window.__wm.setSpMode(mode);
  const snap=()=>{ const d=g.getImageData(0,0,c.width,c.height).data; let nz=0,sum=0;
    for(let i=3;i<d.length;i+=4){ if(d[i]>8){ nz++; } }
    for(let i=0;i<d.length;i+=4) sum+=d[i];
    return {nz, sum:Math.round(sum/1000)}; };
  return new Promise(res=>{ setTimeout(()=>{ const a=snap();
    setTimeout(()=>{ const b=snap();
      res({mode, w:c.width, h:c.height, a, b, diff:Math.abs(a.sum-b.sum)}); },400); },900); });
}"""

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/chromium",
            args=["--autoplay-policy=no-user-gesture-required","--no-sandbox"])
        pg=await b.new_page(viewport={"width":1280,"height":800})
        await pg.goto(URL, wait_until="load", timeout=45000)
        await pg.wait_for_timeout(1200)
        await pg.click("#btnSearch"); await pg.wait_for_timeout(300)
        await pg.locator("#searchInput").fill("周杰伦 稻香")
        await pg.click("#btnDoSearch")
        await pg.wait_for_selector("#searchRes .s-item", timeout=30000)
        await pg.locator("#searchRes .s-item").first.click()
        await pg.wait_for_timeout(9000)
        st=await pg.evaluate("()=>({playing:!!window.__wm.activeEl&&!window.__wm.activeEl.paused, t:window.__wm.activeEl.currentTime, graph:!!window.__wm.sourceO})")
        print("state:",json.dumps(st,ensure_ascii=False))
        for m in ["neon","silk","ring","fire","star"]:
            r=await pg.evaluate(JS_STAT,m)
            print(json.dumps(r,ensure_ascii=False))
        await b.close()
asyncio.run(main())
