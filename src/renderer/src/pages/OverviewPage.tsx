import { useState } from 'react'
import {
  AlertTriangle,
  BookText,
  Cpu,
  KeyRound,
  Keyboard,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles
} from 'lucide-react'
import { POLISH_PRESETS } from '@shared/defaults'
import { resolveEffectiveRuntime } from '@shared/policy'
import type {
  AppSettings,
  DictationResult,
  DictationStatus,
  PermissionDiagnostics
} from '@shared/types'

interface OverviewPageProps {
  settings: AppSettings
  status: DictationStatus
  diagnostics: PermissionDiagnostics | null
  sandboxText: string
  sandboxMeta: string
  onSandboxTextChange: (val: string) => void
  onRefreshDiagnostics: () => Promise<void>
  onOpenPermissionSettings: (target: 'accessibility' | 'microphone') => Promise<void>
  onGoConfigureApiKey: () => void
  onGoLocalModels: () => void
  onToggleRealSandboxDictation: () => Promise<void>
  onRunSimulatedDictation: (rawSpoken: string) => Promise<DictationResult>
}

export function OverviewPage({
  settings,
  status,
  diagnostics,
  sandboxText,
  sandboxMeta,
  onSandboxTextChange,
  onRefreshDiagnostics,
  onOpenPermissionSettings,
  onGoConfigureApiKey,
  onGoLocalModels,
  onToggleRealSandboxDictation,
  onRunSimulatedDictation
}: OverviewPageProps): React.JSX.Element {
  const [simulating, setSimulating] = useState(false)
  const policy = resolveEffectiveRuntime(settings)
  const activePreset = POLISH_PRESETS[settings.polish.presetId]

  const hotkeySummary =
    settings.hotkey.triggerMode === 'push-to-talk'
      ? `按住 ${settings.hotkey.holdKeyLabel}`
      : settings.hotkey.triggerMode === 'double-tap'
        ? `双击 ${settings.hotkey.holdKeyLabel}`
        : settings.hotkey.accelerator

  const handleSimulate = async (): Promise<void> => {
    setSimulating(true)
    try {
      await onRunSimulatedDictation(
        '嗯，那个，我们今天把语笔桌面端的Electron和TypeScript架构确认一下，然后明天上午十点同步评审。'
      )
    } finally {
      setSimulating(false)
    }
  }

  return (
    <div className="space-y-5">
      {policy.isOfflineFallback && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="text-xs leading-relaxed text-amber-900">
              <div className="font-semibold">当前处于本地轻量化离线模式（大模型功能已禁用）</div>
              <p className="mt-0.5">
                未配置模型 API Key，已自动回退至本地离线 ASR（SenseVoice-Small）与本地 L0
                基础规则清洗。多模态一步直出与智能场景润色需配置 API Key 后解锁。
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onGoLocalModels}
              className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
            >
              管理离线模型
            </button>
            <button
              type="button"
              onClick={onGoConfigureApiKey}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <KeyRound className="h-3.5 w-3.5" />
              配置 API Key
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Keyboard className="h-3.5 w-3.5" />
            全局快捷键
          </div>
          <div className="mt-2 truncate font-mono text-sm font-semibold text-slate-900">
            {hotkeySummary}
          </div>
          <div className="mt-1 text-xs text-slate-500">监听引擎：{status.hotkeyBackend}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Cpu className="h-3.5 w-3.5" />
            当前生效识别引擎
          </div>
          <div className="mt-2 truncate font-mono text-sm font-semibold text-slate-900">
            {policy.effectiveModelId}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {policy.effectiveProvider === 'multimodal-llm'
              ? 'OpenRouter 多模态一步直出'
              : policy.effectiveProvider === 'cloud-stt'
                ? 'OpenRouter 专用 STT'
                : '本地轻量化离线 ONNX'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <BookText className="h-3.5 w-3.5" />
            书面语处理
          </div>
          <div className="mt-2 text-sm font-semibold text-slate-900">
            {policy.llmEnabled ? activePreset.name : '本地 L0 规则清洗'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {policy.llmEnabled ? `模式：${policy.effectivePolishMode}` : '大模型润色未解锁'}
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">系统就绪体检</h2>
            <p className="text-xs text-slate-500">
              检查 API Key、麦克风、系统辅助功能与自动上屏依赖状态
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshDiagnostics()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重新检测
          </button>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          <div className="flex items-center justify-between py-2.5">
            <div>
              <div className="font-medium text-slate-800">模型 API Key（OpenRouter / OpenAI 兼容）</div>
              <div className="text-slate-500">
                Base URL：{settings.asr.multimodal.baseUrl}
                {diagnostics?.safeStorageAvailable ? ' · 已启用 safeStorage 加密' : ''}
              </div>
            </div>
            {policy.hasApiKey ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                已配置
              </span>
            ) : (
              <button
                type="button"
                onClick={onGoConfigureApiKey}
                className="rounded-md bg-amber-100 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-200"
              >
                未配置（点击填写）
              </button>
            )}
          </div>

          <div className="flex items-center justify-between py-2.5">
            <div>
              <div className="font-medium text-slate-800">本地离线轻量化模型（{settings.asr.local.localModelId}）</div>
              <div className="text-slate-500">断网或未填 API Key 时的默认兜底语音引擎</div>
            </div>
            {diagnostics?.localModelReady ? (
              <span className="rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-700">
                已下载就绪
              </span>
            ) : (
              <button
                type="button"
                onClick={onGoLocalModels}
                className="rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
              >
                按需下载 (~230MB)
              </button>
            )}
          </div>

          <div className="flex items-center justify-between py-2.5">
            <div>
              <div className="font-medium text-slate-800">跨应用自动粘贴通道</div>
              <div className="text-slate-500">
                当前平台通道：{diagnostics?.pasteToolName ?? '检测中...'}
              </div>
            </div>
            {diagnostics?.pasteToolAvailable ? (
              <span className="rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-700">
                可用
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void onOpenPermissionSettings('accessibility')}
                className="rounded-md bg-amber-100 px-2.5 py-1 font-medium text-amber-800"
              >
                前往授权
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">内置语音试写区</h2>
            <p className="text-xs text-slate-500">
              可点击右侧按钮进行真实麦克风试录，或一键模拟“口语 → 书面语”处理流程
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void onToggleRealSandboxDictation()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                status.phase === 'listening'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {status.phase === 'listening' ? '停止麦克风收音' : '麦克风试录'}
            </button>
            <button
              type="button"
              disabled={simulating}
              onClick={() => void handleSimulate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {simulating ? '处理中...' : '模拟口语转书面语'}
            </button>
          </div>
        </div>

        <textarea
          rows={4}
          value={sandboxText}
          onChange={(e) => onSandboxTextChange(e.target.value)}
          placeholder="点击「麦克风试录」或「模拟口语转书面语」，或者在任意第三方桌面应用中按下全局快捷键直接说话..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
        />
        <div className="mt-2 text-xs text-slate-500">
          {sandboxMeta || '提示：全局触发时，上屏后会自动恢复原有剪贴板内容，不会打断日常复制流。'}
        </div>
      </section>
    </div>
  )
}
