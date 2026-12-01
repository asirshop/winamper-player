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

        # 清空 localStorage，保证干净起点
        await page.evaluate("() => localStorage.clear()")
        await page.reload()
        await page.wait_for_timeout(600)

        # 装载星海脚本（走完整入口，会触发有效性探测）
        code = open(XH, encoding="utf-8").read()
        await page.evaluate("c => window.__wm.lxImportText(c)", code)
        # 探测最多 13 秒，等 15 秒
        await page.wait_for_timeout(15000)

        # 源状态面板
        src_state = await page.evaluate("() => (document.getElementById('apiSrcState')||{}).textContent || ''")
        print("=== 源状态面板 ===")
        print(src_state)
        # lx 状态框
        lx_state = await page.evaluate("() => (document.getElementById('lxState')||{}).textContent || ''")
        print("=== lx 状态框 ===")
        print(lx_state)

        # 断言：源状态里 lx 行含「可用」或「失效」（不再是「未探测」），且带 lx 音源标识
        lx_line = [l for l in src_state.splitlines() if 'lx 音源' in l]
        print("=== lx 源行 ===", lx_line)
        has_valid_state = bool(lx_line) and ('可用' in lx_line[0] or '失效' in lx_line[0])
        print("T1 lx 源显示有效性:", has_valid_state)

        # lx 状态框含「源有效性」
        has_valid_box = '源有效性：' in lx_state
        print("T2 lx 状态框显示有效性:", has_valid_box)

        # 本地实测星海后端真实 ID 能取到链，所以这里应判为「可用」
        is_ok = '可用' in (lx_line[0] if lx_line else '')
        print("T3 实测判定为可用:", is_ok)

        print("JS 错误数:", len(errs))
        for e in errs[:5]:
            print("   ERR:", e)
        await browser.close()

    print("RESULT:", "PASS" if has_valid_state and has_valid_box and len(errs) == 0 else "FAIL")

asyncio.run(main())
