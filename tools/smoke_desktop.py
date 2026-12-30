# -*- coding: utf-8 -*-
"""桌面单文件版 MVP 回归：本地代理解锁 http/无CORS 接口 + 酷狗原唱搜索 + 试听拒收仍生效。"""
import asyncio
import os
import requests
from playwright.async_api import async_playwright

BASE = os.environ.get("DESKTOP_BASE", "http://127.0.0.1:17888/")
MP3 = "/tmp/trial30.mp3"

async def main():
    # 1) 本地服务与代理：直连 http + 无 ACAO 的酷狗搜索接口（网页端 CORS/混合内容会直接掐死）
    h = requests.get(BASE + "health", timeout=5).json()
    assert h["ok"] and h["desktop"], h
    kg_url = "http://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=周杰伦&page=1&pagesize=5&showtype=1"
    r = requests.get(BASE + "proxy", params={"url": kg_url}, timeout=12)
    assert r.status_code == 200 and r.headers.get("access-control-allow-origin") == "*", r.status_code
    assert (r.json().get("data") or {}).get("info"), "代理未能直连 http 接口"
    print("代理直连 http/无CORS 接口成功，ACAO=*")

    # 2) 酷狗搜索端点
    kg = requests.get(BASE + "kugou/search", params={"keyword": "周杰伦"}, timeout=15).json()["list"]
    assert len(kg) >= 20, "酷狗搜索条数异常"
    solo = [x for x in kg if "周杰伦" in x["art"] and "/" not in x["art"]]
    print("酷狗搜索:", len(kg), "条，单人原唱", len(solo), "条，首条", solo[0]["name"], solo[0]["duration"], "s", solo[0]["size"])
    assert len(solo) >= 20, "未拿到单人原唱"
    assert solo[0]["duration"] > 0 and solo[0]["size"] > 0, "缺少真实时长/体积"

    # 2b) QQ 搜索 / 聚合属可选增益（服务端 IP 风控时自动降级到酷狗源），
    #     这里只校验端点契约与降级不报错；有链时顺带验证真 FLAC 代理。
    qq_list = requests.get(BASE + "qq/search", params={"keyword": "周杰伦 晴天"}, timeout=15).json()["list"]
    qurl = requests.get(BASE + "qq/url", params={"mid": qq_list[0]["mid"] if qq_list else "0039MnYb0qxYhV"}, timeout=30).json()
    assert isinstance(qurl.get("url"), str), qurl
    print("QQ 原唱增益:", len(qq_list), "条搜索结果；取链",
          (round(int(qurl.get("size") or 0) / 1048576, 2), "MB") if qurl.get("url") else "本轮风控降级")
    if qurl.get("url"):
        h = requests.get(BASE + "proxy", params={"url": qurl["url"]},
                         headers={"Range": "bytes=0-15"}, timeout=15, allow_redirects=True)
        assert h.status_code in (200, 206) and (h.content[:4] == b"fLaC"
               or int(h.headers.get("content-length", "0")) > 10_000_000), "FLAC 流式代理异常"

    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        page = await b.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_timeout(500)

        env = await page.evaluate("""() => ({
          desktop: window.__desktopMode === true,
          proxy: window.__desktopProxy('http://example.com/a.mp3'),
          sources: window.__wm.sourceList.map(s => s.name),
          ver: window.__wm.APP_VER
        })""")
        print("页面环境:", env)
        assert env["desktop"] and env["proxy"].startswith("/proxy?url="), "桌面注入未生效"
        assert "酷狗·原唱" in env["sources"] and "QQ·原唱母带" in env["sources"], "桌面源未注册"
        assert env["ver"] == "1.9.33"

        # 3) 前端真实搜索：应走酷狗源拿到单人原唱
        await page.click("#btnSearch")
        await page.fill("#searchInput", "周杰伦")
        await page.click("#btnDoSearch")
        await page.wait_for_timeout(6000)
        res = await page.evaluate("""() => Array.from(document.querySelectorAll('#searchRes .s-item'))
          .map(e => e.textContent).slice(0, 6)""")
        print("搜索结果前 6 条:", [x[:60] for x in res])
        assert res and any("周杰伦" in x for x in res), "前端搜索未出结果"

        # 4) 试听拒收在桌面版仍生效（酷狗声明时长 + 实际 30 秒）
        t = await page.evaluate("""() => {
          const w=window.__wm; const pl=w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'晴天',art:'周杰伦',kind:'online',url:'/proxy?url=test',
                          meta:{id:'HASH',duration:269,size:31633244,ext:'flac'}});
          const idx=pl.tracks.length-1; w.state.track=idx;
          return {hit:w.checkTrialClip(pl.tracks[idx],30,480000), urls:pl.tracks[idx].__trialUrls};
        }""")
        print("桌面版试听拒收:", t)
        assert t["hit"] is True, "桌面版试听判据未生效"

        await b.close()
    errs = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", errs)
    assert not errs
    print("✔ 桌面单文件版 MVP 验证通过")

asyncio.run(main())
