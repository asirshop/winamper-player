# WINAMPER 金玉版 (WINAMPER Gold)

<p align="center"><img src=".github/social-preview.png" alt="WINAMPER Gold — lightweight single-file music player" width="720"></p>

**A lightweight, single-file music player for the web and Android.**
Local playback + online search, 10-band EQ, 5 spectrum visualizers, 3 languages — in a 4.0 MB APK or a single 470 KB HTML file.

[**下载官网 / 宣传页**](https://siwey.gitee.io/winamper-player/home.html) · [中文说明](#中文说明) · [繁體中文](#繁體中文說明) · **English**

---

## Highlights

| | |
|---|---|
| **One file, no install** | The whole player is a single `index.html` (~470 KB). Open it in any browser — no server, no build step, no dependencies. |
| **Tiny Android app** | 4.0 MB APK, `minSdk 22` (Android 5.1+). Runs on old phones, car head units, TV boxes and tablets. |
| **Local + online** | Play local MP3 / FLAC / WAV / M4A / OGG with embedded cover art and lyrics, or search public music APIs. |
| **10-band equalizer** | Professional EQ with a live frequency-response curve, preamp with auto headroom, and 13 presets. |
| **5 spectrum modes** | Neon / Aurora / Ring / Flame / Stardust — GPU-cheap rendering that stays smooth even on low-end devices. |
| **Truly international** | Simplified Chinese, Traditional Chinese and English, fully translated. No account, no tracking, no ads. |
| **Private by design** | All data (users, playlists, settings) stays on your device. Nothing is uploaded. |

<p align="center">
  <img src="assets/spec-neon.png" width="31%" alt="Neon spectrum">
  <img src="assets/spec-silk.png" width="31%" alt="Aurora spectrum">
  <img src="assets/spec-star.png" width="31%" alt="Stardust spectrum">
</p>
<p align="center"><sub>The five visualizers are driven by real analysed audio — Neon · Aurora · Stardust shown above</sub></p>

## Use it in your browser (no install)

Open the hosted page (or double-click the downloaded `index.html`) and start playing immediately:

**https://siwey.gitee.io/winamper-player/**  （仓库开启 Gitee Pages 后可用；未开启时请先下载 `index.html` 本地双击运行）

Works on Windows, macOS, Linux, Android, iOS/iPadOS, and most smart-TV / car browsers.

> On iOS, add the page to your Home Screen for a full-screen, app-like experience.

## Download the Android APK

Grab the latest build from the [Releases](https://gitee.com/siwey/winamper-player/releases) page, or download `WINAMPER-金玉版-v1.9.16-debug.apk` directly from the repository.

- Requires Android 5.1 (API 22) or newer
- Allow "install from unknown sources" when prompted
- Internet permission is only used for online search, lyrics and cover lookup

## Features in detail

- **Playlist management** — multi-user profiles, per-user playlists, import/export, paging, long-press row menu with 6-second undo
- **Lyrics** — online lyric matching with keyword editing, `.lrc` file loading, auto-scroll, full-screen lyrics with a draggable timeline
- **Spectrum** — double-click the visualizer for a full-screen view showing the current and next lyric line
- **Online sources** — automatic source probing and failover, custom API endpoints, and a JSON subscription feed so you can host your own source list
- **Backups** — export/import all data as JSON, including local music embedded in the backup
- **Responsive** — hand-tuned layout for portrait phones, landscape phones, tablets and TV resolutions from 320 px to 1280 px+

## Building the Android app

```bash
python3 tools/build.py          # rebuild www/index.html from src/
npm install
npx cap sync android
cd android && ./gradlew assembleDebug
```

The APK is produced at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Project layout

```
index.html               # The entire player (single file, built from src/)
src/                     # Modular source (CSS + JS, merged by tools/build.py)
www/index.html           # Build output — identical to root index.html
android/                 # Capacitor Android project (native plugins for playback/service)
tools/                   # Build and verification scripts
assets/                  # Screenshots used in this README
docs/home.html           # Promo / download landing page
charts.json              # Bundled music-chart snapshot
```

## Third-party services

Online search relies on **public, community-run music APIs**. These are not operated by this project, may rate-limit or go offline without notice, and playback URLs can expire. The player probes each source and automatically falls back to the next working one. You can add your own endpoints or a subscription feed in **API Sources**.

Please respect the copyright laws of your country when using online search.

## License

The player code is released under the **GNU Affero General Public License v3.0 (AGPL-3.0)**.

In plain words:

- ✅ **Use it, study it, modify it** — for yourself, your family, your own devices, freely.
- ✅ **Share it** — you may redistribute it, but modified versions must also be released under AGPL-3.0 with source available.
- ✅ **Run it as a service** — if you let others use your modified version over a network, you must offer them the source.
- ❌ **Closed-source rebranding is not allowed** — you may not take this code, change the name/icon and ship a closed-source product.
- ❌ **Commercial resale as a closed product is not allowed.**

The name **WINAMPER / 金玉版 / Siwey** and the app icon are not covered by the code license; please do not use them for derivative builds.

Music, lyrics and cover art retrieved from third-party sources remain the property of their respective owners.

---

## 中文说明

**单文件、免安装的轻量音乐播放器**，网页版与安卓版共用同一份代码。

### 三种用法

- **官网主页**：<https://siwey.gitee.io/winamper-player/home.html> —— 功能展示、五种频谱实拍与全部下载入口（需先开启 Gitee Pages）。
- **直接下载网页版**：<https://gitee.com/siwey/winamper-player/raw/main/index.html> —— 下载后双击即可离线运行。
- **网页版（免安装）**：浏览器打开 <https://siwey.gitee.io/winamper-player/> 即可使用，电脑、手机、平板、电视、车机浏览器都能跑。
- **安卓版**：到 [Releases](https://gitee.com/siwey/winamper-player/releases) 下载 APK，4.0 MB，支持 Android 5.1 及以上；也可直接下载仓库中的 `WINAMPER-金玉版-v1.9.16-debug.apk`。

### 主要功能

- 本地播放 MP3 / FLAC / WAV / M4A / OGG，自动读取内嵌封面与歌词
- 在线搜索、在线歌词匹配、自动换源、自定义接口与订阅清单
- 10 段专业均衡器（实时频响曲线、前级增益、13 个预设）
- 5 种频谱（霓虹 / 极光 / 星环 / 烈焰 / 星粒），低端机也不掉帧
- 多用户、歌单导入导出、数据备份、歌词全屏与拖动定位
- 简体中文 / 繁体中文 / English 三语，免登录、无广告、数据全部保存在本机

### 隐私

所有用户、歌单与设置都只保存在本机，不上传任何服务器。

---

## 繁體中文說明

**單檔案、免安裝的輕量音樂播放器**，網頁版與安卓版共用同一份程式碼。

- **網頁版**：以瀏覽器開啟 <https://siwey.gitee.io/winamper-player/> 即可使用。
- **安卓版**：於 [Releases](https://gitee.com/siwey/winamper-player/releases) 下載 APK，支援 Android 5.1 以上。

支援本機播放 MP3 / FLAC / WAV / M4A / OGG、線上搜尋與歌詞比對、10 段等化器、5 種頻譜、多使用者歌單，以及簡繁英三語介面。所有資料僅儲存於本機，不須註冊、無廣告。

---

## 源码说明 / Source notes

- 网页版单文件由 `src/` 下的模块化源码经 `python3 tools/build.py` 拼合而成，产物与 `index.html` 逐字节一致。
- 安卓版使用 Capacitor，原生层包含音乐后台服务、蓝牙控制权、本地 HTTP 与更新检查插件。签名密钥未随源码发布，请自行生成。
- 榜单数据 `charts.json` 为快照，应用内支持自定义接口与订阅源。
