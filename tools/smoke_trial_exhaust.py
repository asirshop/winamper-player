# -*- coding: utf-8 -*-
"""v1.9.35 回归：VIP 曲所有源都只有 30 秒试听时，必须
① 按「平台+ID」去重（同一首 VIP 曲 URL 每次签名都不同，不能反复命中同一条试听链）；
② 桌面源（QQ mid / 酷狗 hash）搜索命中后能真正取到直链，而不是拿空 url 直接判失败；
③ 全部源试完标记 __trialExhausted，播完不因单曲循环原地重播 30 秒，自动续播也不重置计数。

全程本地 HTTP + 拦截接口，不依赖外网。"""
import asyncio
import threading
import functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "www"
MP3 = Path("/tmp/trial30.mp3").read_bytes()


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def start_server():
    h = functools.partial(Quiet, directory=str(WWW))
    srv = ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


async def main():
    srv, port = start_server()
    base = f"http://127.0.0.1:{port}"
    errors = []
    reqs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required"])
        page = await b.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.add_init_script(
            "window.__desktopNet=true;window.__desktopKugou=true;window.__desktopQQ=true;"
        )

        async def handle(route):
            url = route.request.url
            reqs.append(url)
            if url.startswith(base):
                path = url.split("?")[0]
                if path.endswith("/qq/search"):
                    kw = ""
                    if "keyword=" in url:
                        from urllib.parse import unquote
                        kw = unquote(url.split("keyword=")[1].split("&")[0])
                    if "兰亭序" in kw:
                        lst = [{"name": "兰亭序", "art": "周杰伦", "mid": "MID2", "duration": 250,
                                "size": 30000000, "ext": "flac", "paid": True}]
                    elif "牡丹亭" in kw:
                        lst = [{"name": "牡丹亭", "art": "浅影阿", "mid": "MID1", "duration": 180,
                                "size": 480813, "ext": "mp3", "paid": True}]
                    else:
                        lst = []
                    return await route.fulfill(status=200, content_type="application/json",
                                               body=__import__("json").dumps({"list": lst}))
                if path.endswith("/qq/url"):
                    mid = url.split("mid=")[1].split("&")[0]
                    if mid == "MID2":
                        return await route.fulfill(status=200, content_type="application/json",
                                                   body=__import__("json").dumps(
                                                       {"url": base + "/full.mp3", "size": 30000000, "ext": "flac"}))
                    return await route.fulfill(status=200, content_type="application/json",
                                               body='{"url":""}')
                if path.endswith("/kugou/search"):
                    lst = []
                    if "牡丹亭" in url:
                        lst = [{"name": "牡丹亭", "art": "浅影阿", "hash": "HASH1", "duration": 180,
                                "size": 480813, "ext": "mp3", "paid": True}]
                    return await route.fulfill(status=200, content_type="application/json",
                                               body=__import__("json").dumps({"list": lst}))
                if path.endswith("/kugou/url"):
                    return await route.fulfill(status=200, content_type="application/json",
                                               body='{"url":""}')
                # 静态页面
                return await route.continue_()
            if "met.liiiu.cn" in url:
                if "type=search" in url:
                    from urllib.parse import unquote
                    kw = unquote(url.split("id=")[1].split("&")[0]) if "id=" in url else ""
                    lst = []
                    if "牡丹亭" in kw:
                        lst = [{"title": "牡丹亭", "author": "浅影阿",
                                "url": "https://met.liiiu.cn/meting/api?server=netease&type=url&id=3420272282",
                                "lrc": ""}]
                    return await route.fulfill(status=200, content_type="application/json",
                                               body=__import__("json").dumps(lst, ensure_ascii=False))
                if "type=url" in url:
                    return await route.fulfill(status=200, content_type="audio/mpeg",
                                               headers={"Access-Control-Allow-Origin": "*"},
                                               body=MP3)
                return await route.fulfill(status=200, content_type="text/plain", body="")
            return await route.abort()

        await page.route("**/*", handle)
        await page.goto(base + "/index.html", wait_until="domcontentloaded")
        await page.wait_for_timeout(500)

        # ---- B 场景：桌面 QQ 源命中后必须真正取到直链（修复空 url 判失败） ----
        b_res = await page.evaluate("""async () => {
          const w = window.__wm;
          const tr = {name:'兰亭序', art:'周杰伦', kind:'online', url:'', meta:{id:'111'}};
          const ok = await w.resolveTrackByName(tr, {rotated:true, triedKeys:[]});
          const dedup = await w.resolveTrackByName(
            {name:'兰亭序', art:'周杰伦', kind:'online', url:'', meta:{id:'111'}},
            {rotated:true, triedKeys:['qq|MID2']});
          return {ok, url: tr.url, meta: tr.meta, dedup, key: w.chainKey(tr.meta, tr.url)};
        }""")
        print("B 桌面源换源:", b_res)
        assert b_res["ok"] is True and b_res["url"].endswith("/full.mp3"), "桌面源命中后未取到直链"
        assert b_res["dedup"] is False, "已试过的平台+ID 未被去重过滤"
        assert b_res["key"] == "qq|MID2", b_res["key"]

        # ---- A 场景：牡丹亭全源只有 30 秒试听 ----
        await page.evaluate("""() => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.length = 0;
          pl.tracks.push({name:'牡丹亭', art:'浅影阿', kind:'online', url:'', meta:{id:'3420272282'}, from:'清羽'});
          w.state.repeat = 1;
          w.loadTrack(0, true);
        }""")
        await page.wait_for_timeout(600)
        await page.evaluate("() => document.getElementById('btnPlay').click()")

        exhausted = False
        for _ in range(60):
            await page.wait_for_timeout(500)
            st = await page.evaluate("""() => {
              const w = window.__wm; const tr = w.plistsRaw[w.state.pl].tracks[0];
              return {ex: !!tr.__trialExhausted, n: tr.__relinkCount||0};
            }""")
            if st["ex"]:
                exhausted = True
                break
        after = await page.evaluate("""() => {
          const w = window.__wm; const tr = w.plistsRaw[w.state.pl].tracks[0];
          return {ex: !!tr.__trialExhausted, n: tr.__relinkCount||0,
                  keys: tr.__triedKeys||[], urls: tr.__trialUrls||[], url: tr.url,
                  track: w.state.track, playing: w.state.playing};
        }""")
        print("A 试听耗尽:", after)
        assert exhausted, "未在限定轮数内判定为试听耗尽"
        assert after["n"] <= 5, "换源次数超上限"
        assert "ne|3420272282" in after["keys"], "网易 ID 未被记录为已试"
        assert any("/qq/search" in u and "%E7%89%A1%E4%B8%B9%E4%BA%AD" in u for u in reqs) or \
               any("/qq/search" in u for u in reqs), "未轮到 QQ 源"
        assert any("/kugou/search" in u for u in reqs), "未轮到酷狗源"
        assert after["url"].startswith("https://met.liiiu.cn") or after["url"] == ""

        # 自动续播同一首（非用户点歌）不得重置试听计数
        keep = await page.evaluate("""async () => {
          const w = window.__wm; const pl = w.plistsRaw[w.state.pl]; const tr = pl.tracks[0];
          const before = tr.__relinkCount||0;
          await w.loadTrack(0);                 // 模拟自动续播，无 userPick
          await new Promise(r=>setTimeout(r,600));
          return {before, after: tr.__relinkCount||0, ex: !!tr.__trialExhausted};
        }""")
        print("自动续播状态保持:", keep)
        assert keep["after"] == keep["before"] and keep["ex"] is True, "自动续播重置了试听换源状态"

        # 单曲循环下播完：不得重播 30 秒，必须停下并提示
        await page.evaluate("""() => {
          const w = window.__wm;
          w.state.repeat = 1; w.state.playing = true;
          w.activeEl.dispatchEvent(new Event('ended'));
        }""")
        await page.wait_for_timeout(400)
        endst = await page.evaluate("""() => {
          const w = window.__wm; const tr = w.plistsRaw[w.state.pl].tracks[0];
          return {playing: w.state.playing, n: tr.__relinkCount||0, ex: !!tr.__trialExhausted};
        }""")
        print("播完处理:", endst)
        assert endst["playing"] is False, "试听耗尽后单曲循环仍在重播 30 秒"
        assert endst["n"] <= 5, "ended 后仍在继续换源死循环"

        await b.close()
    srv.shutdown()
    errs = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", errs)
    assert not errs, errs
    print("✔ 试听耗尽/去重/自动续播/单曲循环回归通过")


asyncio.run(main())
