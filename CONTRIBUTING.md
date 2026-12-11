# VoxType（语笔）团队贡献指南

欢迎参与 **VoxType（语笔）** 的开发与维护。本文档约定项目治理分工、本地开发流程、代码规范、安全底线以及版本发布标准，帮助团队成员顺畅协作。

## 项目治理与核心贡献

### 项目负责人

- **caishiqian**（项目负责人 / Maintainer）：负责产品愿景、核心需求定义、交互验收、架构决策、版本发布审批以及 `main` 分支的最终代码合入。

### 核心执行者：Manus AI 的重要贡献

VoxType `v0.1.0` 的从零到一工程落地由 **Manus AI** 作为核心执行者主导完成。在项目负责人 **caishiqian** 的需求把控与多轮验收下，Manus AI 承担了首版全链路的方案设计、代码实现与发布构建工作：

- **技术调研与架构设计**：完成桌面端跨应用听写方案选型，对比本地离线 ASR 与云端多模态大模型的体积、延迟与精度，产出 `docs/TECHNICAL_PROPOSAL.md` 与系统架构图 `docs/architecture.png`。
- **交互原型与产品化迭代**：设计并交付可直接在浏览器运行的独立交互式原型 `docs/ui-prototype.html`，随后根据评审意见补全首次启动 API Key 引导、无 Key 本地离线降级策略与通知中心交互。
- **全栈核心代码实现**：以 TypeScript（`.ts`）编写 Electron 45 主进程 8 项核心服务（全局热键、加密配置、通知中心、OpenRouter 多模态客户端、本地 `sherpa-onnx` 离线推理、Electron 45 异步 `ClipboardItem[]` 无痕粘贴注入、历史记录与系统权限自检），以 React 19 + TypeScript（`.tsx`）构建 6 个功能页面、悬浮 HUD 胶囊与 Web Audio 16 kHz PCM 采集模块。
- **离线降级与策略门控**：实现 `src/shared/policy.ts` 统一策略层，在未配置或拒绝填写 API Key 时自动切换至本地轻量化 `SenseVoice-Small INT8` 离线识别，并锁定大模型功能、发出横幅与通知提示。
- **质量保障与跨平台交付**：编写 Vitest 单元与协议集成测试并验证通过；开发 `scripts/after-pack.cjs` 跨平台原生依赖打包钩子与 `.github/workflows/release.yml` 流水线；完成 Windows、macOS（Apple Silicon / Intel）和 Linux（x64 / arm64）多端安装包构建与项目文档编写。

后续团队成员在此基础上迭代新特性、修复缺陷或扩展平台适配时，请沿用现有架构分层与测试门禁。团队同样欢迎成员结合 AI 辅助工具提升开发效率，但提交者需对最终代码的可读性、正确性与安全性负责。

## 开发环境准备

| 依赖 | 最低要求 | 说明 |
| --- | --- | --- |
| Node.js | `>= 22.16.0` | 与 `package.json` 中的 `engines.node` 保持一致 |
| pnpm | `>= 9.0.0` | 团队统一使用 pnpm，请勿提交 `package-lock.json` 或 `yarn.lock` |
| Git | `>= 2.30` | 建议使用 SSH 或已授权的 HTTPS 凭证推送 |

克隆仓库并启动开发模式：

```bash
git clone https://github.com/calsigmaq-droid/voxtype.git
cd voxtype
pnpm install
pnpm dev
```

Linux 开发者如需在本地测试跨应用自动粘贴，请预先安装 `xdotool`（X11 环境）或 `wtype`（Wayland 环境）。

## 代码结构与开发约定

项目严格区分主进程/核心逻辑与界面层文件后缀，新增文件请遵循以下边界：

