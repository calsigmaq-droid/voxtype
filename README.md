# VoxType 语笔

VoxType 是一款跨应用桌面端全局语音输入产品。程序启动后静默常驻系统托盘，你在任意桌面应用中按下全局快捷键即可直接说话，系统会将语音识别并整理成适合书面表达的文本，自动插入当前活跃输入框并还原原有剪贴板。

## 核心能力

- **后台全局监听**：关闭主窗口后自动隐藏到系统托盘，支持按住说话（Push-to-Talk）、双击修饰键和组合键切换三种触发方式，按 `Esc` 随时取消本次录音。
- **置顶不抢焦悬浮胶囊（HUD）**：收音与识别期间在屏幕底部居中展示实时声波与阶段状态，不打断原窗口光标焦点。
- **默认多模态大模型一步直出**：通过 OpenAI 兼容接口（默认 Base URL `https://openrouter.ai/api/v1`）发送 `16 kHz` 单声道 `WAV` 裸 Base64 音频，单次请求完成语音识别、口头禅过滤、自我纠错与书面语排版。
- **首次引导与本地轻量化离线降级**：首次启动自动弹出 API Key 引导窗口。如果用户拒绝或尚未完成配置，系统默认切换为本地离线轻量化 ASR（`SenseVoice-Small INT8`，约 230 MB，按需下载不内置安装包），自动禁用全部大模型相关功能，并在主界面发出横幅与通知提醒。
- **通知中心**：主界面顶部常驻「通知」按钮与未读徽标，点击展开通知抽屉，集中展示离线模式提示、模型下载状态、权限提醒与异常告警。
- **无痕跨应用上屏**：通过 Electron 45 异步原子化 `ClipboardItem[]` API 备份并还原原剪贴板内容（含纯文本、富文本与图片），自动向活跃输入框执行粘贴，支持 Linux 终端自动切换 `Ctrl+Shift+V`。

## 环境要求

| 依赖项 | 最低要求 | 说明 |
| --- | --- | --- |
| Node.js | `>= 22.16.0` | `package.json` 已声明 `engines.node` 约束 |
| pnpm | `>= 9.0.0` | 推荐使用 pnpm 10/11 |
| 操作系统 | macOS 13+ / Windows 10+ / Linux (X11/Wayland) | Linux 自动粘贴需安装 `xdotool`（X11）或 `wtype`（Wayland） |

## 快速开始（开发环境）

```bash
cd voxtype

# 1. 验证 Node.js 版本（需 >= 22.16.0）
node -v

# 2. 安装依赖
pnpm install

# 3. 启动桌面端热重载开发模式
pnpm dev
```

## 首次配置与运行模式说明

### 1. 默认模式：OpenRouter 多模态大模型

1. 首次启动 VoxType 后，在引导弹窗中确认 Base URL（默认 `https://openrouter.ai/api/v1`）并填入 OpenRouter 或任意 OpenAI 兼容服务的 API Key。
2. API Key 通过 Electron `safeStorage` 调用系统钥匙串加密存储，不会以明文保存在配置中。
3. 默认推荐模型为 `google/gemini-2.5-flash-lite`，可在「识别引擎与模型」页面一键测试连通性、拉取最新音频多模态模型列表，或切换为 `qwen/qwen3.8-omni-flash`、`google/gemini-3.5-flash-lite`、`openai/gpt-audio-mini` 等。
4. 音频在本地先经能量 VAD 门控（过滤 `< 250 ms` 误触与纯静音）与首尾静音裁剪，超过 45 秒的录音沿静音边界自动切块，降低延迟并避免上游超时。

### 2. 兜底模式：本地轻量化离线 ASR（无 API Key 时自动启用）

- 当你在首次引导点击「暂不配置，先用本地轻量化离线 ASR」或清除已有 API Key 时，系统自动应用策略门控（`src/shared/policy.ts`）：
  - 实际识别引擎强制切换为 `local-sherpa` + `sensevoice-small-int8`。
  - 多模态一步直出、云端专用 STT、大模型书面语场景预设、自定义 System Prompt 与历史「换风格重写」功能全部锁定并给出提示。
  - 本地 L0 规则清洗（去填充词、中英文混排空格规范化）与个人专有词典热词替换继续离线生效。
  - 通知中心自动推送离线模式与模型下载指引，随时可在「识别引擎与模型」页补充 API Key 一键解锁大模型功能。
