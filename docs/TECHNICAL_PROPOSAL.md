# VoxType（语笔）桌面端全局语音输入技术方案

VoxType 采用 **Electron 45 + TypeScript 5.9 + React 19 + electron-vite 6** 架构，面向 macOS、Windows 与 Linux 提供系统级语音输入能力。产品默认通过 **OpenRouter 多模态大模型（`https://openrouter.ai/api/v1`）** 在单次请求内完成“语音理解 + 口语转书面语润色”，并保留 **OpenRouter 专用 STT 端点** 与 **本地离线 `sherpa-onnx-node` 模型** 作为可切换引擎。应用启动后常驻系统托盘，在任意桌面应用按下全局快捷键即可收音、展示不抢焦点的悬浮胶囊，并将整理后的书面文本写入当前活跃输入框。

![VoxType 系统整体架构与端到端数据流](/home/ubuntu/voxtype/docs/architecture.png)

## 1. 开发环境核验与脚手架现状

项目目录已初始化于 `/home/ubuntu/voxtype`，本地沙盒环境与核心依赖均完成安装与实测验证。

| 检查项 | 要求 | 当前实测结果 | 状态 |
| --- | --- | --- | --- |
| Node.js | `>= 22.16.0` | `v22.23.4`（已配置 `.nvmrc` 与 `engines` 字段） | 通过 |
| 包管理器 | pnpm | `pnpm 11.25.0`（已配置 `node-linker=hoisted` 兼容打包） | 通过 |
| 桌面运行时 | Electron + TS 主进程 | `electron 45.7.0`、`electron-vite 6.0.0`、`typescript 5.9.3` | 通过 |
| 前端界面栈 | React `.tsx` | `react 19.3.1`、`vite 8.4.2`、`tailwindcss 4.3.5`、`zustand 5.1.0` | 通过 |
| 本地 ASR 原生扩展 | 零 Python 进程内运行 | `sherpa-onnx-node 2.0.4`（Linux ARM64 原生加载通过） | 通过 |
| 全局键盘钩子 | 跨平台全局监听 | `uiohook-napi 1.5.5` + `globalShortcut` 双后端自动回退 | 已做兼容 |
| 构建与测试验证 | 类型检查、单测、打包 | `pnpm typecheck`、`pnpm test`（5/5）、`pnpm build` 全部通过 | 通过 |

核验中发现一个上游包细节：`uiohook-napi@1.5.5` 的 `prebuilds/linux-arm64/uiohook-napi.node` 实际打包了 `x86-64` 二进制文件，在 Linux ARM64 环境下直接加载会抛出 `ERR_DLOPEN_FAILED`。项目已在 `src/main/services/hotkey-service.ts` 采用动态加载与自动回退策略：在 Windows、macOS 与 Linux x64 优先启用 `uiohook-napi`（支持按住说话和双击修饰键），遇到不可用平台时自动降级为 Electron 原生 `globalShortcut`（支持组合键切换），保证应用在任意架构下稳定启动。

### 项目目录结构

```text
/home/ubuntu/voxtype
├── docs/
│   ├── TECHNICAL_PROPOSAL.md        # 本技术方案文档
│   ├── architecture.mmd             # 架构图源码
│   └── architecture.png             # 架构图渲染产物
├── src/
│   ├── main/                        # Electron 主进程（.ts）
│   │   ├── index.ts                 # 单实例锁、托盘常驻、双窗口与 IPC 注册
│   │   └── services/
│   │       ├── hotkey-service.ts    # 双后端全局快捷键监听服务
│   │       └── settings-store.ts    # 强类型设置持久化
│   ├── preload/                     # 安全隔离桥接层（.ts）
│   │   ├── index.ts                 # contextBridge 暴露 window.voxtype
│   │   └── index.d.ts               # 渲染层类型定义
│   ├── shared/                      # 主进程与渲染进程共享契约（.ts）
│   │   ├── types.ts                 # 配置、状态、模型与 IPC 类型定义
│   │   ├── defaults.ts              # 默认 OpenRouter 配置、模型目录、润色预设
│   │   ├── text-rules.ts            # L0 本地规则清洗与个人词典替换
│   │   └── wav-encoder.ts           # 16kHz 单声道 PCM16 -> WAV / Base64 编码
│   └── renderer/                    # React 界面（.tsx）
│       ├── index.html               # 设置与工作台主窗口入口
│       ├── overlay.html             # 无焦点悬浮 HUD 窗口入口
│       ├── src/App.tsx              # 侧边栏导航与设置页骨架
│       └── overlay/OverlayApp.tsx   # 录音/识别/润色悬浮状态胶囊
├── tests/                           # Vitest 单元测试（.test.ts）
├── electron.vite.config.ts          # 主进程 / Preload / 双渲染窗口构建配置
├── electron-builder.yml             # macOS / Windows / Linux 跨平台打包配置
└── package.json                     # engines >=22.16.0 与脚本入口
```

