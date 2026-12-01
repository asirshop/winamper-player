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

        code = open(XH, encoding="utf-8").read()
        await page.evaluate("c => window.__wm.lxImportText(c)", code)
        await page.wait_for_timeout(1200)

        # 构造一首 id 为垃圾值的在线歌 + 一个明确的原链
        await page.evaluate("""() => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'不存在的歌XYZ', art:'没人', kind:'online',
                          url:'https://example.test/KEEP.mp3',
                          meta:{id:'__definitely_invalid_id__'}});
          w.renderPl();
          w.state.track = pl.tracks.length - 1;
        }""")

        await page.evaluate("document.getElementById('btnRelinkLx').click()")
        await page.wait_for_timeout(5000)
        new_url = await page.evaluate("() => window.__wm.plistsRaw[window.__wm.state.pl].tracks[window.__wm.state.track].url")
        print("失败场景 url 是否保持原样:", new_url == "https://example.test/KEEP.mp3")
        print("实际 url:", str(new_url)[:80])

        # 本地歌 / 电台歌点击应被拦（不影响 url）
        await page.evaluate("""() => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'本地歌', kind:'local', url:'blob:local'});
          w.renderPl(); w.state.track = pl.tracks.length - 1;
        }""")
        await page.evaluate("document.getElementById('btnRelinkLx').click()")
        await page.wait_for_timeout(300)
        local_url = await page.evaluate("() => window.__wm.plistsRaw[window.__wm.state.pl].tracks[window.__wm.state.track].url")
        print("本地歌 url 未变:", local_url == "blob:local")

        print("JS 错误数:", len(errs))
        for e in errs[:5]:
            print("   ERR:", e)
        await browser.close()

    print("RESULT:", "PASS" if len(errs) == 0 else "FAIL")

asyncio.run(main())
