export type TriggerMode = 'push-to-talk' | 'toggle' | 'double-tap'

export type DictationPhase =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'polishing'
  | 'inserting'
  | 'done'
  | 'error'

export type AsrProvider = 'multimodal-llm' | 'cloud-stt' | 'local-sherpa'

export type LocalModelId =
  | 'sensevoice-small-int8'
  | 'firered-asr2-ctc-int8'
  | 'funasr-nano-int8'
  | 'qwen3-asr-0.6b-int8'

export type AudioTransportFormat = 'wav' | 'mp3'

export type PolishMode = 'single-pass-llm' | 'rules-only' | 'two-stage-llm' | 'off'

export type PolishPresetId =
  | 'general-written'
  | 'email-doc'
  | 'instant-chat'
  | 'tech-code'
  | 'english-written'

export type NotificationLevel = 'info' | 'warning' | 'success' | 'error'

export type NotificationActionType = 'open-models' | 'open-local-models' | 'open-onboarding' | 'open-general'

export interface AppNotification {
  id: string
  level: NotificationLevel
  title: string
  message: string
  createdAt: number
  read: boolean
  code?: string
  actionLabel?: string
  actionType?: NotificationActionType
}

export interface OnboardingState {
  completed: boolean
  declinedApiKey: boolean
  completedAt?: number
}

export interface HotkeyConfig {
  triggerMode: TriggerMode
  accelerator: string
  holdKeyCode: number
  holdKeyLabel: string
  doubleTapIntervalMs: number
  autoFallbackToGlobalShortcut: boolean
}

export interface MultimodalLlmConfig {
  baseUrl: string
  /** Masked preview sent to renderer; real secret stored via Electron safeStorage */
  apiKeyMasked: string
  hasApiKey: boolean
  model: string
  apiProtocol: 'chat-completions' | 'responses'
  audioFormat: AudioTransportFormat
  temperature: number
  timeoutMs: number
  enableVadGate: boolean
  trimSilence: boolean
}

export interface CloudSttConfig {
  model: string
  audioFormat: AudioTransportFormat
  language: 'auto' | 'zh' | 'en' | 'ja' | 'ko'
}

export interface LocalAsrConfig {
  localModelId: LocalModelId
  enableVad: boolean
  language: 'auto' | 'zh' | 'en' | 'ja' | 'ko' | 'yue'
  numThreads: number
  useChinaMirror: boolean
  idleUnloadMinutes: number
}

export interface AsrConfig {
  provider: AsrProvider
  multimodal: MultimodalLlmConfig
  cloudStt: CloudSttConfig
  local: LocalAsrConfig
}

export interface DictionaryEntry {
  id: string
  spoken: string
  written: string
  caseSensitive?: boolean
}

export interface PolishConfig {
  mode: PolishMode
  presetId: PolishPresetId
  customSystemPrompt: string
  removeFillers: boolean
  normalizeSpacing: boolean
  llmModel: string
  timeoutMs: number
  dictionary: DictionaryEntry[]
}

export interface InjectionConfig {
  strategy: 'clipboard-paste' | 'copy-only'
  restoreClipboard: boolean
  pasteDelayMs: number
  clipboardRestoreDelayMs: number
  linuxTerminalShiftPaste: boolean
}

export interface GeneralConfig {
  launchAtLogin: boolean
  startMinimizedToTray: boolean
  showFloatingHud: boolean
  playSoundCues: boolean
  audioDeviceId: string
}

export interface AppSettings {
  onboarding: OnboardingState
  hotkey: HotkeyConfig
  asr: AsrConfig
  polish: PolishConfig
  injection: InjectionConfig
  general: GeneralConfig
}

export interface EffectiveRuntimePolicy {
  hasApiKey: boolean
  llmEnabled: boolean
  isOfflineFallback: boolean
  effectiveProvider: AsrProvider
  effectiveModelId: string
  effectivePolishMode: PolishMode
  disabledReason?: string
}

export interface MultimodalModelCatalogItem {
  id: string
  name: string
  provider: string
  recommended?: boolean
  supportedFormats: AudioTransportFormat[]
  pricingHint: string
  description: string
}

export interface CloudSttModelCatalogItem {
  id: string
  name: string
  provider: string
  recommended?: boolean
  description: string
}

export interface ModelCatalogItem {
  id: LocalModelId
  name: string
  family: string
  sourceUrl: string
  downloadUrl: string
  mirrorUrl: string
  archiveDirName: string
  languages: string[]
  sizeLabel: string
  ramLabel: string
  speedTier: 'ultra-fast' | 'fast' | 'balanced'
  recommended?: boolean
  description: string
}