- 本地 ONNX 权重文件采用按需下载，不打入安装包；默认在空闲 5 分钟后自动释放内存。

## 页面架构与核心源码目录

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
│   ├── TECHNICAL_PROPOSAL.md       # 技术调研与架构方案
│   ├── architecture.png            # 系统架构图
│   └── ui-prototype.html           # 可直接用浏览器打开的完整交互式 UI 原型
├── scripts/after-pack.cjs          # 跨平台打包钩子（按目标平台精准注入 sherpa-onnx 原生库）
├── tests/                          # Vitest 单元与协议集成测试
└── .github/workflows/release.yml   # Windows / macOS / Linux 原生 CI 自动发布流水线
```

## 自测与验证命令

```bash
# TypeScript 严格类型检查（主进程 + 预加载 + 渲染进程）
pnpm typecheck

# 运行单元与协议集成测试（WAV/VAD 编码、L0 规则、离线降级策略、OpenRouter 多模态协议）
pnpm test

# 编译生产包（out/main、out/preload、out/renderer）
pnpm build
```

## 跨平台安装包构建与使用说明

项目内置 `scripts/after-pack.cjs`，打包时会自动为对应目标系统和 CPU 架构注入原生 `sherpa-onnx` 离线推理运行时，无需手动复制动态库。

| 平台与架构 | 打包命令 | 生成产物（位于 `dist/`） | 安装与权限提示 |
| --- | --- | --- | --- |
| Windows (x64) | `pnpm dist:win` | `VoxType-0.1.0-win.zip`（原生 Windows 或 CI 可额外生成 `VoxType Setup 0.1.0.exe`） | 解压后双击 `VoxType.exe` 运行；首次运行若被 SmartScreen 拦截，点击「更多信息 → 仍要运行」 |
| macOS Apple Silicon (M1–M4) | `pnpm dist:mac` | `VoxType-0.1.0-arm64-mac.zip`（原生 macOS 可额外生成 `.dmg`） | 解压后将 `VoxType.app` 拖入「应用程序」；首次启动请在「隐私与安全性」授予麦克风与辅助功能权限 |
| macOS Intel (x64) | `pnpm dist:mac` | `VoxType-0.1.0-mac.zip` | 同上 |
| Linux (x64 / amd64) | `pnpm dist:linux` | `voxtype_0.1.0_amd64.deb` | `sudo apt install ./voxtype_0.1.0_amd64.deb`；X11 自动粘贴建议安装 `sudo apt install xdotool` |
| Linux (arm64) | `pnpm dist:linux` | `voxtype_0.1.0_arm64.deb`、`voxtype-0.1.0-arm64.tar.gz` | `sudo apt install ./voxtype_0.1.0_arm64.deb` |

> 说明：由于 macOS 官方 `.dmg` 镜像制作工具（`hdiutil`）与 Apple 公证仅能在 macOS 宿主机运行，在 Linux 环境下打包会产出完整的 `.app` 压缩包（`.zip`），解压即可运行；如需已签名 `.dmg` 或 Windows NSIS `.exe` 安装向导，可直接在对应平台运行 `pnpm dist:mac` / `pnpm dist:win`，或触发仓库自带的 `.github/workflows/release.yml` 自动构建。

## 常见问题

- **macOS 提示“应用已损坏”或无法打开（未签名开发版）**：在终端执行 `xattr -cr /Applications/VoxType.app` 后重新打开。
- **按下快捷键能识别但没有自动粘贴**：请检查系统辅助功能权限（macOS）或 `xdotool` / `wtype` 是否安装（Linux）。粘贴失败时，整理好的书面语会自动保留在剪贴板并在通知中心提醒你手动 `Cmd/Ctrl + V`。
- **想在不配置 API Key 的情况下体验离线语音输入**：首次引导直接点击「暂不配置，先用本地轻量化离线 ASR」，然后前往「识别引擎与模型 → 本地离线 ONNX」下载 `SenseVoice-Small INT8`（支持国内镜像加速）。

## 团队协作与贡献

本项目由 **caishiqian** 负责，首版全链路工程由 **Manus AI** 作为核心执行者完成落地。团队成员参与开发、提交 PR 或发版前，请先阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)。
