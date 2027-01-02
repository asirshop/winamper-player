# -*- coding: utf-8 -*-
"""v1.9.43 回归：歌词匹配对非网易 ID（QQ mid / 酷狗 hash）按「歌名 歌手」走清羽兜底"""
import asyncio, threading, functools, json
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "www"
LRC = "[00:00.00]测试歌词\n[00:02.00]第二句"
SEARCH = [{"title": "青花瓷", "author": "周杰伦",
           "url": "https://met.liiiu.cn/meting/api?server=netease&type=url&id=999001",
           "lrc": "https://met.liiiu.cn/meting/api?server=netease&type=lrc&id=999001"}]

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def start_server():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(WWW)))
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
        seen = []

        async def handle(route):
            u = route.request.url
            if "met.liiiu.cn" in u:
                seen.append(u)
                if "type=search" in u:
                    return await route.fulfill(status=200, content_type="application/json",
                                               body=json.dumps(SEARCH, ensure_ascii=False),
                                               headers={"Access-Control-Allow-Origin": "*"})
                if "type=lrc" in u:
                    body = LRC if "id=999001" in u else ""
                    return await route.fulfill(status=200, content_type="text/plain",
                                               body=body, headers={"Access-Control-Allow-Origin": "*"})
                return await route.fulfill(status=200, content_type="application/json", body="{}",
                                           headers={"Access-Control-Allow-Origin": "*"})
            if u.startswith(base):
                return await route.continue_()
            return await route.abort()

        await page.route("**/*", handle)
        await page.goto(base + "/index.html", wait_until="domcontentloaded")
        await page.wait_for_timeout(500)

        # QQ mid（非网易数字 ID）当前歌曲，打开歌词匹配弹窗
        await page.evaluate("""() => {
          const w = window.__wm, pl = w.plistsRaw[w.state.pl];
          pl.tracks.length = 0;
          pl.tracks.push({name:'青花瓷', art:'周杰伦', kind:'online', url:'',
                          meta:{id:'0039MnYb0qxYhV', lyricId:'0039MnYb0qxYhV'}, from:'QQ'});
          w.state.track = 0;
          document.getElementById('btnLrcOnline').click();
        }""")
        await page.wait_for_timeout(1500)
        cand = await page.evaluate("() => (document.getElementById('lyricPickList')._cand||[]).slice(0,2)")
        print("候选:", cand)
        assert cand and cand[0]["id"] == "0039MnYb0qxYhV", cand

        # 点第一个候选（当前歌曲，QQ mid）→ 应按歌名兜底拿到歌词
        await page.evaluate("() => document.querySelector('#lyricPickList .lyric-pick-row').click()")
        await page.wait_for_timeout(2000)
        out = await page.evaluate("""() => {
          const t = window.__wm.plistsRaw[window.__wm.state.pl].tracks[0];
          return {lrc: t.lrc||'', toast: document.getElementById('toastBox').textContent};
        }""")
        print("结果:", out["toast"], repr(out["lrc"][:30]))
        assert "测试歌词" in out["lrc"], out
        assert "该候选无歌词" not in out["toast"], out

        await b.close()
    srv.shutdown()
    errs = [e for e in errors if "favicon" not in e.lower()]
    assert not errs, errs
    print("✔ v1.9.43 非网易 ID 歌词兜底 回归通过")

asyncio.run(main())
