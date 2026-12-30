# -*- coding: utf-8 -*-
"""v1.9.36 回归：完整版不能被误杀成试听。
场景：一首完整歌（实际 70s+）被标了 flac / 声明时长 240s，后台缓存下完时
体积很小（低码率/测试用），旧逻辑会在播了几句后把它判成试听并换源，换到 30 秒预览。
修复后：实际时长 >36s 一律视为完整版；体积判据只在拿不到实际时长时兜底。
同时验证真正的 30 秒试听仍会被拒收。"""
import asyncio, json, struct, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "www"

def make_wav(seconds=70, rate=8000):
    n = seconds * rate
    data = b"\x80" * n
    hdr = b"RIFF" + struct.pack("<I", 36 + n) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate, 1, 8) + b"data" + struct.pack("<I", n)
    return hdr + data

WAV = make_wav()
MP3 = Path("/tmp/trial30.mp3").read_bytes()

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def start_server():
    h = functools.partial(Quiet, directory=str(WWW))
    srv = ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]

async def main():
    srv, port = start_server()
    base = f"http://127.0.0.1:{port}"
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required"])
        page = await b.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))

        async def handle(route):
            u = route.request.url
            if u.endswith("/full.wav"):
                return await route.fulfill(status=200, content_type="audio/wav", body=WAV,
                                           headers={"Content-Length": str(len(WAV)), "Accept-Ranges": "bytes"})
            if u.endswith("/trial30.mp3"):
                return await route.fulfill(status=200, content_type="audio/mpeg", body=MP3,
                                           headers={"Content-Length": str(len(MP3)), "Accept-Ranges": "bytes"})
            if u.startswith(base):
                return await route.continue_()
            return await route.abort()

        await page.route("**/*", handle)
        await page.goto(base + "/index.html", wait_until="domcontentloaded")
        await page.wait_for_timeout(400)

        # 1) 纯函数：完整版即使标 flac、体积偏小，只要实际时长 >36s 就不是试听
        cases = await page.evaluate("""() => {
          const d = window.__wm.trialClipDecision;
          return {
            fullMarkedFlac: d({declaredDur:240, actualDur:240, bytes:3800000, ext:'flac', online:true}).trial,
            fullUnknownAct: d({declaredDur:240, actualDur:0, bytes:3800000, ext:'flac', online:true}).trial,
            clip30Actual:  d({declaredDur:240, actualDur:30, bytes:480000, ext:'flac', online:true}).trial,
            clip30BySize:  d({declaredDur:240, actualDur:0, bytes:480000, ext:'mp3', online:true}).trial,
            clip30Hq:      d({declaredDur:300, actualDur:0, bytes:1200000, ext:'mp3', online:true}).trial,
            vip6:          d({declaredDur:0, actualDur:6, bytes:96000, ext:'mp3', online:true}).trial
          };
        }""")
        print("判据:", cases)
        assert cases["fullMarkedFlac"] is False, "完整版（实际240s）被误判为试听"
        # actual=0 时体积兜底仍应保守：3.8MB > 240s 的最低体积门槛(约 2.16MB)
        assert cases["fullUnknownAct"] is False, "体积兜底门槛过严，完整版仍会被误杀"
        assert cases["clip30Actual"] is True and cases["clip30BySize"] is True
        assert cases["clip30Hq"] is True and cases["vip6"] is True

        # 2) 端到端：完整版播放中后台缓存下完，不能触发换源
        r = await page.evaluate("""async (base) => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.length = 0;
          const tr = {name:'完整版测试', art:'测试', kind:'online', url:base+'/full.wav',
                      meta:{id:'FULL1', duration:240, ext:'flac'}, from:'测试'};
          pl.tracks.push(tr); w.state.track = 0; w.state.repeat = 1;
          w.__startOnlineForTest(tr.url, tr);
          try{ const p=w.activeEl.play(); if(p&&p.catch) p.catch(function(){}); }catch(e){}
          await new Promise(r=>setTimeout(r, 3500));
          return {dur: w.state.dur, trialUrls: tr.__trialUrls||[], checked: tr.__trialCheckedUrl||'',
                  count: tr.__relinkCount||0, url: tr.url, playing: w.state.playing,
                  cacheBlob: !!(tr.__blob), cur: w.state.cur};
        }""", base)
        print("完整版缓存后:", r)
        assert r["dur"] > 36, f"实际时长未加载：{r}"
        assert r["trialUrls"] == [] and r["checked"] == "" and r["count"] == 0, f"完整版被误杀：{r}"
        assert r["url"].endswith("/full.wav"), "完整版链接被换掉"
        assert r["cacheBlob"] is True, "完整版缓存未写入（被误判拒收）"

        # 3) 真正的 30 秒试听仍要拒收并换源
        r2 = await page.evaluate("""async (base) => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.length = 0;
          const tr = {name:'试听测试', art:'测试', kind:'online', url:base+'/trial30.mp3',
                      meta:{id:'TRIAL_ID', duration:180, ext:'mp3'}, from:'测试'};
          pl.tracks.push(tr); w.state.track = 0;
          w.__startOnlineForTest(tr.url, tr);
          try{ const p=w.activeEl.play(); if(p&&p.catch) p.catch(function(){}); }catch(e){}
          await new Promise(r=>setTimeout(r, 4000));
          return {dur: w.state.dur, trialUrls: tr.__trialUrls||[], count: tr.__relinkCount||0};
        }""", base)
        print("30秒试听:", r2)
        assert 3 <= r2["dur"] <= 36, f"试听时长异常：{r2}"
        assert (base + "/trial30.mp3") in r2["trialUrls"], "30 秒试听未被拒收"
        assert r2["count"] >= 1, "30 秒试听未触发换源"

        await b.close()
    srv.shutdown()
    errs = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", errs)
    assert not errs, errs
    print("✔ v1.9.36 完整版不被误判为试听 / 30秒试听仍拒收 回归通过")

asyncio.run(main())
