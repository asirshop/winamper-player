"""核心故障复现：媒体流（<audio src>）拿不到数据，但后台缓存 fetch 正常。

这对应手机端的典型场景 —— 首次切到某首，边下边播那条流卡住（进度 0、没声音），
而缓存其实在下。期望 v1.9.5 能：
  · 期间状态栏如实显示「缓存中 N%」，而不是「播放中」；
  · 缓存完成后自动切到同源 blob，把这首救回来，进度从 0 往后走。
"""
import asyncio, json, os
from playwright.async_api import async_playwright

URL = os.environ.get('PROBE_URL', 'http://127.0.0.1:8099/index.html')
UA = ("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium",
                                    args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(user_agent=UA, viewport={"width": 412, "height": 915},
                                  has_touch=True, is_mobile=True)
        pg = await ctx.new_page()
        blocked = {"media": 0, "fetch": 0}

        async def route(r):
            if r.request.resource_type == "media":
                blocked["media"] += 1
                await r.abort()
            else:
                blocked["fetch"] += 1
                await r.continue_()

        await pg.route("**/*", route)
        await pg.goto(URL, wait_until="load", timeout=45000)
        await pg.wait_for_timeout(1000)
        await pg.click("#btnSearch"); await pg.wait_for_timeout(300)
        await pg.locator("#searchInput").fill("周杰伦 稻香")
        await pg.click("#btnDoSearch")
        await pg.wait_for_selector("#searchRes .s-item", timeout=30000)
        if os.environ.get('SLOW'):
            cdp = await ctx.new_cdp_session(pg)
            await cdp.send("Network.enable")
            await cdp.send("Network.emulateNetworkConditions", {
                "offline": False, "latency": 200,
                "downloadThroughput": 20000, "uploadThroughput": 20000})
        await pg.locator("#searchRes .s-item").first.click()

        seen = []
        cdp2 = await ctx.new_cdp_session(pg)
        for i in range(60):
            if i == 12 and os.environ.get('SLOW'):
                await cdp2.send("Network.enable")
                await cdp2.send("Network.emulateNetworkConditions", {
                    "offline": False, "latency": 0,
                    "downloadThroughput": -1, "uploadThroughput": -1})
                print("  --- 网速恢复 ---")
            await pg.wait_for_timeout(700)
            st = await pg.evaluate("""()=>({
              el:window.__wm.activeEl===window.__wm.audioB?'B':(window.__wm.activeEl===window.__wm.audioO?'O':'?'),
              playing:window.__wm.state.playing,
              t:+(window.__wm.activeEl.currentTime||0).toFixed(2),
              st:(document.getElementById('dStatus')||{}).textContent,
              cur:+(window.__wm.state.cur||0).toFixed(2)})""")
            if not seen or seen[-1]['st'] != st['st']:
                seen.append(st)
                print(f"  {i*0.7:4.1f}s {json.dumps(st, ensure_ascii=False)}")
            if st['el'] == 'O' and st['t'] > 2:
                print("  ✔ 缓存完成后自动起播")
                break
        print("拦截统计:", blocked)
        await b.close()


asyncio.run(main())
