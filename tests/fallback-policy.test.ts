import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/defaults'
import {
  LIGHTWEIGHT_OFFLINE_MODEL_ID,
  resolveEffectiveRuntime
} from '../src/shared/policy'
import type { AppSettings } from '../src/shared/types'

function cloneSettings(): AppSettings {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as AppSettings
}

describe('resolveEffectiveRuntime fallback policy', () => {
  it('defaults to lightweight local offline ASR and disables LLM features when API key is missing', () => {
    const settings = cloneSettings()
    settings.asr.provider = 'multimodal-llm'
    settings.asr.multimodal.hasApiKey = false
    settings.polish.mode = 'single-pass-llm'

    const policy = resolveEffectiveRuntime(settings)
    expect(policy.hasApiKey).toBe(false)
    expect(policy.llmEnabled).toBe(false)
    expect(policy.isOfflineFallback).toBe(true)
    expect(policy.effectiveProvider).toBe('local-sherpa')
    expect(policy.effectiveModelId).toBe(LIGHTWEIGHT_OFFLINE_MODEL_ID)
    expect(policy.effectivePolishMode).toBe('rules-only')
    expect(policy.disabledReason).toBeTruthy()
  })

  it('preserves off polish mode even during offline fallback', () => {
    const settings = cloneSettings()
    settings.asr.multimodal.hasApiKey = false
    settings.polish.mode = 'off'

    const policy = resolveEffectiveRuntime(settings)
    expect(policy.effectivePolishMode).toBe('off')
    expect(policy.llmEnabled).toBe(false)
  })

  it('enables multimodal LLM and single-pass polish when API key is configured', () => {
    const settings = cloneSettings()
    settings.asr.provider = 'multimodal-llm'
    settings.asr.multimodal.hasApiKey = true
    settings.asr.multimodal.model = 'google/gemini-2.5-flash-lite'
    settings.polish.mode = 'single-pass-llm'

    const policy = resolveEffectiveRuntime(settings)
    expect(policy.hasApiKey).toBe(true)
    expect(policy.llmEnabled).toBe(true)
    expect(policy.isOfflineFallback).toBe(false)
    expect(policy.effectiveProvider).toBe('multimodal-llm')
    expect(policy.effectiveModelId).toBe('google/gemini-2.5-flash-lite')
    expect(policy.effectivePolishMode).toBe('single-pass-llm')
  })

  it('supports manual switch to local-sherpa while keeping LLM available for optional polish when API key exists', () => {
    const settings = cloneSettings()
    settings.asr.provider = 'local-sherpa'
    settings.asr.multimodal.hasApiKey = true
    settings.asr.local.localModelId = 'firered-asr2-ctc-int8'
    settings.polish.mode = 'two-stage-llm'

    const policy = resolveEffectiveRuntime(settings)
    expect(policy.llmEnabled).toBe(true)
    expect(policy.isOfflineFallback).toBe(false)
    expect(policy.effectiveProvider).toBe('local-sherpa')
    expect(policy.effectiveModelId).toBe('firered-asr2-ctc-int8')
    expect(policy.effectivePolishMode).toBe('two-stage-llm')
  })
})