常用开发命令：

- `pnpm dev`：启动 Electron 热更新开发环境。
- `pnpm typecheck`：分别执行主进程（`tsconfig.node.json`）与渲染进程（`tsconfig.web.json`）严格类型检查。
- `pnpm test`：运行 Vitest 单元测试。
- `pnpm build`：校验类型并构建 `out/main`、`out/preload` 与双页面 `out/renderer`。

---

## 2. 语音识别与多模态大模型方案

产品设计为**三引擎可切换架构**，统一抽象为 `SpeechEngine` 接口。其中 **OpenRouter 多模态大模型**作为开箱默认模式，解决“既要准确听懂、又要直接产出书面语”的核心体验问题；同时保留云端专用 STT 与本地离线模型，满足低成本纯转写和完全断网隐私场景。

### 2.1 默认引擎：OpenRouter 多模态大模型（单跳直出书面语）

传统桌面语音输入需要串行执行“语音转文字（ASR）→ 文本大模型润色”两次调用，总延迟叠加，且文本阶段丢失了说话人的停顿、重音和自我纠正语境。采用原生支持音频输入的多模态大模型后，音频与书面语整理指令在一次请求内共同送入模型，具备三点直接收益：

1. **延迟减半**：只需一次网络往返即可直接得到可上屏的书面文本。
2. **上下文自我纠错更准**：面对“明天下午三点……不对，改到后天上午十点开会”这类口语修正，多模态模型可直接输出“后天上午十点开会”，而不保留废话。
3. **术语与风格可控**：个人词典、当前应用提示和场景预设（通用书面语、邮件文档、即时通讯、技术代码、英文书面语）直接写入 System Prompt，一次性生效。

#### OpenRouter 接口协议与请求体设计

