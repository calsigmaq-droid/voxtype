import type { AppSettings, EffectiveRuntimePolicy, PolishMode } from './types'

export const LIGHTWEIGHT_OFFLINE_MODEL_ID = 'sensevoice-small-int8' as const

export const LLM_DISABLED_REASON =
  '未配置模型 API Key，当前已自动降级为本地轻量化离线 ASR（SenseVoice-Small），多模态识别与大模型书面润色功能不可用。'

/**
 * Resolves the effective ASR provider, model, and polish mode from current settings.
 * Whenever no API key is configured (including when first-run onboarding was declined),
 * all cloud/LLM features are disabled and the runtime defaults to lightweight local offline ASR.
 */
export function resolveEffectiveRuntime(settings: AppSettings): EffectiveRuntimePolicy {
  const hasApiKey = Boolean(settings.asr.multimodal.hasApiKey)

  if (!hasApiKey) {
    const localModelId = settings.asr.local.localModelId || LIGHTWEIGHT_OFFLINE_MODEL_ID
    const effectivePolishMode: PolishMode = settings.polish.mode === 'off' ? 'off' : 'rules-only'

    return {
      hasApiKey: false,
      llmEnabled: false,
      isOfflineFallback: true,
      effectiveProvider: 'local-sherpa',
      effectiveModelId: localModelId,
      effectivePolishMode,
      disabledReason: LLM_DISABLED_REASON
    }
  }

  const provider = settings.asr.provider
  const effectiveModelId =
    provider === 'multimodal-llm'
      ? settings.asr.multimodal.model
      : provider === 'cloud-stt'
        ? settings.asr.cloudStt.model
        : settings.asr.local.localModelId

  let effectivePolishMode = settings.polish.mode
  if (provider !== 'multimodal-llm' && effectivePolishMode === 'single-pass-llm') {
    effectivePolishMode = 'two-stage-llm'
  }

  return {
    hasApiKey: true,
    llmEnabled: true,
    isOfflineFallback: false,
    effectiveProvider: provider,
    effectiveModelId,
    effectivePolishMode
  }
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim()
  if (!trimmed) return ''
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`
  }
  const prefix = trimmed.slice(0, 9)
  const suffix = trimmed.slice(-4)
  return `${prefix}••••••${suffix}`
}
