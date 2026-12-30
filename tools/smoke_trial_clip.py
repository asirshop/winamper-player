# -*- coding: utf-8 -*-
"""v1.9.32 试听片段识别与拒收回归测试。"""
import asyncio
from playwright.async_api import async_playwright

HTML = "file:///workspace/WINAMPER金玉版播放器-v1.9.32.html"

async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        page = await b.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        # 离线可控：拦截外部请求，避免测试依赖外网稳定性
        await page.route("**/*", lambda route: route.abort()
                         if route.request.url.startswith("http") else route.continue_())
        await page.goto(HTML, wait_until="domcontentloaded")
        await page.wait_for_timeout(400)

        # 1) 纯函数试听判据（LenoMusic 判据 + 网页端实际时长判据）
        cases = await page.evaluate("""() => {
          const d = window.__wm.trialClipDecision;
          return {
            normalMp3:    d({declaredDur:240, actualDur:240, bytes:4000000, ext:'mp3', online:true}).trial,
            clip30BySize: d({declaredDur:240, actualDur:0,   bytes:480000,  ext:'mp3', online:true}).trial,
            clip30Hq:     d({declaredDur:300, actualDur:0,   bytes:1200000, ext:'mp3', online:true}).trial,
            short40:      d({declaredDur:0,   actualDur:40,  bytes:500000,  ext:'mp3', online:true}).trial,
            unknownDur:   d({declaredDur:0,   actualDur:0,   bytes:300000,  ext:'mp3', online:true}).trial,
            normalFlac:   d({declaredDur:240, actualDur:240, bytes:30000000,ext:'flac',online:true}).trial,
            flacClip:     d({declaredDur:240, actualDur:0,   bytes:1900000, ext:'flac',online:true}).trial,
            preview30:    d({declaredDur:0,   actualDur:30,  bytes:480000,  ext:'mp3', online:true}).trial,
            vip6:         d({declaredDur:0,   actualDur:6,   bytes:96000,   ext:'mp3', online:true}).trial,
            localShort:   d({declaredDur:0,   actualDur:30,  bytes:480000,  ext:'mp3', online:false}).trial
          };
        }""")
        print("判据用例:", cases)
        expect = {
            "normalMp3": False, "clip30BySize": True, "clip30Hq": True,
            "short40": False, "unknownDur": False, "normalFlac": False,
            "flacClip": True, "preview30": True, "vip6": True, "localShort": False
        }
        assert cases == expect, "试听判据与预期不符"

        # 2) checkTrialClip：30 秒预览命中、记入拒收链、同一链只判一次
        r = await page.evaluate("""() => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'测试试听歌', art:'某歌手', kind:'online',
                          url:'https://cdn.example/trial30.mp3', meta:{id:'TRIAL_ID'}});
          const idx = pl.tracks.length - 1;
          const tr = pl.tracks[idx];
          w.state.track = idx;
          const first = w.checkTrialClip(tr, 30.0, 480000);
          const second = w.checkTrialClip(tr, 30.0, 480000);
          return {first, second, trialUrls: tr.__trialUrls, checked: tr.__trialCheckedUrl};
        }""")
        print("checkTrialClip:", r)
        assert r["first"] is True and r["second"] is False, "命中或去重异常"
        assert r["trialUrls"] == ["https://cdn.example/trial30.mp3"], "未记录拒收链"
        assert r["checked"] == "https://cdn.example/trial30.mp3"

        # 3) 正常时长不触发拒收
        r2 = await page.evaluate("""() => {
          const w = window.__wm;
          const pl = w.plistsRaw[w.state.pl];
          pl.tracks.push({name:'测试完整歌', art:'某歌手', kind:'online',
                          url:'https://cdn.example/full.mp3', meta:{id:'FULL_ID'}});
          const idx = pl.tracks.length - 1;
          const tr = pl.tracks[idx];
          w.state.track = idx;
          return {hit:w.checkTrialClip(tr, 245, 4000000), urls:tr.__trialUrls||[]};
        }""")
        print("正常曲:", r2)
        assert r2["hit"] is False and r2["urls"] == []

        # 4) 拒收上限与防循环：连续调用自动换源（离线，会在轮转上限处收手）
        r3 = await page.evaluate("""async () => {
          const w = window.__wm;
          const idx = w.state.track;
          const tr = w.plistsRaw[w.state.pl].tracks[idx];
          tr.__relinkCount = w.TRIAL_RELINK_MAX;
          await w.autoRelinkOnError(idx, 'trial');
          return {count:tr.__relinkCount, max:w.TRIAL_RELINK_MAX};
        }""")
        print("防循环上限:", r3)
        assert r3["max"] == 5 and r3["count"] == 5

        # 5) HEAD 探体积在断网时静默返回 0（不抛错、不阻塞）
        head = await page.evaluate("() => window.__wm.probeHeadBytes('https://cdn.example/x.mp3', 300)")
        print("HEAD 离线值:", head)
        assert head == 0

        await b.close()
    errs = [e for e in errors if "favicon" not in e.lower()]
    print("pageerrors =", errs)
    assert not errs
    print("✔ v1.9.32 试听片段识别与拒收回归全部通过")

asyncio.run(main())