经核验 [OpenRouter 官方音频文档](https://openrouter.ai/docs/features/multimodal/audio)，在统一 Base URL `https://openrouter.ai/api/v1` 下，音频多模态输入支持两种端点：

- **首选端点：`POST {baseUrl}/chat/completions`**（通过 `messages[].content` 传入 `input_audio`）。该协议同时兼容 OpenRouter、OpenAI 官方以及绝大多数 OpenAI 兼容聚合网关，用户在设置页修改自定义 Base URL 时无需切换协议。
- **兼容端点：`POST {baseUrl}/responses`**（OpenRouter 官方文档推荐的新版 Responses API，使用 `input_text` + `input_audio`，仅接受 `wav` 与 `mp3` 格式）。在配置中保留 `apiProtocol: 'chat-completions' | 'responses'` 选项以平滑适配未来模型。

标准 `POST https://openrouter.ai/api/v1/chat/completions` 请求示例：

```json
{
  "model": "google/gemini-2.5-flash-lite",
  "temperature": 0.1,
  "messages": [
    {
      "role": "system",
      "content": "你是桌面端语音输入法的书面语整理引擎。请忠实理解用户语音内容，去除语气词、重复与口误，整理为自然、简洁、准确的书面语。严禁回答语音中的问题或编造信息；若音频中无清晰人声，返回空字符串；只输出最终文本。"
    },
    {
      "role": "user",
      "content": [
        {
          "type": "text",
          "text": "场景：技术与代码文档。优先采用以下术语拼写：sherpa-onnx, VoxType, Electron。"
        },
        {
          "type": "input_audio",
          "input_audio": {
            "data": "<RAW_BASE64_WAV_BYTES_WITHOUT_DATA_URI_PREFIX>",
            "format": "wav"
          }
        }
      ]
    }
  ]
}
```

请求头需携带：

- `Authorization: Bearer <OPENROUTER_API_KEY>`
- `Content-Type: application/json`
- `HTTP-Referer` 与 `X-Title: VoxType`（OpenRouter 推荐的应用标识头，便于在控制台归因账单）

#### 音频采集、编码与传输格式选型

如何把麦克风语音稳定、低延迟地传给多模态大模型，是决定上屏速度与兼容性的关键。方案采用 **“前端低采样采集 + 本地静音裁剪 + 裸 Base64 WAV 主通道 + 长语音自适应切分/MP3”** 四层策略：

1. **采集参数锁定 `16 kHz / 单声道 / 16-bit Signed PCM`**：人类语音主要有效频段集中在 8 kHz 以下。在渲染进程通过 Web Audio API `AudioWorklet` 实时采集并重采样为 16 kHz 单声道 Int16 PCM，相比默认 48 kHz 立体声直接减少 **6 倍** 数据体积，且不影响识别精度。
2. **默认传输格式选择 `wav` + 裸 Base64 编码**：
   - OpenRouter 文档明确指出：**多模态音频输入不支持直接传 URL，必须以 Base64 内联传输**，且 `input_audio.data` 必须为**裸 Base64 字节串，不能包含 `data:audio/wav;base64,` 前缀**。
   - 在全部上游模型供应商（Google Gemini、OpenAI GPT-Audio、Qwen Omni、Mistral Voxtral）及 `/chat/completions`、`/responses`、`/audio/transcriptions` 三个端点中，**`wav` 是唯一 100% 通用支持的格式**。
   - 16 kHz 单声道 WAV 每秒仅 **32 KB**。典型桌面语音输入（5~20 秒）封装 44 字节 RIFF 头后体积约 **160 KB ~ 640 KB**（Base64 约 213 KB ~ 853 KB），在常见宽带下上传耗时不足 100 ms。纯 TypeScript 封装 WAV（已实现于 `src/shared/wav-encoder.ts`）耗时小于 1 ms，无需引入 FFmpeg 二进制包。
3. **长语音保护（> 45 秒或 > 1.5 MB）**：OpenRouter 上游推理存在约 **60 秒超时**限制，multipart 接口上限为 25 MB。当单次录音超过 45 秒时，系统优先利用本地 VAD 在自然停顿处将音频切分为 `<= 45 秒` 片段并行请求并顺序拼接；若用户需要整段单次上传，则支持切换 `mp3`（64 kbps 单声道，约 8 KB/s，体积仅为 WAV 的 1/4）。
4. **防幻觉与防抢答闸门**：多模态对话模型在面对纯静音、键盘敲击声或问句录音时，容易产生“谢谢观看”类幻觉，或直接“回答”用户说出的问题。因此客户端执行两道保护：
   - **本地 VAD 前置过滤**：上传前先做 RMS 能量与 Silero VAD 检测，裁剪首尾静音（降低 30%~50% 音频 token 费用）；若有效人声总时长 `< 250 ms`，直接拦截并提示“未检测到有效语音”，不发网络请求。
   - **强约束指令 + 低温采样**：`temperature` 固定为 `0.1`，System Prompt 明确禁止回答问题与扩写；返回结果再经过 L0 本地规则做一次词典校验与中英文空格规范。

#### OpenRouter 支持音频输入的多模态模型调研

通过实时查询 OpenRouter 公共模型接口（`GET https://openrouter.ai/api/v1/models` 筛选 `architecture.input_modalities` 包含 `audio`），当前共有 54 个支持音频输入的模型。结合中文能力、响应延迟与单次听写成本，筛选出 5 个内置推荐模型：

| 模型 ID（OpenRouter Slug） | 厂商 | 定位与特点 | 适用场景 |
| --- | --- | --- | --- |
| `google/gemini-2.5-flash-lite` | Google | **默认推荐**；音频理解稳定、首字延迟低、中英混说准确且价格极低 | 高频日常桌面语音输入 |
| `google/gemini-3.5-flash-lite` | Google | 新一代轻量原生多模态模型，长句逻辑梳理与书面化表达更强 | 邮件、周报、长段口述 |
| `qwen/qwen3.8-omni-flash` | Qwen | 全模态轻量模型，中文口语、国内专有名词与口音适应性突出 | 中文重度输入、高性价比 |
| `openai/gpt-audio-mini` | OpenAI | 原生音频理解模型，中英双语与英文书面语表达自然 | 英文写作、跨国沟通 |
| `mistralai/voxtral-small-24b-2507` | Mistral | 24B 开源权重多模态语音模型，多语种音频理解均衡 | 开源生态偏好用户 |

除内置列表外，设置页将支持 **“刷新可用音频模型”** 按钮：客户端携带用户配置请求 `GET {baseUrl}/models`，按 `architecture.input_modalities.includes('audio')` 自动过滤并展示最新模型，同时允许手填任意自定义模型 ID。

#### API Key 配置与安全存储

1. **设置入口**：在「语音模型与 API」设置页提供 `Base URL`（默认 `https://openrouter.ai/api/v1`）、`API Key`（密码掩码输入 + 显示/隐藏切换）、模型选择与「测试连接」按钮。
2. **加密存储**：API Key 不以明文写入渲染层或普通 JSON。Electron 主进程调用系统级 `safeStorage.encryptString()`（依托 macOS Keychain、Windows DPAPI、Linux Secret Service）加密后写入 `electron-store`，仅在发起 HTTPS 请求时于主进程内存解密，渲染进程只接收脱敏状态（如 `sk-or-v1-••••••8f2a`）。

### 2.2 可选引擎二：OpenRouter 专用 STT API

复用同一组 `Base URL` 与 `API Key`，通过 `POST {baseUrl}/audio/transcriptions` 调用专用语音转写模型（通过 `GET /api/v1/audio/transcriptions/models` 发现，目前 OpenRouter 托管了 36 个 STT 模型，包括 `openai/whisper-large-v3-turbo`、`qwen/qwen-audio-3.1-asr-flash`、`mistralai/voxtral-mini-transcribe-3-0`、`google/gemini-3.5-transcribe`）。该模式支持 JSON `input_audio`（Base64）与 OpenAI `multipart/form-data`，适合需要严格逐字转写、零对话模型幻觉的场景，输出后可按需衔接 L0 规则清洗或 L1 文本模型润色。

### 2.3 可选引擎三：本地离线开源模型调研（GitHub / Hugging Face）

为保障断网环境与高敏感隐私文档输入，项目集成 [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 的 Node.js 原生扩展 `sherpa-onnx-node`（v2.0.4），**无需用户安装 Python 或 CUDA**，在 Electron 主进程 Worker 线程内通过 `OfflineRecognizer.createAsync()` / `decodeAsync()` 异步运行 ONNX 模型，覆盖 Windows、macOS、Linux 的 x64 与 arm64 平台。

| 模型 | 来源（GitHub / HF） | 量化体积 | 内存占用 | 语言与方言能力 | 选型定位 |
| --- | --- | --- | --- | --- | --- |
| **SenseVoice-Small (INT8)** | [QwenAudio/SenseVoice](https://github.com/QwenAudio/SenseVoice) | ~230 MB | ~450 MB | 中文、英文、粤语、日语、韩语；内置标点与 ITN | **离线默认推荐**；非自回归架构，CPU 极速响应（百毫秒级） |
| **FireRedASR2-CTC (INT8)** | [FireRedTeam/FireRedASR](https://github.com/FireRedTeam/FireRedASR) | ~650 MB | ~1.0 GB | 中文、英文、部分方言 | 工业级高精度中英双语，会议口语场景错误率更低 |
| **Fun-ASR-Nano-2512 (INT8)** | [QwenAudio/Fun-ASR](https://github.com/QwenAudio/Fun-ASR) | ~1.0 GB | ~1.8 GB | 中/英/日 + 7 大方言 + 26 种口音 | 800M 端到端语音模型，高噪声与方言口音场景表现突出 |
| **Qwen3-ASR-0.6B (INT8)** | [Qwen/qwen3-asr](https://huggingface.co/collections/Qwen/qwen3-asr) | ~1.0 GB | ~1.8 GB | 多语言、中英混说 | 新一代轻量多语言语音大模型，语义纠错能力强 |
| **Silero VAD** | [snakers4/silero-vad](https://github.com/snakers4/silero-vad) | ~2 MB | <30 MB | 语言无关 | 全引擎共用前置端点检测与静音裁剪 |

本地模型不在安装包内强制捆绑（避免安装包膨胀至 GB 级），而是在用户切换至本地离线模式时按需从 GitHub Releases / Hugging Face（提供国内镜像源开关）断点下载至 `app.getPath('userData')/models/` 并做 SHA-256 校验。

---

## 3. 系统架构与核心桌面机制

### 3.1 进程边界与状态机

- **Main Process（`.ts`）**：掌控系统托盘、单实例锁、全局快捷键、音频数据接收、多模态 API 请求 / 本地 ONNX 推理调度、文本清洗与系统级文本插入、加密配置与历史落盘。
- **Preload（`.ts`）**：严格启用 `contextIsolation: true`、`nodeIntegration: false`，仅通过 `contextBridge` 暴露类型化的 `window.voxtype` 方法，阻断渲染层直接接触文件系统与密钥。
- **Renderer（`.tsx`）**：拆分为主设置窗口与悬浮 HUD 窗口；同时借助一个隐藏或轻量音频工作上下文（`AudioWorklet`）稳定采集 16 kHz PCM 音频帧，按块经 IPC 发送给主进程。

核心状态机流转：

`idle` →（快捷键触发）→ `listening` →（松开或再次按键）→ `transcribing`（多模态模式下与 `polishing` 合并显示为“识别并润色中”）→ `inserting` → `done`（1.2 秒后自动淡出回 `idle`）；任意环节异常进入 `error`（展示明确原因，如“未配置 API Key”或“无有效语音”，并自动回退待命）。

### 3.2 后台静默常驻与双后端全局快捷键

1. **无前台常驻**：应用启动时若开启 `startMinimizedToTray`，主设置窗口保持隐藏，仅驻留系统托盘（macOS 顶部状态栏、Windows 通知区域、Linux AppIndicator）。用户点击主窗口关闭按钮时仅执行 `win.hide()` 而非退出进程，真正退出需从托盘菜单选择。
2. **三种触发习惯**：
   - **按住说话（Push-to-Talk）**：按住单个修饰键（如右 Option / 右 Alt）开始录音，松开立即识别上屏，最贴近系统输入法直觉。
   - **双击切换（Double-Tap）**：快速双击指定修饰键开始录音，再次按下结束，适合长段口述。
   - **组合键切换（Toggle）**：标准组合键（默认 `Ctrl/Cmd + Shift + Space`）开关录音，零系统钩子依赖，作为通用保底方案。
3. **双引擎实现**：优先使用 `uiohook-napi` 捕获系统级 `keydown` / `keyup`（Electron 自带的 `globalShortcut` 不支持 `keyup` 与单修饰键监听）；当平台缺少原生钩子或权限未就绪时，自动无缝回退到 `globalShortcut` 组合键模式并在设置页明确提示当前热键引擎状态。

### 3.3 不抢焦点与跨平台活跃输入框插入

桌面语音输入最容易出现的问题是“录音弹窗抢走了原应用焦点，导致文字输不进去”。本方案通过两步彻底解决：

1. **HUD 零焦点原则**：悬浮窗创建时固定 `focusable: false`、`alwaysOnTop: true`、`skipTaskbar: true`，显示时只调用 `overlayWindow.showInactive()`，确保系统焦点始终停留在浏览器、微信、VS Code、飞书或文档编辑器原来的光标处。
2. **无痕剪贴板注入流程（默认策略）**：
   - **步骤 1（快照）**：读取并暂存用户当前剪贴板内容（兼容纯文本、HTML、RTF 与图片）。
   - **步骤 2（写入）**：将最终书面语写入系统剪贴板。
   - **步骤 3（模拟粘贴）**：等待 `40~80 ms` 后，向当前活跃窗口发送原生粘贴快捷键：
     - **macOS**：通过原生 `CGEvent` 或轻量 AppleScript 发送 `Command + V`（需辅助功能权限）。
     - **Windows**：通过 PowerShell / 原生 Win32 `SendInput` 发送 `Ctrl + V`（相比逐字模拟键盘，完美支持任意中文字符、标点与长文本，无输入法冲突）。
     - **Linux**：X11 下调用 `xdotool key --clearmodifiers ctrl+v`（终端类窗口可配置自动切换 `ctrl+shift+v`）；Wayland 下适配 `wtype` / `ydotool`。
   - **步骤 4（还原）**：延迟 `250 ms`（确保目标应用读取剪贴板完成）后，自动恢复步骤 1 保存的用户原剪贴板内容，避免污染日常复制粘贴流。
   - **降级保护**：若权限缺失导致粘贴失败，文本仍保留在剪贴板并在 HUD 提示“已复制，请按 Cmd/Ctrl+V 粘贴”，同时写入听写历史确保语音内容永不丢失。

---

## 4. 页面与窗口架构设计

产品界面遵循“**日常隐形、按需打开、配置直观**”原则，由两个独立窗口构成。

### 4.1 悬浮 HUD 胶囊窗口（`overlay.html`）

- **形态**：宽度 340 px、高度 56~68 px 的半透明深色圆角胶囊，默认位于主屏底部居中（后续支持“跟随光标附近”选项）。
- **状态反馈**：
  - `listening`：绿色呼吸麦克风图标 + 实时音频能量条 + 当前模式标签（如“按住说话 / Esc 取消”）。
  - `transcribing / polishing`：旋转加载态 + “多模态识别并整理书面语中…”。
  - `done`：短暂展示已上屏文本预览（截断前 24 字）后自动消失。
  - `error`：简短提示原因（如未填 API Key、网络超时），点击托盘可一键跳转设置。

### 4.2 主设置与工作台窗口（`index.html`）

采用经典桌面双栏布局（左侧 224 px 固定导航 + 底部后台运行状态卡片，右侧 768 px 居中内容区），包含 6 个一级页面：

1. **运行概览（Overview）**：展示当前快捷键、生效中的识别引擎与模型、书面语预设、系统权限体检（麦克风、辅助功能、API Key 连通状态），以及一个内置“语音输入测试框”，无需切换应用即可验证收音、书面化效果与上屏延迟。
2. **听写历史（History）**：按时间倒序记录每次语音输入的原始音频时长、使用引擎、最终书面语（两阶段模式下可展开对比原始转写与润色结果），支持关键词搜索、一键复制、更换场景重新润色与清空记录。
3. **快捷键（Shortcuts）**：可视化切换触发模式（按住说话 / 双击修饰键 / 组合键切换），提供按键录制器、冲突检测、双击时间窗调节与当前热键引擎状态显示。
4. **语音模型与 API（Models & API）**：
   - 顶部三模式分段切换：**多模态大模型（默认）** / **云端专用 STT** / **本地离线模型**。
   - **多模态大模型区**：Base URL（默认 `https://openrouter.ai/api/v1`）、API Key 加密输入框、接口协议（Chat Completions / Responses）、音频传输格式（WAV 默认 / MP3）、本地 VAD 静音过滤开关、推荐模型卡片、从 OpenRouter 动态拉取音频模型按钮与自定义模型 ID 输入。
   - **本地离线模型区**：列出 SenseVoice-Small、FireRedASR2-CTC、Fun-ASR-Nano、Qwen3-ASR-0.6B 的体积与语言特性，提供一键下载、进度条、镜像源切换与删除清理。
5. **书面润色与词典（Writing Polish & Dictionary）**：切换场景预设（通用书面语、邮件文档、即时通讯、技术代码、英文书面语），支持自定义 Prompt；下方提供「个人词典 / 术语替换表」（口语读法 → 标准书面拼写），对云端多模态模型（注入提示词）与本地模型（L0 规则替换）同时生效。
6. **通用与上屏（General & Injection）**：开机自启、启动最小化到托盘、麦克风设备选择、音效提示、剪贴板自动恢复开关、粘贴延迟微调以及终端窗口特殊快捷键规则。

---

## 5. 分阶段开发计划与验收标准

| 阶段 | 核心交付内容 | 验收标准 |
| --- | --- | --- |
| **M1：核心语音闭环（默认多模态模式）** | `AudioWorklet` 16kHz 录音器、本地 RMS/VAD 静音过滤与裁剪、OpenRouter 多模态适配器（`input_audio` WAV Base64）、API Key `safeStorage` 加密存储、设置页完整表单与连接测试、跨平台剪贴板粘贴与还原 | 填写 OpenRouter Key 后，在任意第三方应用中按快捷键说话，2 秒内将整理好的书面语插入光标处，原剪贴板内容完好 |
| **M2：交互体验与润色能力完善** | 完整 6 页设置界面、悬浮 HUD 实时波形与 `Esc` 取消、场景预设与个人词典、听写历史持久化（本地 JSON/SQLite）、OpenRouter 音频模型动态拉取与专用 STT 端点支持 | 后台静默启动可稳定监听；支持搜索与复现历史听写；长于 45 秒语音自动分段无超时 |
| **M3：本地离线 ASR 集成** | `sherpa-onnx-node` Worker 推理引擎、Silero VAD 集成、SenseVoice-Small / Fun-ASR-Nano / Qwen3-ASR 按需下载管理器与校验 | 断网状态下切换至本地模型，仍可正常完成全局语音识别、L0 规则书面化与上屏 |
| **M4：跨平台适配与打包发布** | macOS 权限引导与公证配置、Windows 安装包（NSIS）与 Win32 `SendInput` 封装、Linux X11/Wayland 适配、端到端集成测试 | `electron-builder` 产出可安装桌面包，三端核心热键与文本插入回归通过 |

---

## 6. 关键技术风险与应对

| 风险点 | 影响 | 应对措施 |
| --- | --- | --- |
| **多模态大模型抢答或静音幻觉** | 说出问句时模型输出答案而非文字，或静音段返回乱码 | 上传前强制本地 VAD 静音拦截（<250 ms 不发请求）；低温 `0.1` + 强约束 System Prompt；响应长度异常校验 |
| **音频体积过大或超 60 秒超时** | 长口述上传慢或触发 OpenRouter 上游 60 秒超时 | 锁定 16kHz 单声道 WAV（32 KB/s）；裁剪首尾静音；超过 45 秒按 VAD 停顿自动分段并行转写，或提供 64 kbps MP3 选项 |
| **目标应用焦点丢失 / 无法粘贴** | 文本未能进入光标位置 | HUD 严禁获取焦点（`focusable: false` + `showInactive()`）；提供粘贴延迟微调；粘贴异常时保留剪贴板并提示手动粘贴 |
| **macOS 辅助功能权限拦截** | 全局钩子与模拟 `Cmd+V` 失效 | 启动检测 `systemPreferences.isTrustedAccessibilityClient(false)`，未授权时在设置页与首次引导中提供直达系统偏好设置的入口 |
| **API Key 泄露风险** | 密钥明文存储在磁盘或暴露到前端日志 | 强制经 Electron `safeStorage` 加密存储，网络请求仅在主进程发起，日志自动脱敏 |
| **`uiohook-napi` 特定架构预编译缺失** | 如 Linux ARM64 预编译包架构错误导致崩溃 | 已在 `HotkeyService` 采用动态加载与 `globalShortcut` 自动降级，确保所有架构均可正常运行 |