export interface LocalModelRuntimeState {
  id: LocalModelId
  installed: boolean
  downloading: boolean
  progress: number
  diskPath?: string
  error?: string
}

export interface DictationStatus {
  phase: DictationPhase
  hotkeyBackend: 'uiohook' | 'globalShortcut' | 'disabled'
  activeProvider: AsrProvider
  activeModelId: string
  llmEnabled: boolean
  isOfflineFallback: boolean
  partialText?: string
  finalText?: string
  errorMessage?: string
  audioLevel?: number
  updatedAt: number
}

export interface HistoryRecord {
  id: string
  createdAt: number
  durationMs: number
  rawText: string
  polishedText: string
  provider: AsrProvider
  modelId: string
  presetId: PolishPresetId
  inserted: boolean
  targetApp?: string
}

export interface ConnectionTestResult {
  ok: boolean
  latencyMs: number
  message: string
  audioModelCount?: number
  models?: MultimodalModelCatalogItem[]
}

export interface PermissionDiagnostics {
  platform: NodeJS.Platform
  apiKeyConfigured: boolean
  safeStorageAvailable: boolean
  accessibilityGranted: boolean | 'unknown'
  microphoneStatus: 'granted' | 'denied' | 'not-determined' | 'unknown'
  pasteToolAvailable: boolean
  pasteToolName: string
  localModelReady: boolean
  activeLocalModelId: LocalModelId
}

export interface AudioSubmitPayload {
  pcmInt16Base64: string
  sampleRate: number
  durationMs: number
  sandboxOnly?: boolean
}

export interface DictationResult {
  ok: boolean
  rawText: string
  polishedText: string
  inserted: boolean
  provider: AsrProvider
  modelId: string
  durationMs: number
  errorMessage?: string
}

export const IPC_CHANNELS = {
  SETTINGS_GET: 'voxtype:settings:get',
  SETTINGS_UPDATE: 'voxtype:settings:update',
  API_KEY_SAVE: 'voxtype:api-key:save',
  API_KEY_CLEAR: 'voxtype:api-key:clear',
  API_KEY_TEST: 'voxtype:api-key:test',
  API_MODELS_FETCH: 'voxtype:api-models:fetch',
  ONBOARDING_COMPLETE: 'voxtype:onboarding:complete',
  ONBOARDING_DECLINE: 'voxtype:onboarding:decline',
  STATUS_GET: 'voxtype:status:get',
  STATUS_CHANGED: 'voxtype:status:changed',
  NOTIFICATIONS_LIST: 'voxtype:notifications:list',
  NOTIFICATIONS_CHANGED: 'voxtype:notifications:changed',
  NOTIFICATIONS_MARK_READ: 'voxtype:notifications:mark-read',
  NOTIFICATIONS_MARK_ALL_READ: 'voxtype:notifications:mark-all-read',
  NOTIFICATIONS_CLEAR: 'voxtype:notifications:clear',
  HISTORY_LIST: 'voxtype:history:list',
  HISTORY_CHANGED: 'voxtype:history:changed',
  HISTORY_DELETE: 'voxtype:history:delete',
  HISTORY_CLEAR: 'voxtype:history:clear',
  HISTORY_REPOLISH: 'voxtype:history:repolish',
  MODELS_CATALOG: 'voxtype:models:catalog',
  MODELS_LOCAL_STATES: 'voxtype:models:local-states',
  MODELS_LOCAL_STATE_CHANGED: 'voxtype:models:local-state-changed',
  MODELS_DOWNLOAD: 'voxtype:models:download',
  MODELS_DELETE: 'voxtype:models:delete',
  PERMISSIONS_CHECK: 'voxtype:permissions:check',
  PERMISSIONS_OPEN_SETTINGS: 'voxtype:permissions:open-settings',
  AUDIO_CAPTURE_START: 'voxtype:audio:capture-start',
  AUDIO_CAPTURE_STOP: 'voxtype:audio:capture-stop',
  AUDIO_CAPTURE_CANCEL: 'voxtype:audio:capture-cancel',
  AUDIO_LEVEL_UPDATE: 'voxtype:audio:level-update',
  AUDIO_SUBMIT: 'voxtype:audio:submit',
  DICTATION_TOGGLE: 'voxtype:dictation:toggle',
  DICTATION_SIMULATE: 'voxtype:dictation:simulate',
  CLIPBOARD_COPY: 'voxtype:clipboard:copy',
  WINDOW_SHOW_MAIN: 'voxtype:window:show-main',
  WINDOW_HIDE_MAIN: 'voxtype:window:hide-main'
} as const
