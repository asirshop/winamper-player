# -*- coding: utf-8 -*-
"""v1.9.32 端到端：30 秒试听链在 loadedmetadata 被判出 → 自动按源轮转找完整版。"""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

HTML = "file:///workspace/WINAMPER金玉版播放器-v1.9.32.html"
MP3 = Path("/tmp/trial30.mp3").read_bytes()

async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        page = await b.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))

        async def handle(route):
            if "cdn.example/trial30.mp3" in route.request.url:
                await route.fulfill(status=200, body=MP3,
                                    headers={"content-type": "audio/mpeg",
                                             "content-length": str(len(MP3)),
                                             "access-control-allow-origin": "*"})
            else:
                await route.continue_()

        await page.route("**/*", handle)
        await page.goto(HTML, wait_until="domcontentloaded")
        await page.wait_for_timeout(400)

        await page.evaluate("""() => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'晴天', art:'周杰伦', kind:'online',
                          url:'https://cdn.example/trial30.mp3', meta:{id:'TRIAL30'}});
          const idx = pl.tracks.length - 1;
          w.state.track = idx;
          w.__startOnlineForTest('https://cdn.example/trial30.mp3', pl.tracks[idx]);
          document.getElementById('btnPlay').click();
        }""")
        await page.wait_for_timeout(22000)

        after = await page.evaluate("""() => {
          const w = window.__wm; const idx = w.state.track;
          const tr = w.plistsRaw[w.state.pl].tracks[idx];
          return {url: tr.url, relinkCount: tr.__relinkCount||0,
                  trialUrls: tr.__trialUrls||[], dur: w.state.dur,
                  srcLabel: tr.srcLabel||''};
        }""")
        print("换源结果:", after)
        assert after["relinkCount"] >= 1, "未触发试听换源"
        assert any("cdn.example/trial30.mp3" in u for u in after["trialUrls"]), "未记录试听拒收链"
        assert after["url"] and "cdn.example" not in after["url"], "仍停在 30 秒试听链（未换到完整版）"
        assert "met.liiiu.cn" in after["url"] or after["url"].startswith("http"), "新链异常"
        print("新链时长:", after["dur"], "秒")
        assert after["dur"] > 60 or after["dur"] == 0, "新链时长仍像试听片段"

        await b.close()
    errs = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", errs)
    assert not errs
    print("✔ 30 秒试听自动轮转换完整版端到端验证通过")

asyncio.run(main())
