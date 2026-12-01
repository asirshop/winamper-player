import asyncio
from playwright.async_api import async_playwright

HTML = "/workspace/WINAMPER金玉版播放器-v1.9.28.html"

async def main():
    errs = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto("file://" + HTML)
        await page.wait_for_timeout(500)
        await page.evaluate("() => localStorage.clear()")
        await page.reload()
        await page.wait_for_timeout(500)

        # 只导入一个坏后端地址（没有脚本），应判为失效
        await page.evaluate("() => window.__wm.lxImportText('https://nonexistent.invalid/lx/api/')")
        await page.wait_for_timeout(15000)

        src_state = await page.evaluate("() => (document.getElementById('apiSrcState')||{}).textContent || ''")
        lx_state = await page.evaluate("() => (document.getElementById('lxState')||{}).textContent || ''")
        lx_line = [l for l in src_state.splitlines() if 'lx 音源' in l and '说明' not in l]
        print("=== lx 源行 ===", lx_line)
        print("=== lx 状态框 ===")
        print(lx_state)
        is_dead = bool(lx_line) and '失效' in lx_line[0]
        print("T1 坏后端判为失效:", is_dead)
        print("JS 错误数:", len(errs))
        await browser.close()
    print("RESULT:", "PASS" if is_dead and len(errs) == 0 else "FAIL")

asyncio.run(main())
