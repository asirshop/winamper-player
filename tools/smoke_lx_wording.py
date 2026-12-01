# -*- coding: utf-8 -*-
"""验证源状态面板与 lx 状态框的新文案：星海(仅取链)不再让人误以为播放器不支持搜索。"""
import asyncio
from playwright.async_api import async_playwright
HTML="file:///workspace/WINAMPER金玉版播放器-v1.9.27.html"

async def main():
    errors=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        page=await b.new_page()
        page.on("pageerror",lambda e:errors.append(str(e)))
        await page.goto(HTML,wait_until="domcontentloaded")
        await page.wait_for_timeout(500)
        code=open("/root/uploads/1796081937243425625-xinghai-music-sourcev2.3.17.js",encoding="utf-8").read()
        # 走完整装载入口（会同步进源池 + 渲染两个面板）
        await page.evaluate("c => window.__wm.lxImportText(c)",code)
        await page.wait_for_timeout(1500)
        await page.evaluate("document.querySelector('#btnApiCfg') && document.querySelector('#btnApiCfg').click()")
        await page.wait_for_timeout(200)
        srcstate=await page.evaluate("document.querySelector('#apiSrcState').innerText")
        print("=== 源状态面板 ===")
        print(srcstate)
        assert "播放器已支持 lx 音源参与搜索与取链" in srcstate, "缺少'播放器已支持'说明"
        assert "只声明了取链能力（没有 search）" in srcstate, "未点明脚本无 search"
        assert "换用支持搜索的 lx 脚本即可一并搜索" in srcstate, "缺少可操作指引"
        assert "不参与搜索" not in srcstate, "不应再有'不参与搜索'的误导表述"

        # lx 状态框文案
        await page.evaluate("window.__wm && document.querySelector('#btnApiCfg') && document.querySelector('#btnApiCfg').click()")
        lxstate=await page.evaluate("document.querySelector('#lxState').innerText")
        print("\n=== lx 状态框 ===")
        print(lxstate)
        assert "搜索：该脚本未声明 search" in lxstate or "搜索：该脚本支持" in lxstate, "lx 状态框缺少搜索能力提示"
        await b.close()
    errs=[e for e in errors if 'favicon' not in e.lower()]
    print("\npageerrors =",errs)
    assert not errs
    print("✔ 新文案验证通过")

asyncio.run(main())
