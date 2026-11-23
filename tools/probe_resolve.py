import asyncio, json, os
from playwright.async_api import async_playwright
URL=os.environ.get("PROBE_URL","http://127.0.0.1:8099/index.html")
SONGS=["晴天 周杰伦","起风了 买辣椒也用券","Shape of You Ed Sheeran","孤勇者 陈奕迅"]

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
        pg=await b.new_page()
        await pg.goto(URL, wait_until="load", timeout=45000)
        await pg.wait_for_timeout(1500)
        for s in SONGS:
            n,a=s.split(" ",1)
            r=await pg.evaluate("""async(args)=>{
              const [n,a]=args;
              const tr={name:n,art:a,url:'',kind:'online'};
              const t0=Date.now();
              const ok=await window.__wm.resolveTrackByName(tr);
              return {ok,ms:Date.now()-t0,url:(tr.url||'').slice(-40),ext:(tr.url||'').split('?')[0].split('.').pop(),meta:!!tr.meta,name:tr.name};
            }""",[n,a])
            print(s,"->",json.dumps(r,ensure_ascii=False))
        await b.close()

asyncio.run(main())
