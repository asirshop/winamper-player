# Gitee 账户与发布资料

> 个人资料沉淀 · 整理时间：2026-12-05 · 仅自己可见
> 用途：做其他项目时查阅复用。本文档不含任何登录密码、访问令牌等凭据。

## 一、账户基本信息

| 项目 | 内容 |
|---|---|
| 用户名（login） | `siwey` |
| 昵称 | Siwey |
| 用户 ID | 17904991 |
| 主页 | https://gitee.com/siwey |
| 签名 | 互联网自由之光照耀你我 |
| 注册时间 | 2026-11-23 |
| 公开仓库数 | 3 |
| 粉丝 / 关注 | 0 / 0 |

## 二、仓库清单

| 仓库 | 说明 | 默认分支 | 协议 |
|---|---|---|---|
| [winamper-player](https://gitee.com/siwey/winamper-player) | WINAMPER 金玉版：单文件轻量音乐播放器，网页版+安卓版。本地播放、在线搜索、10 段均衡器、5 种频谱、三语，无广告无联网上传。 | `main` | AGPL-3.0 |
| [barcode-scanner](https://gitee.com/siwey/barcode-scanner) | 开源扫码识别 App：摄像头/USB 扫描枪双模式、连续/单次扫码、历史记录与 CSV 导出、重码报警、无广告无联网、纯本地识别 | `master` | — |
| [lightweight](https://gitee.com/siwey/lightweight) | 无广告轻量浏览器，内置小说阅读器 | `main` | — |

## 三、WINAMPER 金玉版 · 发布体系

### 当前最新版

- **版本**：v1.9.30（versionCode 121）
- **发布日期**：2026-12-02
- **Release 页**：https://gitee.com/siwey/winamper-player/releases/tag/v1.9.30
- **APK 下载**：https://gitee.com/siwey/winamper-player/releases/download/v1.9.30/winamper-gold-v1.9.30.apk
- **配套资产**：源码包 `v1.9.30.zip`、`v1.9.30.tar.gz`

### v1.9.30 更新内容

- 清理失效的祈杰搜索源，内置只留清羽，搜索更快。
- 搜索结果智能排序：歌手名精确匹配的排前，合作曲 / Live / 翻唱 / 伴奏降权，只重排不丢结果。

### 版本演进（近期）

| 版本 | 要点 |
|---|---|
| v1.9.30 | 清理失效源 + 搜索智能排序 |
| v1.9.29 | 自动换源严格轮转；lx 链参与搜索；源有效性显示；播放失败按名自动换源 |
| v1.9.28 | lx 沙箱补全 md5/AES/zlib/rsa 等全局；换源取链按钮 |
| v1.9.27 | lx 音源接入搜索与取链 |

### 产物与构建

- **源码仓库**：https://gitee.com/siwey/winamper-player
- **单文件 HTML 播放器**：浏览器直接打开即可用，无需服务器。
- **APK**：Capacitor + Gradle 构建，`assets/public/index.html` 与单文件 HTML 字节一致。
- **构建命令**：`python3 tools/build.py` 生成 `www/index.html` 与根 `index.html`。
- **版本同步点**：`src/js/10-update.js`（APP_VER / APP_CODE）、`update.json`、`home.html`、`docs/home.html`、`android/app/build.gradle`（versionCode / versionName）。

### 发布流程（Gitee Release）

通过 Gitee API v5 操作，关键端点：

1. 创建 Release：`POST /repos/{owner}/{repo}/releases`（`tag_name` / `name` / `body` / `target_commitish=main`）
2. 上传资产：`POST /repos/{owner}/{repo}/releases/{id}/attach_files`（字段 `access_token` + `file`）
   - 注意：资产端点是 `/attach_files`，不是 `/assets`。
3. 删除旧版：`DELETE /repos/{owner}/{repo}/releases/{id}`
4. 源码推送：`git push origin main`

**发布约定**：Release 只保留最新版；每次发新版先删旧 Release 再传新资产，避免超量。

## 四、备注

- 访问令牌、密码等凭据一律不入库；如需操作仓库，请在本地安全环境单独配置。
- GitHub 侧账号目前不可用，`asirshop` 尚未确认解封；发布统一走 Gitee。
