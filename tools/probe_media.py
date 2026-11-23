import asyncio, json
from playwright.async_api import async_playwright

URL="https://asirshop.github.io/winamper-player/"
# 由一个真实播放请求拿到的直链（FLAC，CDN 谎报 audio/mpeg）
import subprocess
AUD=json.loads(subprocess.check_output(["curl","-s","https://music-api.gdstudio.xyz/api.php?types=url&source=netease&id=2668397359&bitrate=320"]))["url"]
MP3=json.loads(subprocess.check_output(["curl","-s","https://music-api.gdstudio.xyz/api.php?types=url&source=netease&id=2668397359&bitrate=128"]))["url"]
print("flac:",AUD[:80]); print("128 :",MP3[:80])

JS = """
async (args)=>{
  const [u, mode] = args;
  return await new Promise(async (res)=>{
    const a=new Audio();
    const out={mode};
    a.addEventListener('loadedmetadata',()=>{out.meta={d:a.duration};});
    a.addEventListener('error',()=>{out.err=a.error&&a.error.code; finish();});
    a.addEventListener('timeupdate',()=>{out.t=a.currentTime;});
    let finished=false;
    function finish(){ if(finished) return; finished=true;
      out.rs=a.readyState; out.ns=a.networkState; out.dur=a.duration; out.cur=a.currentTime;
      try{a.pause();}catch(e){}
      res(out);
    }
    try{
      if(mode==='cors') a.crossOrigin='anonymous';
      a.preload='auto'; a.src=u;
      try{ await a.play(); }catch(e){ out.playErr=String(e).slice(0,120); }
    }catch(e){ out.throw=String(e).slice(0,120); }
    setTimeout(finish, 6000);
  });
}
"""

FETCH_JS = """
async (u)=>{
  try{
    const r=await fetch(u,{mode:'cors'});
    const b=await r.blob();
    return {ok:true,status:r.status,size:b.size,type:b.type};
  }catch(e){ return {ok:false,err:String(e).slice(0,160)}; }
}
"""

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/chromium",
            args=["--autoplay-policy=no-user-gesture-required","--no-sandbox"])
        pg=await b.new_page()
        pg.on("console", lambda m: print("  [console]",m.type,m.text[:200]))
        await pg.goto(URL, wait_until="load", timeout=45000)
        for name,u in [("flac",AUD),("mp3-128",MP3)]:
            for mode in ["plain","cors"]:
                r=await pg.evaluate(JS,[u,mode])
                print(name,mode,json.dumps(r,ensure_ascii=False))
        print("fetch flac:", json.dumps(await pg.evaluate(FETCH_JS,AUD),ensure_ascii=False))
        print("fetch 128 :", json.dumps(await pg.evaluate(FETCH_JS,MP3),ensure_ascii=False))
        await b.close()

asyncio.run(main())
