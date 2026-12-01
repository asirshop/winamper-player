# -*- coding: utf-8 -*-
"""浏览器冒烟：v1.9.27 加载正常、无 search 脚本时 lxSearch=null、带 search 脚本能映射、页面无 JS 错误。"""
import asyncio
from playwright.async_api import async_playwright

HTML = "file:///workspace/WINAMPER金玉版播放器-v1.9.27.html"

async def main():
    errors = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(HTML, wait_until="domcontentloaded")
        await page.wait_for_timeout(700)

        ver = await page.evaluate("window.__wm.APP_VER")
        print("APP_VER =", ver)
        assert ver == "1.9.27", "版本不对"

        badge = await page.evaluate("document.querySelector('#verBadge') && document.querySelector('#verBadge').textContent")
        print("verBadge =", badge)

        # 1) 无 lx 脚本时 lxSearch 返回 null
        r0 = await page.evaluate("window.__wm.lxSearch('周杰伦')")
        print("lxSearch(no meta) =", r0)
        assert r0 is None, "无脚本时应返回 null"

        # 2) 星海脚本(仅取链) → 装载后 lxSearch 仍 null，无 search 源
        code = open("/root/uploads/1796081937243425625-xinghai-music-sourcev2.3.17.js", encoding="utf-8").read()
        await page.evaluate("c => window.__wm.lxLoadScript(c)", code)
        await page.wait_for_timeout(1500)
        info = await page.evaluate("({acts:(window.__wm.lxMeta&&window.__wm.lxMeta.actions)||[], sandbox:!!(window.__wm.lxMeta&&window.__wm.lxMeta.sandbox), srcs:window.__wm.lxSearchSources()})")
        print("xinghai meta =", info)
        assert "search" not in info["acts"], "星海不应声明 search"
        assert info["srcs"] == [], "星海不应有可搜索源"
        r1 = await page.evaluate("window.__wm.lxSearch('周杰伦')")
        assert r1 is None, "星海装载后 lxSearch 应仍为 null"

        # 3) 注入一个带 search 的 mock meta，验证浏览器里 lxSearch 映射链路可用
        await page.evaluate("""() => {
          const w=window.__wm;
          // 通过 lxLoadScript 无法造 search，直接借调试钩子：用 Object 覆盖 getter 不可行，
          // 改为注入一个真实的 mock lx 脚本文本（inited 里声明 search）
        }""")
        mock_js = """
        const { EVENT_NAMES, on, send } = globalThis.lx;
        on(EVENT_NAMES.request, async ({action, source, info}) => {
          if(action==='search') return { list:[{id:'m1',name:'测试歌',singer:'测试歌手',duration:200000}] };
          return null;
        });
        send(EVENT_NAMES.inited, { status:true, sources:{ wy:{name:'网易云音乐', type:'music', actions:['search','musicUrl'], qualitys:['320k']} } });
        """
        await page.evaluate("c => window.__wm.lxLoadScript(c)", mock_js)
        await page.wait_for_timeout(500)
        r2 = await page.evaluate("window.__wm.lxSearch('测试')")
        print("mock search result =", r2)
        assert isinstance(r2, list) and len(r2) >= 1, "mock 脚本应返回搜索结果"
        assert r2 and r2[0].get("name") == "测试歌" and r2[0]["meta"]["lxSource"] == "wy", "映射结果字段不对"

        await browser.close()

    real_errors = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", real_errors)
    assert not real_errors, "页面出现 JS 错误: %s" % real_errors
    print("\n✔ 浏览器冒烟测试全部通过")

asyncio.run(main())
