# -*- coding: utf-8 -*-
"""验证 v1.9.29「自动换源搜索」真正 12345 轮转：每个源都轮到，含 lx(星海)。
   用注入的 mock 依赖，精确控制每个源能否搜索，避免真实网络不稳定。"""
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

        # 构造 3 个源：清羽(可搜)、祈杰(搜不到)、星海(lx，仅取链)
        setup = """
        () => {
          window.__cursorLog=[];
          window.__mockOrder=[
            {id:'s1',name:'清羽',kind:'meting2',alive:true},
            {id:'s2',name:'祈杰',kind:'meting2',alive:true},
            {id:'lx',name:'星海音乐源',kind:'lx',alive:true}
          ];
          window.__mockSearch = async (s,kw) => {
            if(s.name==='清羽') return [{name:'晴天',art:'周杰伦',url:'http://qy/1.mp3',meta:{id:'111'}}];
            return [];  // 祈杰、lx 都搜不到
          };
          window.__mockLxResolve = async (t,want) => {
            window.__lxCalled=(window.__lxCalled||0)+1;
            return {url:'http://star-sea/real.mp3'};
          };
        }
        """
        await page.evaluate(setup)

        # 连续调 6 次，记录每次的 cursor 和返回的 src
        run = """
        async () => {
          const out=[];
          const deps={
            order:window.__mockOrder,
            srcSearch:window.__mockSearch,
            lxResolve:window.__mockLxResolve,
            effQuality:()=> '320k',
            setCurSrc:()=>{},
            hasLx:true, lxName:'星海音乐源'
          };
          for(let i=0;i<6;i++){
            const r=await window.__wm.searchAllRotated('周杰伦',deps);
            out.push({cursor:window.__wm.autoSrcCursor, src:r?r.src:null,
                      url:r&&r.list&&r.list[0]?r.list[0].url:null,
                      n:r&&r.list?r.list.length:0});
          }
          return {out, lxCalled:window.__lxCalled||0};
        }
        """
        res=await page.evaluate(run)
        print("=== 6 次轮转结果 ===")
        for i,x in enumerate(res['out']):
            print(f"  第{i+1}次: cursor={x['cursor']} src={x['src']} 首链={x['url']}")
        print("lx 取链调用次数 =",res['lxCalled'])

        cursors=[x['cursor'] for x in res['out']]
        srcs=[x['src'] for x in res['out']]
        # 断言 1：游标严格 0→1→2→0→1→2 循环
        assert cursors==[0,1,2,0,1,2], f"游标未按 123 循环：{cursors}"
        # 断言 2：星海被轮到（第3、6次），且结果标成星海、用 lx 取链
        assert srcs[2]=='星海音乐源' and srcs[5]=='星海音乐源', f"lx 源未被轮到或标签错：{srcs}"
        assert 'star-sea' in (res['out'][2]['url'] or ''), "轮到 lx 时未用星海取链"
        assert res['lxCalled']>=2, "lx 取链函数未被调用"
        # 断言 3：清羽被轮到时用清羽自己的链
        assert 'qy' in (res['out'][0]['url'] or ''), "清羽轮次未用清羽链"
        await b.close()
    errs=[e for e in errors if 'favicon' not in e.lower()]
    print("\npageerrors =",errs)
    assert not errs
    print("\n✔ 12345 轮转验证通过：星海确实被轮到并用它取链")

asyncio.run(main())
