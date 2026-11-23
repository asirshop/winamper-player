"""节奏对比度探针（v2）：逐模式独立页面，测「鼓点帧 / 静止帧」的视觉幅度比。

v1 的相关度对采样相位太敏感，同一份代码两次跑能从 0.5 掉到 0.2。
这里改成按注入包络分组取中位数：env>=0.5 的帧 = 鼓点，env<=0.1 的帧 = 拍后余量，
对比度 = 鼓点中位数 / 静止中位数。数值越大，肉眼看到的"一下一下"越明显。

用法：
  python3 tools/probe_beat2.py <index.html> [模式...]
"""
import asyncio, json, os, shutil, socket, subprocess, sys, tempfile, time
from playwright.async_api import async_playwright

UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'

INJECT = r"""() => {
window.__beat = { bpm: 120, t0: performance.now()/1000 };
window.__sm = 0.35;
window.__env = function(t){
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
    let lumLeft=0, n=0, sy=0, sy2=0, sr=0, topN=0;
    for (let y=0;y<32;y++) for (let x=0;x<64;x++){
      const k=(y*64+x)*4, v=d[k]+d[k+1]+d[k+2];
      if (x < 22) lumLeft += v;
      if (v > 45 && y < 16) topN++;
      if (v > 45){
        n++; sy+=y; sy2+=y*y;
        const dx=x-32, dy=y-16; sr += Math.sqrt(dx*dx+dy*dy);
      }
    }
    const my = n ? sy/n : 0;
    const ysd = n ? Math.sqrt(Math.max(0, sy2/n - my*my)) : 0;
    return [lumLeft, ysd, n ? sr/n : 0, n, topN];
  }
  window.__wm.setSpMode(mode);
  await new Promise(r=>setTimeout(r,900));
  const series=[], t0=performance.now()/1000;
  while (performance.now()/1000 - t0 < 4.0){
    const t = performance.now()/1000;
    const m = metrics();
    series.push([m[0], m[1], m[2], m[3], window.__env(t)]);
    await new Promise(r=>requestAnimationFrame(r));
  }
  return series;
}"""

CHANNEL = {'neon': 3, 'fire': 4, 'silk': 1, 'ring': 2, 'star': 2}


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def med(a):
    a = sorted(a); return a[len(a)//2] if a else 0


def stats(series, col):
    peak = [s[col] for s in series if s[4] >= 0.5]
    rest = [s[col] for s in series if s[4] <= 0.10]
    mp, mr = med(peak), med(rest)
    return {'peak': round(mp, 1), 'rest': round(mr, 1),
            'contrast': round(mp / mr, 2) if mr else None,
            'n': len(peak), 'n2': len(rest)}


async def run(src_html, modes):
    tmp = tempfile.mkdtemp()
    shutil.copy(src_html, os.path.join(tmp, 'index.html'))
    port = free_port()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port)], cwd=tmp,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.1)
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/chromium',
                                    args=['--autoplay-policy=no-user-gesture-required', '--no-sandbox'])
        for m in modes:
            ctx = await b.new_context(user_agent=UA, viewport={'width': 412, 'height': 915},
                                      is_mobile=True, device_scale_factor=2, has_touch=True)
            pg = await ctx.new_page()
            await pg.goto('http://127.0.0.1:%d/index.html' % port, wait_until='load', timeout=45000)
            await pg.wait_for_timeout(1000)
            await pg.set_input_files('#fileMusic', '/tmp/test-tone.wav')
            await pg.wait_for_timeout(900)
            try:
                await pg.locator('.pl-item, .plist-item, .pl-row').first.click(timeout=2500)
            except Exception:
                pass
            await pg.evaluate("()=>{ try{ if(window.__wm && window.__wm.activeEl) window.__wm.activeEl.play(); }catch(e){} }")
            await pg.wait_for_timeout(1600)
            await pg.evaluate(INJECT)
            series = await pg.evaluate(SAMPLE, m)
            out[m] = stats(series, CHANNEL[m])
            print('%-5s 对比度=%s  (鼓点 %s / 静止 %s, 峰值帧 %d)' %
                  (m, out[m]['contrast'], out[m]['peak'], out[m]['rest'], out[m]['n']), flush=True)
            await ctx.close()
        await b.close()
    srv.terminate()
    shutil.rmtree(tmp, ignore_errors=True)
    return out


async def main():
    src = sys.argv[1]
    modes = sys.argv[2:] or ['neon', 'silk', 'ring', 'fire', 'star']
    print('样本:', os.path.basename(src))
    r = await run(src, modes)
    print('===JSON===')
    print(json.dumps(r, ensure_ascii=False))

asyncio.run(main())
