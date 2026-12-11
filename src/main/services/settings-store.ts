import { safeStorage } from 'electron'
import Store from 'electron-store'
import { DEFAULT_SETTINGS, OPENROUTER_DEFAULT_BASE_URL } from '@shared/defaults'
import { maskApiKey } from '@shared/policy'
import type { AppSettings } from '@shared/types'

interface PersistedShape {
  settings: AppSettings
  apiKeyEncryptedBase64?: string
  apiKeyPlainFallback?: string
}

export class SettingsService {
  private readonly store: Store<PersistedShape>

  constructor() {
    this.store = new Store<PersistedShape>({
      name: 'voxtype-settings-v2',
      defaults: {
        settings: DEFAULT_SETTINGS
      }
    })
  }

  isSafeStorageAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  getApiKey(): string {
    const encrypted = this.store.get('apiKeyEncryptedBase64')
    if (encrypted && this.isSafeStorageAvailable()) {
      try {
        return safeStorage.decryptString(Buffer.from(encrypted, 'base64')).trim()
      } catch {
        return ''
      }
    }
    const fallback = this.store.get('apiKeyPlainFallback')
    return typeof fallback === 'string' ? fallback.trim() : ''
  }

  setApiKey(rawKey: string): void {
    const trimmed = rawKey.trim()
    if (!trimmed) {
      this.store.delete('apiKeyEncryptedBase64')
      this.store.delete('apiKeyPlainFallback')
      return
    }

    if (this.isSafeStorageAvailable()) {
      const encrypted = safeStorage.encryptString(trimmed).toString('base64')
      this.store.set('apiKeyEncryptedBase64', encrypted)
      this.store.delete('apiKeyPlainFallback')
    } else {
      // Fallback for headless Linux environments without a keyring daemon
      this.store.set('apiKeyPlainFallback', trimmed)
      this.store.delete('apiKeyEncryptedBase64')
    }
  }

  getAll(): AppSettings {
    const raw = this.store.get('settings') ?? DEFAULT_SETTINGS
    const apiKey = this.getApiKey()
    const hasApiKey = apiKey.length > 0

    return {
      onboarding: { ...DEFAULT_SETTINGS.onboarding, ...raw.onboarding },
      hotkey: { ...DEFAULT_SETTINGS.hotkey, ...raw.hotkey },
      asr: {
        provider: raw.asr?.provider ?? DEFAULT_SETTINGS.asr.provider,
        multimodal: {
          ...DEFAULT_SETTINGS.asr.multimodal,
          ...raw.asr?.multimodal,
          baseUrl: raw.asr?.multimodal?.baseUrl || OPENROUTER_DEFAULT_BASE_URL,
          hasApiKey,
          apiKeyMasked: hasApiKey ? maskApiKey(apiKey) : ''
        },
        cloudStt: { ...DEFAULT_SETTINGS.asr.cloudStt, ...raw.asr?.cloudStt },
        local: { ...DEFAULT_SETTINGS.asr.local, ...raw.asr?.local }
      },
      polish: {
        ...DEFAULT_SETTINGS.polish,
        ...raw.polish,
        dictionary: Array.isArray(raw.polish?.dictionary)
          ? raw.polish.dictionary
          : DEFAULT_SETTINGS.polish.dictionary
      },
      injection: { ...DEFAULT_SETTINGS.injection, ...raw.injection },
      general: { ...DEFAULT_SETTINGS.general, ...raw.general }
    }
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const current = this.getAll()
    const next: AppSettings = {
      onboarding: patch.onboarding
        ? { ...current.onboarding, ...patch.onboarding }
        : current.onboarding,
      hotkey: patch.hotkey ? { ...current.hotkey, ...patch.hotkey } : current.hotkey,
      asr: patch.asr
        ? {
            provider: patch.asr.provider ?? current.asr.provider,
            multimodal: patch.asr.multimodal
              ? { ...current.asr.multimodal, ...patch.asr.multimodal }
              : current.asr.multimodal,
            cloudStt: patch.asr.cloudStt
              ? { ...current.asr.cloudStt, ...patch.asr.cloudStt }
              : current.asr.cloudStt,
            local: patch.asr.local
              ? { ...current.asr.local, ...patch.asr.local }
              : current.asr.local
          }
        : current.asr,
      polish: patch.polish ? { ...current.polish, ...patch.polish } : current.polish,
      injection: patch.injection ? { ...current.injection, ...patch.injection } : current.injection,
      general: patch.general ? { ...current.general, ...patch.general } : current.general
    }

    this.store.set('settings', next)
    return this.getAll()
  }
}
