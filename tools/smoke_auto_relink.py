# -*- coding: utf-8 -*-
"""验证 v1.9.29：链接真正放不出时，autoRelinkOnError 自动按名换源搜索重试。"""
import asyncio
from playwright.async_api import async_playwright
HTML="file:///workspace/WINAMPER金玉版播放器-v1.9.29.html"

async def main():
    errors=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        page=await b.new_page()
        page.on("pageerror",lambda e:errors.append(str(e)))
        await page.goto(HTML,wait_until="domcontentloaded")
        await page.wait_for_timeout(500)

        # 构造一首带失效链的在线歌（用真实存在的歌名，保证按名搜索能搜到）
        await page.evaluate("""() => {
          const w=window.__wm;
          const pl=w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'晴天',art:'周杰伦',kind:'online',
                          url:'https://dead.old/broken.mp3',meta:{id:'DOES_NOT_EXIST'}});
          w.renderPl();
          window.__testIdx=pl.tracks.length-1;
          w.state.track=window.__testIdx;
          window.__before='https://dead.old/broken.mp3';
        }""")
        hook=await page.evaluate("() => typeof window.__wm.autoRelinkOnError==='function'")
        print("autoRelinkOnError 钩子存在:",hook)
        assert hook

        # 触发自动按名重搜（真实网络：清羽搜"晴天 周杰伦"）
        await page.evaluate("idx => window.__wm.autoRelinkOnError(idx)", await page.evaluate("window.__testIdx"))
        await page.wait_for_timeout(18000)

        after=await page.evaluate("""() => {
          const w=window.__wm; const tr=w.plistsRaw[w.state.pl].tracks[window.__testIdx];
          return {url:tr.url, marked:tr.__nameRelinked===true};
        }""")
        print("原失效链:",await page.evaluate("window.__before"))
        print("重搜后链:",str(after['url'])[:100])
        print("防循环标记:",after['marked'])
        changed=after['url'] and 'dead.old' not in after['url']
        print("是否换成新搜到的可播链:",changed)
        assert after['marked'], "防循环标记未设置"
        assert changed, "未换成新搜到的链（按名搜索未生效）"
        await b.close()
    errs=[e for e in errors if 'favicon' not in e.lower()]
    print("pageerrors =",errs)
    assert not errs
    print("✔ 失效歌自动按名换源搜索验证通过")

asyncio.run(main())
