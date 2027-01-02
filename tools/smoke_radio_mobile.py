# -*- coding: utf-8 -*-
"""v1.9.43 回归：手机端电台重连 + 欠载自动降码率 + 频谱保持原样（不降帧/不去阴影）
1) 手机 UA 下频谱电台播放时按低帧率绘制、且不再设置非零 shadowBlur；
2) 频繁缓冲（waiting 计数）→ 自动切到 24k 低码率线路；
3) 卡顿重连同线路，不增加失败计数、不报错。"""
import asyncio, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "www"
MP3 = Path("/tmp/trial30.mp3").read_bytes()
UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"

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
        ctx = await b.new_context(user_agent=UA, viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))

        async def handle(route):
            u = route.request.url
            if u.startswith(base) and u.endswith(".mp3"):
                return await route.fulfill(status=200, content_type="audio/mpeg", body=MP3,
                                           headers={"Accept-Ranges": "bytes", "Content-Length": str(len(MP3))})
            if u.startswith(base):
                return await route.continue_()
            return await route.abort()

        await page.route("**/*", handle)
        await page.goto(base + "/index.html", wait_until="domcontentloaded")
        await page.wait_for_timeout(500)

        assert await page.evaluate("() => window.__wm.isMobile") is True, "移动 UA 未识别为手机"

        # 频谱统计钩子
        await page.evaluate("""() => {
          window.__spStat = {clear: 0, shadow: 0};
          const proto = CanvasRenderingContext2D.prototype;
          const _cr = proto.clearRect;
          proto.clearRect = function(){ if(this.canvas && this.canvas.id==='eqCanvas') window.__spStat.clear++; return _cr.apply(this, arguments); };
          const d = Object.getOwnPropertyDescriptor(proto, 'shadowBlur');
          Object.defineProperty(proto, 'shadowBlur', {
            get: d.get,
            set(v){ if(this.canvas && this.canvas.id==='eqCanvas' && v > 0) window.__spStat.shadow++; d.set.call(this, v); }
          });
        }""")

        # 挂一个电台（64k 首线 + 24k 兜底线）
        await page.evaluate("""(base) => {
          const w = window.__wm, pl = w.plistsRaw[w.state.pl];
          pl.tracks.length = 0;
          const tr = {name:'缓冲测试台', art:'网络电台', kind:'radio',
                      url: base + '/64k.mp3', alt: [base + '/64kb.mp3', base + '/24k.mp3'],
                      meta: {}, from: '网络台'};
          pl.tracks.push(tr); w.state.track = 0;
          w.loadTrack(0, true);
        }""", base)

        # 等起播与 __radioStarted
        ok = False
        for _ in range(12):
            await page.wait_for_timeout(500)
            st = await page.evaluate("""() => {
              const w = window.__wm, a = w.activeEl, tr = w.plistsRaw[w.state.pl].tracks[0];
              return {rs: a.readyState, ct: a.currentTime, started: !!tr.__radioStarted, idx: tr.__radioIdx};
            }""")
            if st["started"]:
                ok = True; break
        print("起播:", st)
        assert ok, f"电台未起播/未标记 started: {st}"

        # 电台播放时：统计 2 秒内频谱帧数（clearRect 次数）与非零阴影次数
        await page.evaluate("() => { window.__spStat.clear = 0; window.__spStat.shadow = 0; }")
        await page.wait_for_timeout(2000)
        stat = await page.evaluate("() => window.__spStat")
        print("电台频谱 2s:", stat)
        # v1.9.42：频谱恢复成与桌面一致，手机端不再关阴影/降帧
        assert stat["shadow"] > 0, f"移动端频谱阴影被误关: {stat}"
        assert 45 <= stat["clear"] <= 160, f"移动端频谱帧率异常（应约 26ms 一帧）: {stat}"

        # 频繁欠载 → 自动降到 24k 线路
        r = await page.evaluate("""() => {
          const w = window.__wm, a = w.activeEl, tr = w.plistsRaw[w.state.pl].tracks[0];
          for(let i=0;i<4;i++) w.radioBufHit(a);
          return {idx: tr.__radioIdx, low: !!tr.__radioLow, cur: tr.__radioCur, playing: w.state.playing,
                  hits: tr.__radioBufHits||0};
        }""")
        print("降码率:", r)
        assert r["low"] is True and r["idx"] == 2, f"未切到 24k 线路: {r}"
        assert r["cur"].endswith("/24k.mp3"), f"当前线路不是 24k: {r}"

        await page.wait_for_timeout(1200)

        # 同线路重连：计数增加、不触发 failover（失败计数不涨）、播放恢复
        r2 = await page.evaluate("""async () => {
          const w = window.__wm, tr = w.plistsRaw[w.state.pl].tracks[0];
          const before = {fails: tr.__radioFails||0, rec: tr.__radioReconnects||0, s: w.opSrc};
          w.radioReconnect(tr);
          const recNow = tr.__radioReconnects||0;
          await new Promise(r=>setTimeout(r, 1500));
          const a = w.activeEl;
          return {before, recNow, rec: tr.__radioReconnects||0, fails: tr.__radioFails||0,
                  idx: tr.__radioIdx, cur: tr.__radioCur, rs: a.readyState, playing: w.state.playing};
        }""")
        print("重连:", r2)
        assert r2["recNow"] == r2["before"]["rec"] + 1, "重连计数未增加"
        assert r2["fails"] == r2["before"]["fails"], "重连不应计入换线失败次数"
        assert r2["playing"] is True and r2["rs"] >= 2, f"重连后未恢复播放: {r2}"

        await b.close()
    srv.shutdown()
    errs = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", errs)
    assert not errs, errs
    print("✔ v1.9.43 手机端电台重连/降码率/频谱原样 回归通过")

asyncio.run(main())