| 目录 | 语言与职责 | 修改注意事项 |
| --- | --- | --- |
| `src/shared/` | `.ts` 共享类型、默认模型列表、WAV/VAD 编码、L0 规则与策略门控 | 任何新增配置项、IPC 数据结构或离线降级规则都应先在此定义 |
| `src/preload/` | `.ts` 受控 IPC 桥接（`contextIsolation: true`） | 禁止向渲染进程直接暴露 `ipcRenderer` 或 Node.js 原生模块 |
| `src/main/` | `.ts` Electron 主进程总控与 `services/` 下的 8 项核心服务 | 密钥必须通过 Electron `safeStorage` 加密存取，禁止明文落盘 |
| `src/renderer/` | `.tsx` React 主界面页面、组件与悬浮 HUD 胶囊；`.ts` 音频采集器 | 状态逻辑尽量保持单一数据流，大模型锁定态统一读取 `src/shared/policy.ts` 计算结果 |
| `tests/` | `.ts` Vitest 单元测试与协议集成测试 | 修改核心算法、策略门控或外部 API 协议时必须同步补充测试 |
| `docs/` | 技术方案、架构图与独立 HTML 原型 | 重大交互或页面结构变更建议同步更新 `docs/ui-prototype.html` |

## 分支管理与提交流程

### 1. 分支命名

`main` 为受保护主干分支，团队成员禁止直接向 `main` 强制推送（`force push`）。所有变更需基于最新 `main` 拉取功能分支：

- 新功能：`feat/<简短英文描述>`，例如 `feat/custom-prompt-import`
- 缺陷修复：`fix/<简短英文描述>`，例如 `fix/wayland-paste-fallback`
- 文档更新：`docs/<简短英文描述>`，例如 `docs/update-mac-permission-guide`
- 重构与工程化：`refactor/<描述>`、`chore/<描述>`、`test/<描述>`

### 2. Commit Message 规范

提交信息采用 Conventional Commits 格式：

```text
<type>(<scope>): <简明扼要的变更说明>
```

常用 `type` 包括 `feat`、`fix`、`docs`、`refactor`、`test`、`build`、`chore`。示例：

- `feat(asr): support custom local whisper onnx model path`
- `fix(injector): restore clipboard image format on windows`
- `docs(contributing): clarify release checklist`

### 3. Pull Request 与 Code Review

1. 提交 PR 前，先将分支变基或合并到最新的 `main`，解决全部冲突。
2. PR 描述中写清变更背景、核心改动点、自测环境（操作系统与 Node 版本）以及界面变更截图（如有 UI 改动）。
3. 至少获得项目负责人 **caishiqian** 或其指定评审人批准，且全部检查通过后方可合入 `main`。

## 提交前必过检查清单

发起 PR 前，请在本地完整执行以下命令并确认全部零错误通过：

```bash
# 1. 主进程、预加载脚本与渲染进程严格类型检查
pnpm typecheck

# 2. 单元测试与协议集成测试
pnpm test

# 3. 生产构建验证
pnpm build
```

同时请逐项核对以下安全与仓库整洁红线：

- **禁止提交密钥**：绝不将真实 OpenRouter / OpenAI API Key、个人 `.env` 文件或系统凭证提交到 Git 历史。
- **禁止提交大体积产物**：模型权重文件（`.onnx`、`.bin`）、`dist/` 安装包、`out/` 编译产物和 `*.tsbuildinfo` 已在 `.gitignore` 中排除，请勿强制追踪。
- **保持零回归**：涉及全局热键、剪贴板恢复或无 API Key 降级链路时，务必在本地桌面环境验证录音、取消（`Esc`）与上屏还原全流程。

## Issue 协作规范

- **提交 Bug**：请写明操作系统与 CPU 架构（如 macOS arm64、Windows x64、Ubuntu 24.04 X11）、VoxType 版本号、当前识别模式（云端多模态或本地离线）、复现步骤以及通知中心或控制台的报错信息。
- **提出新需求（Feature Request）**：请说明具体使用场景、目标桌面应用和预期交互，便于项目负责人评估优先级与架构影响。

## 版本发布流程

1. 项目负责人 **caishiqian** 确认发布范围后，更新 `package.json` 中的 `version` 字段并合入 `main`。
2. 基于目标提交创建语义化版本标签并推送（例如 `git tag v0.1.0 && git push origin v0.1.0`）。
3. 通过 `.github/workflows/release.yml` 或本地 `pnpm dist:win`、`pnpm dist:mac`、`pnpm dist:linux` 构建三端安装包。
4. 在 GitHub Releases 页面上传各平台安装包与 `SHA256SUMS.txt` 校验文件，写明版本变更日志、安装注意事项与权限说明。
