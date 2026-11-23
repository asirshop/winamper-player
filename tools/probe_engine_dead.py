"""故障注入：音频引擎被系统挂起且 resume 被拒（手机后台最常见的静音场景）。

期望：blob 切过去后 1.5 秒内自检发现 actx 没跑起来，自动把同一个 blob 交给
audioB 原生播放 —— 宁可没有频谱，也必须有声音，且 currentTime 继续前进。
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
        # 注入：resume 永远失败
        await pg.evaluate("""()=>{
          const AC=window.AudioContext||window.webkitAudioContext;
          AC.prototype.resume=function(){ return Promise.reject(new Error('blocked by policy')); };
        }""")
        await pg.click("#btnSearch"); await pg.wait_for_timeout(300)
        await pg.locator("#searchInput").fill("周杰伦 稻香")
        await pg.click("#btnDoSearch")
        await pg.wait_for_selector("#searchRes .s-item", timeout=30000)
        await pg.locator("#searchRes .s-item").first.click()
        await pg.wait_for_timeout(2500)
        # 把已创建的音上下文挂起（模拟切后台被冻结）
        await pg.evaluate("()=>{ const a=window.__wm.actx; if(a) a.suspend(); }")

        rows = []
        for i in range(22):
            await pg.wait_for_timeout(700)
            st = await pg.evaluate("""()=>{
              const el=window.__wm.activeEl, a=window.__wm.actx;
              return {el: el===window.__wm.audioB?'B':(el===window.__wm.audioO?'O':'?'),
                      t:+(el.currentTime||0).toFixed(2), rs:el.readyState||0,
                      blob:el.getAttribute&&el.getAttribute('data-blob')||'',
                      ctx:a?a.state:'-', st:(document.getElementById('dStatus')||{}).textContent};
            }""")
            if not rows or rows[-1]['el'] != st['el'] or rows[-1]['ctx'] != st['ctx']:
                rows.append(st)
                print(f"  {i*0.7:4.1f}s {json.dumps(st, ensure_ascii=False)}")
            else:
                rows.append(st)
        head = rows[0]['t']
        tail = rows[-1]['t']
        print("进展:", round(tail - head, 2), "秒；最终元素:", rows[-1]['el'], "；ctx:", rows[-1]['ctx'])
        await b.close()


asyncio.run(main())
