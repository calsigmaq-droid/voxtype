# VoxType 语笔

VoxType 是一款跨应用桌面端全局语音输入产品。应用启动后静默常驻系统托盘，你在任意桌面应用（飞书文档、微信、IDE、浏览器、终端等）中按下全局快捷键即可开始说话，系统会将语音识别并整理成适合书面表达的文本，自动插入当前活跃输入框并还原原有剪贴板。

[效果演示](#效果演示) · [核心功能](#核心功能) · [快速上手截图](#快速上手截图) · [下载安装包](#下载安装包) · [开发环境](#开发环境快速开始) · [参与贡献](./CONTRIBUTING.md)

## 效果演示

下面动图展示了 VoxType 的完整使用闭环：首次启动配置 API Key、主工作台内置试写、在外部文档编辑器中呼出无焦点悬浮 HUD 录音并自动上屏，以及未配置 API Key 时自动切换本地轻量化离线模式并在通知中心发出提醒。

![VoxType 完整交互与跨应用语音输入演示](docs/assets/voxtype-demo.gif)

## 核心功能

### 1. 后台全局热键与托盘常驻

关闭主窗口后自动隐藏至系统托盘，不打断当前工作流。支持三种触发方式，可在「快捷键」页面自定义录制按键，录音过程中按 `Esc` 可随时取消本次输入。

- **按住说话（Push-to-Talk）**：默认按住右 `Option`（Windows/Linux 为右 `Alt`）开始录音，松开即识别并上屏。
- **双击修饰键**：连续两次轻敲设定修饰键开始，再次轻敲结束，适合较长口述。
- **组合键切换**：通过常规全局组合键开关录音，支持 `uiohook-napi` 与 Electron `globalShortcut` 双后端回退。

### 2. 置顶不抢焦悬浮 HUD 胶囊

按下全局快捷键后，屏幕底部居中弹出轻量化悬浮胶囊（HUD），实时渲染 16 kHz 麦克风声波电平并切换「正在聆听 / 识别与整理中 / 已插入光标 / 异常提示」状态。悬浮窗采用不抢占系统焦点设计，原文档、聊天窗口或代码编辑器的输入光标全程保持激活。

### 3. OpenRouter 多模态大模型一步直出书面语

默认通过 OpenAI 兼容协议（默认 Base URL 为 `https://openrouter.ai/api/v1`）将本地采集的 16 kHz 单声道 WAV 音频以裸 Base64 直接发送给音频多模态模型，单次请求完成语音转文字、口头禅过滤、自我纠错与书面语排版。

- **密钥加密存储**：API Key 通过 Electron `safeStorage` 调用系统钥匙串加密保存，不以明文落盘。
- **内置音频预处理**：本地先做能量 VAD 门控（自动拦截低于 250 ms 的误触和纯静音片段）与首尾静音裁剪；超过 45 秒的长录音沿静音边界自动分段，降低延迟与上游超时风险。
- **灵活切换模型与场景**：默认推荐 `google/gemini-2.5-flash-lite`，支持拉取最新音频模型并切换 `qwen/qwen3.8-omni-flash`、`google/gemini-3.5-flash-lite`、`openai/gpt-audio-mini` 等；支持通用书面语、会议纪要、即时通讯、邮件与代码注释等预设风格。

### 4. 首次引导与本地轻量化离线降级

首次启动自动弹出引导窗口提示配置模型 API Key。如果用户选择暂不配置、拒绝填写或后续清空了 API Key，系统通过统一策略层（`src/shared/policy.ts`）自动降级为本地轻量化离线模式，确保产品开箱可用且不造成安装包膨胀。

| 能力维度 | 云端多模态模式（配置 API Key） | 本地轻量化离线模式（无 API Key 自动启用） |
| --- | --- | --- |
| 语音识别引擎 | OpenRouter / OpenAI 兼容多模态模型或云端 STT | 本地 `sherpa-onnx` + `SenseVoice-Small INT8`（按需下载，约 230 MB） |
| 口语书面化与场景润色 | 支持一步直出、自定义 Prompt 与历史换风格重写 | 大模型相关功能自动锁定并在界面与通知中心明确提示 |
| L0 本地清洗与个人词典 | 启用 | 启用（去填充词、中英文空格规范化、专有名词热词替换离线生效） |
| 内存与安装包体积 | 零本地模型体积占用 | 安装包不内置模型权重；离线模型默认空闲 5 分钟后自动卸载释放内存 |

### 5. 通知中心

主窗口顶部标题栏常驻「通知」按钮与未读徽标，点击后从右侧展开通知抽屉，集中记录离线模式切换提示、本地 ONNX 模型下载状态、麦克风与辅助功能权限检查结果以及上屏异常告警，并提供一键跳转配置按钮。

### 6. 无痕跨应用上屏

采用 Electron 45 异步原子化 `ClipboardItem[]` 接口，在粘贴前完整备份用户原剪贴板内容（含纯文本、富文本与图片），将整理好的书面语注入当前活跃输入框后自动还原原剪贴板。Linux 环境自动识别终端窗口并切换 `Ctrl+Shift+V`；若目标系统未授予辅助功能权限或缺少粘贴依赖，生成文本会保留在剪贴板并通过通知中心提示手动粘贴。

## 快速上手截图

### 第 1 步：首次启动引导配置 API Key

安装并打开 VoxType 后，填入 OpenRouter（或任意 OpenAI 兼容服务）的 API Key 即可解锁默认多模态书面语直出；如果想先体验无网络离线识别，直接点击左下角「暂不配置，使用本地轻量化离线 ASR」。

![首次启动 API Key 引导弹窗](docs/assets/01-onboarding.png)

### 第 2 步：运行概览与系统就绪体检

进入主工作台「运行概览」页，可一眼确认当前全局热键、活跃模型、书面语预设以及 API 连通性、麦克风与辅助功能权限状态，也能在底部「内置语音试写区」直接体验口语转书面语效果。

![主工作台运行概览页](docs/assets/02-overview.png)

### 第 3 步：在任意桌面应用中全局呼出并上屏

切换到飞书文档、微信、VS Code 或浏览器输入框后，按住全局快捷键开始说话。底部出现不抢焦的悬浮 HUD 胶囊与动态声波，松开按键后整理好的书面语直接插入当前光标位置。

![跨应用置顶不抢焦悬浮 HUD 胶囊](docs/assets/03-hud-floating.png)

### 第 4 步：无 API Key 自动切换本地轻量化离线 ASR

未配置 API Key 时，进入「语音模型与 API → 本地离线 ONNX」可看到明确的离线降级提示，并支持开启国内镜像源一键按需下载 `SenseVoice-Small (INT8 ONNX)`，同时配置空闲自动释放内存。

![本地轻量化离线降级与按需下载页面](docs/assets/04-models-offline.png)

### 第 5 步：通过通知中心集中查看提醒与快捷操作

点击标题栏右上角「通知」按钮展开通知中心，随时回顾离线模式说明、大模型锁定状态、模型管理入口和权限告警，支持一键已读或直接跳转配置 API Key。

![通知中心抽屉展开界面](docs/assets/05-notifications.png)

## 下载安装包

已预构建的跨平台安装包可直接前往 [GitHub Releases](https://github.com/calsigmaq-droid/voxtype/releases) 下载（附 `SHA256SUMS.txt` 完整性校验文件）：

| 平台与架构 | 预构建产物 | 安装与权限说明 |
| --- | --- | --- |
| Windows (x64) | `VoxType-0.1.0-win.zip` | 解压后运行 `VoxType.exe`；首次运行若被 SmartScreen 提示，点击「更多信息 → 仍要运行」 |
| macOS Apple Silicon (M1–M4) | `VoxType-0.1.0-arm64-mac.zip` | 解压后将 `VoxType.app` 拖入「应用程序」；首次启动请在「系统设置 → 隐私与安全性」授予麦克风与辅助功能权限 |
| macOS Intel (x64) | `VoxType-0.1.0-mac.zip` | 同上 |
| Linux (x64 / amd64) | `voxtype_0.1.0_amd64.deb` | `sudo apt install ./voxtype_0.1.0_amd64.deb`；X11 自动粘贴建议安装 `sudo apt install xdotool` |
| Linux (arm64) | `voxtype_0.1.0_arm64.deb`、`voxtype-0.1.0-arm64.tar.gz` | `sudo apt install ./voxtype_0.1.0_arm64.deb`，或解压 `.tar.gz` 后直接运行 `voxtype` |

## 环境要求

| 依赖项 | 最低要求 | 说明 |
| --- | --- | --- |
| Node.js | `>= 22.16.0` | `package.json` 已声明 `engines.node` 约束 |
| pnpm | `>= 9.0.0` | 推荐使用 pnpm 10 / 11 |
| 操作系统 | macOS 13+ / Windows 10+ / Linux (X11 / Wayland) | Linux 自动粘贴需安装 `xdotool`（X11）或 `wtype`（Wayland） |

## 开发环境快速开始

```bash
git clone https://github.com/calsigmaq-droid/voxtype.git
cd voxtype

# 1. 验证 Node.js 版本（需 >= 22.16.0）
node -v

# 2. 安装依赖
pnpm install

# 3. 启动桌面端热重载开发模式
pnpm dev
```

### 自测与构建命令

```bash
# TypeScript 严格类型检查（主进程 + 预加载 + 渲染进程）
pnpm typecheck

# 运行单元与协议集成测试（WAV/VAD 编码、L0 规则、离线降级策略、OpenRouter 多模态协议）
pnpm test

# 编译生产包（out/main、out/preload、out/renderer）
pnpm build

# 按目标平台构建桌面安装包（自动注入对应平台原生 sherpa-onnx 运行时）
pnpm dist:win
pnpm dist:mac
pnpm dist:linux
```

> 说明：由于 macOS 官方 `.dmg` 镜像制作工具（`hdiutil`）与 Apple 公证仅能在 macOS 宿主机运行，在 Linux 环境下打包会产出完整的 `.app` 压缩包（`.zip`），解压即可运行；如需已签名 `.dmg` 或 Windows NSIS `.exe` 安装向导，可在对应原生平台执行打包或通过仓库内置的 `.github/workflows/release.yml` 自动构建。

## 系统架构与核心源码目录

![VoxType 系统架构图](docs/architecture.png)

主进程与核心逻辑采用 TypeScript（`.ts`），渲染界面采用 React + TypeScript（`.tsx`）：

```text
voxtype/
├── src/
│   ├── shared/                     # 共享类型、默认模型目录、离线降级策略、WAV/VAD 编码、L0 文本规则 (.ts)
│   ├── preload/                    # contextIsolation 隔离层 window.voxtype IPC 桥接 (.ts)
│   ├── main/
│   │   ├── index.ts                # 主进程总控、托盘菜单、单实例锁、悬浮 HUD 与听写主链路
│   │   └── services/
│   │       ├── settings-store.ts       # safeStorage 加密配置持久化
│   │       ├── notification-service.ts # 通知中心持久化与去重管理
│   │       ├── history-store.ts        # 听写历史存储
│   │       ├── openrouter-client.ts    # OpenRouter /chat/completions、/responses 与 /audio/transcriptions 客户端
│   │       ├── local-asr-service.ts    # sherpa-onnx-node 离线推理、按需下载与空闲卸载
│   │       ├── text-injector.ts        # 跨平台无痕剪贴板快照/粘贴/恢复注入器
│   │       ├── hotkey-service.ts       # uiohook-napi + Electron globalShortcut 双后端热键
│   │       └── permission-service.ts   # 系统权限与粘贴依赖自检
│   └── renderer/
│       ├── src/
│       │   ├── audio/recorder.ts       # Web Audio 16kHz Mono Int16 PCM 采集与 RMS 电平
│       │   ├── components/             # 首次引导弹窗、通知中心抽屉、通用开关 (.tsx)
│       │   ├── pages/                  # 概览、听写历史、快捷键、模型与 API、书面语与词典、通用与上屏 (.tsx)
│       │   └── App.tsx
│       └── overlay/OverlayApp.tsx      # 置顶不抢焦悬浮 HUD 胶囊 (.tsx)
├── docs/
│   ├── assets/                     # README 演示动图与高清界面截图
│   ├── TECHNICAL_PROPOSAL.md       # 技术调研与架构方案
│   ├── architecture.png            # 系统架构图
│   └── ui-prototype.html           # 可直接用浏览器打开的完整交互式 UI 原型
├── scripts/after-pack.cjs          # 跨平台打包钩子（按目标平台精准注入 sherpa-onnx 原生库）
├── tests/                          # Vitest 单元与协议集成测试
├── CONTRIBUTING.md                 # 团队协作与贡献指南
└── .github/workflows/release.yml   # Windows / macOS / Linux 原生 CI 自动发布流水线
```

## 常见问题

- **macOS 提示「应用已损坏」或无法打开（未签名开发版）**：在终端执行 `xattr -cr /Applications/VoxType.app` 后重新打开。
- **按下快捷键能识别但没有自动粘贴**：请检查系统辅助功能权限（macOS）或 `xdotool` / `wtype` 是否安装（Linux）。粘贴失败时，整理好的书面语会自动保留在剪贴板并在通知中心提醒你手动 `Cmd/Ctrl + V`。
- **想在不配置 API Key 的情况下体验离线语音输入**：首次引导直接点击「暂不配置，使用本地轻量化离线 ASR」，然后前往「语音模型与 API → 本地离线 ONNX」下载 `SenseVoice-Small (INT8 ONNX)`（支持国内镜像加速）。

## 团队协作与贡献

本项目由 **caishiqian** 负责，首版全链路工程由 **Manus AI** 作为核心执行者完成落地。团队成员参与开发、提交 PR 或发版前，请先阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)。
