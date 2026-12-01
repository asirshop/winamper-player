# -*- coding: utf-8 -*-
"""v1.9.30 冒烟：1) 祈杰已从内置源移除；2) 搜索结果智能排序把单人原唱排前、合作/Live 降权。"""
import asyncio
from playwright.async_api import async_playwright

HTML = "file:///workspace/WINAMPER金玉版播放器-v1.9.30.html"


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
        assert ver == "1.9.30", "版本不对"

        # 1) 源列表：祈杰已移除，内置只剩清羽
        srcs = await page.evaluate("window.__wm.sourceList")
        print("sourceList =", [(s["name"], s["kind"]) for s in srcs])
        assert all("祈杰" not in s["name"] for s in srcs), "祈杰仍在源池"
        assert any("清羽" in s["name"] for s in srcs), "清羽不在源池"

        # 2) 排序：歌手精确命中的单人原唱排最前；合作曲/Live 降权；结果不丢
        data = [
            {"name": "屋顶", "art": "周杰伦 / 温岚", "from": "清羽"},
            {"name": "稻香 (Live)", "art": "周杰伦", "from": "清羽"},
            {"name": "晴天", "art": "周杰伦", "from": "清羽"},
            {"name": "布拉格广场", "art": "蔡依林 / 周杰伦", "from": "清羽"},
            {"name": "夜曲", "art": "周杰伦", "from": "清羽"},
        ]
        ranked = await page.evaluate(
            "d => window.__wm.rankSearchResults(d, '周杰伦')", data
        )
        names = [x["name"] for x in ranked]
        print("排序结果 =", names)
        assert len(ranked) == len(data), "结果被删减了"
        # 三个单人原唱（晴天/夜曲/稻香Live）应排在两首合作曲前面
        collab_idx = [names.index("屋顶"), names.index("布拉格广场")]
        solo_idx = [names.index("晴天"), names.index("夜曲"), names.index("稻香 (Live)")]
        assert max(solo_idx) < min(collab_idx), "单人原唱没有排在合作曲前面"
        # 同为单人原唱时，非 Live 的排在 Live 前
        assert names.index("晴天") < names.index("稻香 (Live)"), "Live 版没有降权"
        assert names.index("夜曲") < names.index("稻香 (Live)"), "Live 版没有降权"

        # 3) 空关键词不崩、不乱序（稳定）
        stable = await page.evaluate("d => window.__wm.rankSearchResults(d, '')", data)
        assert [x["name"] for x in stable] == [x["name"] for x in data], "空关键词应保持原序"

        await browser.close()

    real_errors = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", real_errors)
    assert not real_errors, "页面出现 JS 错误: %s" % real_errors
    print("\n✔ v1.9.30 排序与源清理冒烟测试全部通过")


asyncio.run(main())
