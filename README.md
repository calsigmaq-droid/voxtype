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

## 实机实测样例（macOS Apple Silicon）

下图为项目负责人 **caishiqian（蔡世前）** 在 macOS Apple Silicon 真机上的首次实测记录（位于「听写历史」页面）：

![macOS Apple Silicon 真机 77 秒长语音听写实测记录](docs/assets/06-real-mac-test.png)

### 样例参数与实测效果拆解

- **运行配置**：OpenRouter 多模态大模型 `google/gemini-2.5-flash-lite` + 场景预设「通用书面语」+ 自定义全局快捷键 `Shift + Space`（组合键切换：按一次开启录音，再按一次结束）。
- **77.0 秒长音频自动分段**：录音超过 45 秒后，本地 VAD 门控自动沿静音边界切块并拼接结果，长口述无超时中断。
- **口语书面化对照**：
  - 原始口语包含自然口头停顿与连接词（例如 `……Gemini 2.5 Flash。然后呢，我这边配置的全局快捷键是 Shift 加 Space……`）。
  - 生成书面语自动剔除冗余填充词（如「然后呢，」），准确保留中英文混排专有名词（`VoxType`、`openrouter`、`API`、`Gemini 2.5 Flash`、`Shift`、`Space`、`OK over`）并补全清晰句读。
- **可回溯与再加工**：每条历史记录同时保存整理后的书面语与「原始口语」折叠对照区，支持一键「复制文本」或「换风格重写」。

## 下载安装包

已构建的跨平台安装包可直接前往 [GitHub Releases](https://github.com/calsigmaq-droid/voxtype/releases) 下载（附 SHA-256 完整性校验文件）。后续版本通过 `.github/workflows/release.yml` 在原生 `macos-latest`、`windows-latest`、`ubuntu-latest` Runner 上自动完成构建与 macOS 代码签名，macOS 直接提供 `.dmg` 安装镜像：

| 平台与架构 | 预构建产物 | 安装与权限说明 |
| --- | --- | --- |
| Windows (x64) | `VoxType Setup 0.1.0.exe` / `VoxType-0.1.0-win.zip` | 运行安装向导或解压后运行 `VoxType.exe`；首次运行若被 SmartScreen 提示，点击「更多信息 → 仍要运行」 |
| macOS Apple Silicon (M1–M4) | `VoxType-0.1.0-arm64.dmg`（及兼容包 `.zip`） | 打开 `.dmg` 将 `VoxType.app` 拖入「应用程序」；未公证版本首次启动请按下方 [macOS 立即解决方法](#常见问题) 执行解除隔离命令，并授予麦克风与辅助功能权限 |
| macOS Intel (x64) | `VoxType-0.1.0.dmg`（及兼容包 `.zip`） | 同上 |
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

> 说明：仓库内置的 `.github/workflows/release.yml` 会直接在原生 `macos-latest` Runner 上构建 `.dmg`（同时覆盖 Apple Silicon `arm64` 与 Intel `x64`），并在 `scripts/after-pack.cjs` 中自动执行带 `resources/entitlements.mac.plist` 的本地代码签名与严格校验；如果仓库 Secrets 中配置了 `CSC_LINK` / `CSC_KEY_PASSWORD`（Apple Developer ID 证书），则会无缝切换为正式签名与公证流程。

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

- **macOS（特别是 Apple Silicon M1–M4）提示「“VoxType”已损坏，无法打开」——立即解决方法**：
  原因有两个：一是浏览器下载的未公证应用会被 Gatekeeper 打上 `com.apple.quarantine` 隔离标记；二是 Apple Silicon 芯片强制校验代码签名，旧版跨平台 `.zip` 包未经过 macOS `codesign` 补签也会触发该提示。打开 macOS「终端（Terminal）」依次执行以下两条命令即可立即打开：

  ```bash
  xattr -cr /Applications/VoxType.app
  codesign --force --deep --sign - /Applications/VoxType.app
  ```

  执行后双击「应用程序」中的 **VoxType**（或运行 `open /Applications/VoxType.app`）。若 `codesign` 提示安装命令行开发者工具（Xcode Command Line Tools），按弹窗安装后重试第二行即可；使用 GitHub Actions 原生 macOS `.dmg` 安装包时已完成内置临时签名，通常只需执行第一行 `xattr -cr /Applications/VoxType.app`。
- **按下快捷键能识别但没有自动粘贴**：请检查系统辅助功能权限（macOS）或 `xdotool` / `wtype` 是否安装（Linux）。粘贴失败时，整理好的书面语会自动保留在剪贴板并在通知中心提醒你手动 `Cmd/Ctrl + V`。
- **想在不配置 API Key 的情况下体验离线语音输入**：首次引导直接点击「暂不配置，使用本地轻量化离线 ASR」，然后前往「语音模型与 API → 本地离线 ONNX」下载 `SenseVoice-Small (INT8 ONNX)`（支持国内镜像加速）。

## 团队协作与贡献

本项目由 **caishiqian** 负责，首版全链路工程由 **Manus AI** 作为核心执行者完成落地。团队成员参与开发、提交 PR 或发版前，请先阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)。
