# -*- coding: utf-8 -*-
"""浏览器实测：依赖 utils.crypto.md5 签名的 lx 脚本能否在真实 Worker 里跑起来并取链。"""
import asyncio, hashlib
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
        js=r"""
        /**
         * @name 签名测试源
         * @version 1.0.0
         */
        const { EVENT_NAMES, on, send, utils } = globalThis.lx;
        on(EVENT_NAMES.request, async ({ action, source, info }) => {
          if (action !== 'musicUrl') return null;
          const sign = utils.crypto.md5(info.musicInfo.name + '-secret');
          return { url: 'https://cdn.example.com/' + sign + '.m4a' };
        });
        send(EVENT_NAMES.inited, { status:true, sources:{
          wy:{ name:'网易云音乐', type:'music', actions:['musicUrl'], qualitys:['320k'] }
        }});
        """
        await page.evaluate("c => window.__wm.lxLoadScript(c)",js)
        await page.wait_for_timeout(600)
        meta=await page.evaluate("({sandbox:!!(window.__wm.lxMeta&&window.__wm.lxMeta.sandbox), name:window.__wm.lxMeta&&window.__wm.lxMeta.name, acts:window.__wm.lxMeta&&window.__wm.lxMeta.actions})")
        print("signed-script meta =",meta)
        assert meta.get("sandbox") is True, "依赖 md5 的脚本应能在沙箱跑起来"

        result=await page.evaluate("""async () => await window.__wm.lxCall('musicUrl','wy',{musicInfo:{name:'晴天',id:'1'},type:'320k'})""")
        print("lxCall result =",result)
        assert result and result.get("url"), "应返回取链 url"
        expect=hashlib.md5("晴天-secret".encode()).hexdigest()
        assert expect in result["url"], "url 应含正确的 md5 签名 %s" % expect
        print("md5 签名正确:",expect)
        await b.close()
    errs=[e for e in errors if 'favicon' not in e.lower()]
    print("pageerrors =",errs)
    assert not errs
    print("\n✔ 依赖 md5 签名的脚本能在真实 Worker 沙箱跑起来并正确取链")

asyncio.run(main())
