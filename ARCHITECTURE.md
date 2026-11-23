# 源码结构与构建

v1.9.0 起，`www/index.html` **不再是手写文件**，而是构建产物。
真正的源码在 `src/`。

## 为什么要这么拆

原来所有东西都在一个 7300 行的 `index.html` 里：改一个播放逻辑要全文搜，
改 CSS 要在 1200 行样式里翻，而且改错一处（少个括号）整页白屏、没有任何提示。

但这套代码有三个硬约束，决定了**不能**用常规的 ES modules 拆分：

1. **所有 JS 共享同一个 IIFE 闭包**——`state`、`audio`、`audioO`、`actx`、`sourceO`
   等几十个变量是空调用的。拆成独立模块会瞬间全部 `undefined`。
2. **网页版要支持离线双击运行**——`file://` 协议下 `<script type="module">` 会被 CORS 直接拦掉，
   而「下载这个播放器文件 → 双击就能用」是产品的一个卖点。
3. **分发渠道都是单文件**——APK 的 asset、GitHub Pages、导出的离线 html、更新下载。

所以采用的方案是：**源码按职责分文件，构建时按顺序拼回单文件**。
产物与拆分前逐字节一致（`md5sum` 可验证），运行时行为零变化。

## 目录

```
src/
  index.html          # 骨架：只放 HTML 结构和 /* @include 路径 */ 占位
  manifest.json       # 构建顺序清单（新增模块要同时改这里和骨架）
  css/
    01-base.css       # 变量、5 套配色、安全区
    02-layout.css     # 标题栏、主体网格、折叠屏
    03-player.css     # 显示屏、控制区、音效、按钮质感
    04-panels.css     # 歌词、播放列表、搜索
    05-modals.css     # 档案弹窗、缓存、排行榜、反馈、均衡器
    06-responsive.css # 窄屏、安全区、头像裁剪、横屏自适应
  js/
    00-native-bridge.js  # Capacitor Preferences 镜像（独立 script）
    01-core.js           # $ / clamp / esc / 格式化等纯工具
    02-state.js          # 皮肤、用户档案、持久化、歌单模型
    03-audio.js          # 音频元素 + WebAudio 图 + 频谱 + 静音守卫
    04-cache.js          # IndexedDB：音频缓存 + 歌词
    05-playback.js       # 播放控制、封面、锁屏、蓝牙
    06-online.js         # 网络歌曲：音频元素分家（网络流 audioB / blob audioO）、blob 热切、缓存让路
    06a-watch.js         # 播放健康巡检：状态栏如实报进度、起播门、blob 停顿看门狗
    07-lyrics.js         # 歌词渲染与滚动
    08-playlist-ui.js    # 歌单 UI、收藏、最近、撤销、长按菜单
    09-user.js           # 用户档案、睡眠定时、均衡器
    10-update.js         # 版本号、更新说明、检查更新
    11-profile.js        # 缓存管理、头像、改名、全屏、退出
    12-search.js         # 在线搜索、接口候选池、API 源、订阅
    13-responsive.js     # 拖拽、横屏归位、视口兜底
    14-init.js           # 初始化装配
    15-chart.js          # 排行榜
    16-i18n.js           # 多语言（独立 IIFE）
tools/
  build.py             # 构建：src → www/index.html（带语法检查）
  split_once.py        # 一次性迁移脚本（已完成使命，留作记录）
  legacy-v1.8.22.html  # 重构前的单文件快照（等价性对照用）
```

## 日常操作

```bash
python3 tools/build.py           # 改完 src 后构建
python3 tools/build.py --check   # 只校验不落盘
python3 tools/build.py --mark    # 构建时插入模块分隔注释（调试用）

python3 test_arch.py             # 架构守卫：结构/构建可复现/语法/唯一真相源
python3 smoke.py                 # 功能冒烟
python3 release.py 1.9.0 --beta  # 发版（会自动先构建）
```

## 三条纪律

1. **只改 `src/`，不要直接改 `www/index.html`**——它是产物，下次构建就被覆盖。
   `test_arch.py` 会比对 md5，手改过会直接报错。
2. **单个模块不超过 650 行**。超了就说明该拆了，别让它再长成巨型文件。
3. **不要引入 `type="module"` / `import`**。原因见上文第 2 条，会打断离线运行。

## 等价性怎么证明

```bash
python3 tools/build.py
diff tools/legacy-v1.8.22.html www/index.html   # v1.9.0-beta1 时输出为空
```

重构只搬了文件，没动任何一个字符。后续功能改动从这个基线往上走。
