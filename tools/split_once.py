#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""一次性迁移脚本：把单文件 www/index.html 拆成 src/ 下的模块化源码。

只跑一次（v1.8.22 → v1.9.0 重构）。之后所有改动都在 src/ 里做，
用 tools/build.py 生成 www/index.html。重复跑会覆盖 src/，注意。
"""
import os
import json

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'src')

LINES = open(os.path.join(HERE, 'legacy-v1.8.22.html'), encoding='utf-8').read().split('\n')


def seg(a, b):
    """取 1-based 闭区间 [a, b] 的原始行。"""
    return '\n'.join(LINES[a - 1:b])


# (相对路径, 起始行, 结束行)
CSS = [
    ('css/01-base.css',       9,  107),   # 变量 / 配色体系 / 安全区
    ('css/02-layout.css',     108, 197),  # 标题栏 / 主体网格 / 折叠屏
    ('css/03-player.css',     198, 366),  # 显示屏 / 控制区 / 音效 / 按钮质感
    ('css/04-panels.css',     367, 603),  # 歌词 / 播放列表 / 搜索 / 其它
    ('css/05-modals.css',     604, 844),  # 档案弹窗 / 缓存 / 排行榜 / 反馈 / 均衡器
    ('css/06-responsive.css', 845, 1235), # 视图切换 / 窄屏 / 安全区 / 头像 / 横屏
]

JS = [
    ('js/00-native-bridge.js', 1809, 1837),  # Capacitor Preferences 镜像（独立 script）
    ('js/01-core.js',          1842, 1978),  # $ / clamp / esc / 时间格式化等纯工具
    ('js/02-state.js',         1979, 2118),  # 皮肤 / 用户档案 / 持久化 / 歌单模型
    ('js/03-audio.js',         2119, 2535),  # 音频元素 + WebAudio 图 + 频谱 + 静音守卫
    ('js/04-cache.js',         2536, 2820),  # IndexedDB：音频缓存 + 歌词
    ('js/05-playback.js',      2821, 3410),  # 播放控制 / 封面 / 锁屏 / 蓝牙
    ('js/06-online.js',        3411, 3949),  # 网络歌曲 blob 热切 / 让路 / 缓冲提示
    ('js/07-lyrics.js',        3950, 4155),  # 歌词渲染与滚动
    ('js/08-playlist-ui.js',   4156, 4730),  # 歌单 UI / 收藏 / 最近 / 撤销 / 长按菜单
    ('js/09-user.js',          4731, 5035),  # 用户档案 / 睡眠定时 / 均衡器
    ('js/10-update.js',        5036, 5633),  # 版本号 / 更新说明 / 检查更新
    ('js/11-profile.js',       5634, 6024),  # 缓存管理 / 头像 / 改名 / 全屏帮助 / 退出
    ('js/12-search.js',        6025, 6622),  # 在线搜索 / 接口候选池 / API 源面板 / 订阅
    ('js/13-responsive.js',    6623, 6828),  # 拖拽 / 横屏归位 / 视口兜底 / 安全区
    ('js/14-init.js',          6829, 6858),  # 初始化装配
    ('js/15-chart.js',         6859, 7127),  # 排行榜
    ('js/16-i18n.js',          7134, 7328),  # 多语言（独立 IIFE）
]

HEAD = seg(1, 7)          # DOCTYPE .. favicon
BODY = seg(1238, 1807)    # <body> .. 文件输入


def write(rel, text):
    p = os.path.join(SRC, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        # 统一补一个换行：段尾是空行时，join 结果只有一个 \n，必须再补一个
        # 才能让那个空行在物理上存在（否则拼接后会被下一段吃掉）。
        f.write(text + '\n')


for rel, a, b in CSS:
    write(rel, seg(a, b))
for rel, a, b in JS:
    write(rel, seg(a, b))

# ---- 骨架 ----
out = [HEAD, '<style>']
for rel, _, _ in CSS:
    out.append('/* @include %s */' % rel)
out.append('</style>')
out.append('</head>')
out.append(BODY)
out.append('<script>')
out.append('/* @include js/00-native-bridge.js */')
out.append('</script>')
out.append('<script>')
out.append('(function(){')
out.append('"use strict";')
for rel, _, _ in JS[1:-1]:
    out.append('/* @include %s */' % rel)
out.append('})();')
out.append('')
out.append('</script>')
out.append('')
out.append('')
out.append('<script>')
out.append('/* @include js/16-i18n.js */')
out.append('</script>')
out.append('</body>')
out.append('</html>')

open(os.path.join(SRC, 'index.html'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')

manifest = {
    'note': '构建顺序即数组顺序；新增模块请同时在 src/index.html 里放 @include 占位',
    'css': [r for r, _, _ in CSS],
    'js': [r for r, _, _ in JS],
}
json.dump(manifest, open(os.path.join(SRC, 'manifest.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=2)

print('✔ 拆分完成：%d 个 CSS 片段，%d 个 JS 片段' % (len(CSS), len(JS)))
for rel, a, b in CSS + JS:
    print('   %-26s %5d-%-5d %4d 行' % (rel, a, b, b - a + 1))
