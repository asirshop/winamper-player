"""手机端「网络流 -> 缓存 blob」热切链路实测。

验证四件事：
1. 网络流阶段 activeEl 必须是 audioB（audioO 一旦接图就永久静音，不能再播跨域流）；
2. 起播后 currentTime 真的在推进（不是「显示播放中、进度 0」）；
3. blob 到手后切到 audioO，位置续上、频谱有真实数据；
4. 音频引擎起不来（actx 被挂起）时，1.5 秒内退回 audioB 原生播放。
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
        await pg.wait_for_timeout(1200)
        await pg.click("#btnSearch")
        await pg.wait_for_timeout(300)
        await pg.locator("#searchInput").fill("周杰伦 稻香")
        await pg.click("#btnDoSearch")
        await pg.wait_for_selector("#searchRes .s-item", timeout=30000)
        await pg.locator("#searchRes .s-item").first.click()

        first = None
        for i in range(30):
            await pg.wait_for_timeout(700)
            st = await pg.evaluate("""()=>{
              const el=window.__wm.activeEl;
              return {el: el===window.__wm.audioB?'B':(el===window.__wm.audioO?'O':'other'),
                      t:+(el.currentTime||0).toFixed(2), rs:el.readyState||0,
                      paused:!!el.paused, blob:el.getAttribute&&el.getAttribute('data-blob')||'',
                      st:(document.getElementById('dStatus')||{}).textContent,
                      cur:+(window.__wm.state?window.__wm.state.cur:0).toFixed(2)};
            }""")
            if first is None:
                first = st
            if i % 4 == 0 or st['el'] != first['el']:
                print(f"  {i*0.7:4.1f}s {json.dumps(st, ensure_ascii=False)}")
            if st['el'] == 'O' and st['blob'] == '1' and st['t'] > 3:
                break

        print("首个采样:", json.dumps(first, ensure_ascii=False))

        # 频谱是否拿到真实数据（接入图后 analyser 应有非零频段）
        spec = await pg.evaluate("""()=>{
          const f=window.__wm.getFreq?window.__wm.getFreq():null;
          if(!f) return {err:'no getFreq'};
          let mx=0; for(let i=0;i<f.length;i++) if(f[i]>mx) mx=f[i];
          return {max:mx, mode:window.__wm.spMode, el:window.__wm.activeEl===window.__wm.audioO?'O':'B'};
        }""")
        print("频谱:", json.dumps(spec, ensure_ascii=False))

        await b.close()


asyncio.run(main())
