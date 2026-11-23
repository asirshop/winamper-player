"""慢网复现：网络流迟迟起不来时，播放器要「停播等待 + 显示缓存进度」，
而不是一直挂在「播放中」却没声没进度。缓存完成后（这里用脚本模拟）要自动接上。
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
        await pg.goto(URL, wait_until="load", timeout=45000)
        await pg.wait_for_timeout(1000)
        await pg.click("#btnSearch"); await pg.wait_for_timeout(300)
        await pg.locator("#searchInput").fill("周杰伦 稻香")
        await pg.click("#btnDoSearch")
        await pg.wait_for_selector("#searchRes .s-item", timeout=30000)

        cdp = await ctx.new_cdp_session(pg)
        await cdp.send("Network.enable")
        # 约 20KB/s：起播必然等不到数据，正好触发 6 秒「起播门」
        await cdp.send("Network.emulateNetworkConditions", {
            "offline": False, "latency": 300,
            "downloadThroughput": 5000, "uploadThroughput": 5000})

        await pg.locator("#searchRes .s-item").first.click()
        seen = []
        for i in range(22):
            await pg.wait_for_timeout(700)
            st = await pg.evaluate("""()=>({
              playing:window.__wm.state.playing,
              t:+(window.__wm.activeEl.currentTime||0).toFixed(2),
              st:(document.getElementById('dStatus')||{}).textContent,
              cur:+(window.__wm.state.cur||0).toFixed(2)})""")
            if not seen or seen[-1]['st'] != st['st']:
                seen.append(st)
                print(f"  {i*0.7:4.1f}s {json.dumps(st, ensure_ascii=False)}")

        # 模拟缓存结束：把已下载到的部分当成完整 blob 交给 adoptBlob 那一套
        await cdp.send("Network.emulateNetworkConditions", {
            "offline": False, "latency": 0,
            "downloadThroughput": -1, "uploadThroughput": -1})
        await pg.wait_for_timeout(6000)
        fin = await pg.evaluate("""()=>({
          playing:window.__wm.state.playing,
          el:window.__wm.activeEl===window.__wm.audioB?'B':(window.__wm.activeEl===window.__wm.audioO?'O':'?'),
          t:+(window.__wm.activeEl.currentTime||0).toFixed(2),
          st:(document.getElementById('dStatus')||{}).textContent})""")
        print("网速恢复 6 秒后:", json.dumps(fin, ensure_ascii=False))
        await b.close()


asyncio.run(main())
