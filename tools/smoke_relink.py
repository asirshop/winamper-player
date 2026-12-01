import asyncio
from playwright.async_api import async_playwright

HTML = "/workspace/WINAMPER金玉版播放器-v1.9.28.html"
XH = "/root/uploads/1796081937243425625-xinghai-music-sourcev2.3.17.js"

async def main():
    errs = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto("file://" + HTML)
        await page.wait_for_timeout(600)

        btn = await page.query_selector("#btnRelinkLx")
        print("T1 按钮存在:", bool(btn))
        assert btn, "按钮不存在"

        # 构造一首在线歌（plistsRaw 是 getter，直接当属性用）
        await page.evaluate("""() => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'测试晴天', art:'周杰伦', kind:'online',
                          url:'https://example.test/orig.mp3',
                          meta:{id:'2668397359'}});
          w.renderPl();
          w.state.track = pl.tracks.length - 1;
        }""")
        await page.evaluate("document.getElementById('btnRelinkLx').click()")
        await page.wait_for_timeout(400)
        print("T2 未导入 lx 点击无异常: OK")

        code = open(XH, encoding="utf-8").read()
        await page.evaluate("c => window.__wm.lxImportText(c)", code)
        await page.wait_for_timeout(1500)
        meta = await page.evaluate("() => window.__wm.lxMeta && {name:window.__wm.lxMeta.name, sandbox:window.__wm.lxMeta.sandbox}")
        print("T3 星海装载:", meta)
        assert meta and meta.get("name"), "星海未装载"

        orig_url = await page.evaluate("() => window.__wm.plistsRaw[window.__wm.state.pl].tracks[window.__wm.state.track].url")
        await page.evaluate("document.getElementById('btnRelinkLx').click()")
        await page.wait_for_timeout(4500)
        new_url = await page.evaluate("() => window.__wm.plistsRaw[window.__wm.state.pl].tracks[window.__wm.state.track].url")
        print("T4 原链:", str(orig_url)[:80])
        print("T4 新链:", str(new_url)[:100])
        print("T4 真实取链是否替换 url:", new_url != orig_url)

        print("T5 JS 错误数:", len(errs))
        for e in errs[:5]:
            print("   ERR:", e)

        await browser.close()

    ok = btn and meta and len(errs) == 0
    print("RESULT:", "PASS" if ok else "FAIL")

asyncio.run(main())
