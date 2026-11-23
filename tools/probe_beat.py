"""频谱节奏响应量化：注入 120bpm 低频脉冲，逐模式测「跟随度 / 峰位延迟 / 动态范围」。

不改产品代码：覆盖 AnalyserNode 原型方法，让页面拿到受控数据；同时按平滑系数
模拟 analyser 的一阶平滑（0.82 = v1.9.9 旧值，0.35 = v1.9.10 新值）。

每种模式用最贴切的几何量衡量（亮度总和会被静态部分稀释）：
  neon / fire → 左侧 1/3 亮度（低频柱所在的区域）
  silk        → 非黑像素的纵向标准差（光带摆幅）
  ring / star → 非黑像素到画面中心的平均距离（辐条伸展 / 星尘外扩）
"""
import asyncio, json, os, socket, subprocess, sys, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW = os.path.join(HERE, 'www')


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


PORT = free_port()
URL = 'http://127.0.0.1:%d/index.html' % PORT
UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'

INJECT = r"""() => {
window.__beat = { bpm: 120, t0: performance.now()/1000 };
window.__sm = window.__sm || 0;
window.__env = function(t){                /* 理论包络：每 0.5s 一次，前 0.10s 强 */
  const per = 60/window.__beat.bpm, ph = (t - window.__beat.t0) % per;
  return ph < 0.10 ? 1.0 - ph/0.10 : Math.max(0, (0.30 - (ph-0.10)) / 0.30) * 0.35;
};
window.__rawF = new Float32Array(128);
window.__rawW = new Float32Array(512);
AnalyserNode.prototype.getByteFrequencyData = function(arr){
  const t = performance.now()/1000, e = window.__env(t);
  for (let i=0;i<arr.length;i++){
    const base = i < 8 ? 70 : (i < 40 ? 55 : 30);
    const low = i < 8 ? (1 - i/10) : 0.06;
    const raw = Math.min(255, base + e*165*low + 6*Math.sin(t*9+i));
    window.__rawF[i] = window.__rawF[i]*window.__sm + raw*(1-window.__sm);
    arr[i] = Math.round(window.__rawF[i]);
  }
  return arr;
};
AnalyserNode.prototype.getByteTimeDomainData = function(arr){
  const t = performance.now()/1000, e = window.__env(t);
  for (let i=0;i<arr.length;i++){
    const s = i/arr.length;
    const raw = 128 + (Math.sin(s*Math.PI*6 + t*4)*0.55 + Math.sin(s*Math.PI*15 - t*6)*0.25) * (10 + e*105);
    window.__rawW[i] = window.__rawW[i]*window.__sm + raw*(1-window.__sm);
    arr[i] = Math.round(window.__rawW[i]);
  }
  return arr;
};
}
"""

SAMPLE = r"""async (mode) => {
  const c = document.getElementById('eqCanvas');
  const sm = document.createElement('canvas'); sm.width = 64; sm.height = 32;
  const sg = sm.getContext('2d');
  function metrics(){
    sg.clearRect(0,0,64,32); sg.drawImage(c,0,0,64,32);
    const d = sg.getImageData(0,0,64,32).data;
    let lumLeft=0, n=0, sy=0, sy2=0, sr=0;
    for (let y=0;y<32;y++) for (let x=0;x<64;x++){
      const k=(y*64+x)*4, v=d[k]+d[k+1]+d[k+2];
      if (x < 22) lumLeft += v;
      if (v > 45){
        n++; sy+=y; sy2+=y*y;
        const dx=x-32, dy=y-16; sr += Math.sqrt(dx*dx+dy*dy);
      }
    }
    const my = n ? sy/n : 0;
    const ysd = n ? Math.sqrt(Math.max(0, sy2/n - my*my)) : 0;
    return [lumLeft, ysd, n ? sr/n : 0, n];
  }
  window.__wm.setSpMode(mode);
  await new Promise(r=>setTimeout(r,700));
  const series = [], t0 = performance.now()/1000;
  for (let k=0;k<150;k++){
    const t = performance.now()/1000;
    const m = metrics();
    series.push([+(t-t0).toFixed(3), m[0], m[1], m[2], m[3], +window.__env(t).toFixed(3)]);
    await new Promise(r=>requestAnimationFrame(r));
    await new Promise(r=>setTimeout(r,14));
  }
  return series;
}"""

# 每个模式用哪一列（1=左区亮度, 2=纵向标准差, 3=中心距, 4=点亮像素数）
CHANNEL = {'neon': 4, 'fire': 4, 'silk': 2, 'ring': 3, 'star': 3}


def analyze(series, col):
    n = len(series)
    ys = [s[col] for s in series]; es = [s[5] for s in series]; ts = [s[0] for s in series]
    my = sum(ys)/n; me = sum(es)/n
    num = sum((ys[i]-my)*(es[i]-me) for i in range(n))
    dy = sum((y-my)**2 for y in ys) ** 0.5
    de = sum((e-me)**2 for e in es) ** 0.5
    corr = num/(dy*de) if dy > 0 and de > 0 else 0
    lags = []
    for i in range(1, n-1):
        if es[i] > 0.85 and es[i-1] <= es[i]:
            best, bi = -1, i
            for j in range(i, min(n, i+20)):
                if ys[j] > best: best, bi = ys[j], j
            lags.append(ts[bi]-ts[i])
    lag = round(sum(lags)/len(lags)*1000) if lags else None
    dyn = round((max(ys)-min(ys))/max(1, max(ys))*100)
    return {'r': round(corr, 2), 'lag': lag, 'dyn': dyn}


async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)],
                           cwd=WWW, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    result = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/chromium',
                                    args=['--autoplay-policy=no-user-gesture-required', '--no-sandbox'])
        ctx = await b.new_context(user_agent=UA, viewport={'width': 412, 'height': 915},
                                  is_mobile=True, device_scale_factor=2, has_touch=True)
        pg = await ctx.new_page()
        await pg.goto(URL, wait_until='load', timeout=45000)
        await pg.wait_for_timeout(1200)
        # 用本地音频建立播放态（actx/analyser 才会就绪），不依赖在线接口
        await pg.set_input_files('#fileMusic', '/tmp/test-tone.wav')
        await pg.wait_for_timeout(1200)
        try:
            await pg.locator('.pl-item, .plist-item, .pl-row').first.click(timeout=3000)
        except Exception:
            pass
        await pg.evaluate("()=>{ try{ if(window.__wm && window.__wm.activeEl) window.__wm.activeEl.play(); }catch(e){} }")
        await pg.wait_for_timeout(2500)
        st = await pg.evaluate("()=>({playing:!!window.__wm.activeEl&&!window.__wm.activeEl.paused,actx:!!window.__wm.actx})")
        print('环境:', json.dumps(st, ensure_ascii=False))

        for sm in (0.82, 0.35):
            await pg.evaluate('(v)=>{ window.__sm = v; }', sm)
            await pg.evaluate(INJECT)
            rows = {}
            for m in ['neon', 'silk', 'ring', 'fire', 'star']:
                series = await pg.evaluate(SAMPLE, m)
                r = analyze(series, CHANNEL[m])
                rows[m] = r
                print('sm=%.2f  %-5s  r=%s  lag=%sms  dyn=%s%%' % (sm, m, r['r'], r['lag'], r['dyn']))
            result['sm=%s' % sm] = rows
        await b.close()
    srv.terminate()
    print('===JSON===')
    print(json.dumps(result, ensure_ascii=False))


asyncio.run(main())
