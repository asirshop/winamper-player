# -*- coding: utf-8 -*-
"""v1.9.37 回归：蜻蜓电台清单 + 多线路自动切换 + 搜索"""
import asyncio, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "www"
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
            if u.startswith(base + "/dead.mp3"):
                return await route.abort()
            if u.startswith(base + "/live.mp3"):
                return await route.fulfill(status=200, content_type="audio/mpeg", body=MP3,
                                           headers={"Accept-Ranges": "bytes", "Content-Length": str(len(MP3))})
            if u.startswith(base):
                return await route.continue_()
            return await route.abort()

        await page.route("**/*", handle)
        await page.goto(base + "/index.html", wait_until="domcontentloaded")
        await page.wait_for_timeout(500)

        # 1) 内置电台数量与多线路字段
        info = await page.evaluate("""() => {
          const w = window.__wm;
          const r = w.radioList || [];
          const withAlt = r.filter(x => x.alt && x.alt.length >= 2);
          return {n: r.length, withAlt: withAlt.length, sample: r[0]};
        }""")
        print("电台清单:", info)
        assert info["n"] >= 100, f"内置电台过少: {info}"
        assert info["withAlt"] >= 100, "多数电台缺少备用线路"

        # 2) 播放电台：第一条线路 dead → 自动切到第二条 live
        r = await page.evaluate("""async (base) => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.length = 0;
          const tr = {name:'测试电台', art:'网络电台', kind:'radio', url: base+'/dead.mp3',
                      alt:[base+'/live.mp3', base+'/dead2.mp3'], meta:{}, from:'测试'};
          pl.tracks.push(tr); w.state.track = 0;
          w.loadTrack(0, true);
          await new Promise(r=>setTimeout(r, 3500));
          return {idx: tr.__radioIdx, cur: tr.__radioCur, opSrc: w.opSrc, playing: w.state.playing,
                  ready: w.activeEl.readyState, dur: w.state.dur};
        }""", base)
        print("线路切换:", r)
        assert r["idx"] == 1 and r["cur"].endswith("/live.mp3"), f"未切到备用线路: {r}"
        assert r["playing"] is True, "切换后未恢复播放"

        # 3) 电台搜索过滤
        n = await page.evaluate("""() => {
          const sr = document.getElementById('radioSearch');
          sr.value = '音乐'; sr.dispatchEvent(new Event('input'));
          const rows = document.querySelectorAll('#radioList .chart-row').length;
          const tabs = document.getElementById('radioTabs').textContent;
          return {rows, tabs};
        }""")
        print("搜索音乐:", n)
        assert n["rows"] > 5, "电台搜索无结果"

        # 4) radioCandidates 去重与兼容 meta.alt
        cand = await page.evaluate("""() => {
          const w = window.__wm;
          return w.radioCandidates({url:'a', alt:['b','a','c'], meta:{alt:['c','d']}});
        }""")
        print("候选线路:", cand)
        assert cand == ["a", "b", "c", "d"], cand

        await b.close()
    srv.shutdown()
    errs = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", errs)
    assert not errs, errs
    print("✔ v1.9.37 电台清单/备用线路自动切换/搜索 回归通过")

asyncio.run(main())
