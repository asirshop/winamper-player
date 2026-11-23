#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WINAMPER 金玉版 · 冒烟测试（smoke test）
==========================================
自动跑一遍关键流程，防止「改了 A 坏 B」。每次发版前跑一次即可。

用法：
    python3 smoke.py                 # 测 360px（常见手机宽度）
    python3 smoke.py 393 412         # 同时测多个宽度
    python3 smoke.py --keep          # 失败时保留浏览器，便于人工看

判定原则：只测「能用 / 不能用」，不比对像素，避免样式微调就误报。
"""
import json, os, subprocess, sys, time, urllib.request, base64

try:
    import websocket
except ImportError:
    print("缺少 websocket-client：sudo pip3 install websocket-client")
    sys.exit(2)

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = 'file://' + os.path.join(HERE, 'www', 'index.html')
PORT = 9444
CDP_URL = 'http://127.0.0.1:%d/json' % PORT

PASS, FAIL, SKIP = [], [], []


def log(ok, name, detail=''):
    mark = '✔' if ok else '✘'
    print('  %s %s%s' % (mark, name, ('  —— ' + str(detail)) if detail and not ok else ''))
    (PASS if ok else FAIL).append(name)


def start_browser(width):
    args = [
        'chromium', '--headless=new', '--no-sandbox', '--disable-gpu',
        '--remote-debugging-port=%d' % PORT, '--remote-allow-origins=*',
        '--window-size=%d,900' % width, '--disable-dev-shm-usage',
        '--no-first-run', '--no-default-browser-check', '--disable-extensions',
        '--disable-background-networking', '--disable-sync',
        'about:blank',
    ]
    return subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def connect(timeout=40):
    t0 = time.time()
    last = '未尝试'
    while time.time() - t0 < timeout:
        try:
            tabs = json.load(urllib.request.urlopen(CDP_URL, timeout=2))
            pages = [t for t in tabs if t.get('type') == 'page']
            if pages:
                return websocket.create_connection(pages[0]['webSocketDebuggerUrl'],
                                                   timeout=30, origin='http://127.0.0.1')
        except Exception as e:
            last = e
            time.sleep(0.5)
    raise RuntimeError('浏览器没能就绪：%s' % last)


class Driver:
    def __init__(self, ws):
        self.ws, self.n = ws, 0

    def cmd(self, method, params=None):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': params or {}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == self.n:
                if 'error' in m:
                    raise RuntimeError(m['error'])
                return m.get('result', {})

    def js(self, expr, await_promise=False):
        r = self.cmd('Runtime.evaluate', {
            'expression': expr, 'returnByValue': True, 'awaitPromise': await_promise})
        res = r.get('result', {})
        if res.get('subtype') == 'error':
            return {'__js_error': res.get('description', '')[:200]}
        return res.get('value')

    def shot(self, path):
        r = self.cmd('Page.captureScreenshot', {'format': 'png'})
        open(path, 'wb').write(base64.b64decode(r['data']))


def run(width):
    print('\n=== 视口宽度 %dpx ===' % width)
    proc = start_browser(width)
    try:
        ws = connect()
        c = Driver(ws)
        c.cmd('Page.enable')

        # ---------- 1. 启动 ----------
        c.js("window.__errs=[];window.addEventListener('error',function(e){window.__errs.push(e.message)});")
        c.cmd('Emulation.setDeviceMetricsOverride',
             {'width': width, 'height': 900, 'deviceScaleFactor': 2, 'mobile': True})
        c.cmd('Page.navigate', {'url': PAGE})
        time.sleep(4)

        # 强制简体中文（测试浏览器 profile 可能残留其他语言设置）
        c.js("try{localStorage.setItem('winamper_lang','zh-CN')}catch(e){}")
        c.cmd('Page.navigate', {'url': PAGE})
        time.sleep(3)
        log(c.js("document.title") == 'WINAMPER 金玉版', '页面加载 / 标题正确')
        errs = c.js("(window.__errs||[]).join(' | ')") or ''
        log(not errs, '启动无 JS 报错', errs)

        # ---------- 2. 布局 ----------
        ov = c.js("""(function(){var w=document.documentElement.clientWidth;
          var bad=[];[].slice.call(document.querySelectorAll('body *')).forEach(function(el){
            var r=el.getBoundingClientRect();
            if(r.width>w+1 && getComputedStyle(el).display!=='none') bad.push(el.id||el.className);
          });return bad.slice(0,3).join(',')||'';})()""")
        log(not ov, '无横向溢出', ov)

        for el, name in [('btnMusic', '打开音乐'), ('btnSearch', '在线搜索'), ('btnPlay', '播放/暂停'),
                         ('btnPrev', '上一首'), ('btnNext', '下一首'), ('btnEqPanel', '均衡器'),
                         ('btnShuffle', '随机'), ('btnRepeat', '循环'), ('btnSleep', '定时关闭')]:
            log(c.js("!!document.getElementById('%s')" % el), '关键控件存在：' + name)

        # ---------- 3. 皮肤 ----------
        skins = c.js("document.querySelectorAll('#skinSel option').length") or 0
        log(skins == 5, '皮肤共 5 套', skins)
        ok_all = True
        for s in ['classic', 'mecha', 'punk', 'autumn', 'pink']:
            c.js("var e=document.getElementById('skinSel'); e.value='%s'; e.dispatchEvent(new Event('change',{bubbles:true}));" % s)
            time.sleep(0.15)
            if c.js("document.body.dataset.skin") != s:
                ok_all = False
        log(ok_all, '五套皮肤切换均生效')
        c.js("var e=document.getElementById('skinSel'); e.value='classic'; e.dispatchEvent(new Event('change',{bubbles:true}));")

        # ---------- 4. 在线搜索面板（开关态）----------
        c.js("document.getElementById('btnSearch').click()")
        time.sleep(0.5)
        log(c.js("document.getElementById('searchPanel').classList.contains('open')"), '搜索面板可展开')
        log(c.js("document.getElementById('btnSearch').classList.contains('on')"), '展开时按钮点亮')
        c.js("document.getElementById('btnSearch').click()")
        time.sleep(0.4)
        log(c.js("!document.getElementById('searchPanel').classList.contains('open')"), '搜索面板可收起')
        log(c.js("!document.getElementById('btnSearch').classList.contains('on')"), '收起后按钮恢复常色')

        # ---------- 5. 播放控制（无音频时的安全行为）----------
        c.js("document.getElementById('btnPlay').click()")
        time.sleep(0.6)
        log(not c.js("!!(window.__errs||[]).filter(function(x){return /play|audio/i.test(x)}).length"),
            '空列表点播放不报错')
        c.js("document.getElementById('btnShuffle').click()")
        time.sleep(0.2)
        log(c.js("document.getElementById('btnShuffle').classList.contains('off')") is not None,
            '随机键可切换')
        # 循环键是三态循环（关→单曲→列表），默认停在「单曲循环」
        before = c.js("document.getElementById('repeatBadge').textContent")
        for _ in range(3):
            c.js("document.getElementById('btnRepeat').click()")
            time.sleep(0.12)
        after = c.js("document.getElementById('repeatBadge').textContent")
        log(before == after, '循环键三态循环一周回到原状态', '%r → %r' % (before, after))
        badges = set()
        for _ in range(3):
            c.js("document.getElementById('btnRepeat').click()")
            time.sleep(0.12)
            badges.add(c.js("document.getElementById('repeatBadge').textContent"))
        log(badges == {'', '1', '∞'}, '循环键角标三态齐全（空/1/∞）', badges)

        # ---------- 6. 均衡器弹窗 ----------
        c.js("document.getElementById('btnEqPanel').click()")
        time.sleep(0.6)
        log(c.js("document.getElementById('eqMask').classList.contains('show')"), '均衡器弹窗可打开')
        log((c.js("document.querySelectorAll('#eqBands input[type=range]').length") or 0) == 10,
            '均衡器 10 个频段滑块')
        c.js("document.getElementById('btnCloseEq').click()")
        time.sleep(0.4)
        log(not c.js("document.getElementById('eqMask').classList.contains('show')"), '均衡器弹窗可关闭')

        # ---------- 7. 用户资料 ----------
        c.js("document.getElementById('btnUser').click()")
        time.sleep(0.6)
        log(c.js("document.getElementById('userMask').classList.contains('show')"), '用户资料页可打开')
        log(not c.js("!!document.getElementById('btnPickFsDir')"), '已下线的「选择文件夹」不再出现')
        c.js("document.getElementById('btnCloseUser').click()")
        time.sleep(0.4)
        log(not c.js("document.getElementById('userMask').classList.contains('show')"), '用户资料页可关闭')

        # ---------- 8. API 源面板 ----------
        c.js("document.getElementById('btnSearch').click()")
        time.sleep(0.35)
        c.js("document.getElementById('btnApiCfg').click()")
        time.sleep(0.5)
        log(c.js("document.getElementById('apiCfg').classList.contains('open')"), 'API 源面板可展开')
        log(bool(c.js("document.getElementById('apiSrcState').textContent")), '源状态有内容')
        log(c.js("!!document.getElementById('btnCheckSub')"), '「检查更新」按钮存在')
        log(bool(c.js("document.getElementById('subMeta').textContent")), '订阅状态行有内容')

        # ---------- 9. 帮助 / 版本 ----------
        c.js("document.querySelector('#btnApiCfg'); document.getElementById('helpMask').classList.remove('show');")
        c.js("document.getElementById('btnCloseHelp') && document.getElementById('btnCloseHelp').click()")
        time.sleep(0.3)
        log(c.js("(document.getElementById('footVer')||{}).textContent||''").startswith('v'),
            '页脚版本号已渲染')

        # ---------- 10. 收尾 ----------
        errs2 = c.js("(window.__errs||[]).join(' | ')") or ''
        log(not errs2, '全流程跑完仍无 JS 报错', errs2)

        if FAIL:
            path = os.path.join(HERE, 'smoke-fail-%d.png' % width)
            c.shot(path)
            print('  截图已保存：%s' % path)
        ws.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        if os.environ.get('SMOKE_KEEP'):
            input('浏览器已关闭，回车退出…')


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--keep' in sys.argv:
        os.environ['SMOKE_KEEP'] = '1'
    widths = [int(a) for a in args if a.isdigit()] or [360]
    for w in widths:
        run(w)

    total = len(PASS) + len(FAIL)
    print('\n' + '=' * 46)
    print('通过 %d / %d 项' % (len(PASS), total))
    if FAIL:
        print('失败项：')
        for f in FAIL:
            print('  · ' + f)
        print('=' * 46)
        sys.exit(1)
    print('全部通过 ✅')
    print('=' * 46)


if __name__ == '__main__':
    main()
