import type {
  AppNotification,
  AppSettings,
  AudioSubmitPayload,
  ConnectionTestResult,
  DictationResult,
  DictationStatus,
  HistoryRecord,
  LocalModelId,
  LocalModelRuntimeState,
  ModelCatalogItem,
  MultimodalModelCatalogItem,
  PermissionDiagnostics,
  PolishPresetId
} from '@shared/types'

export interface VoxTypeBridgeApi {
  getSettings: () => Promise<AppSettings>
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  saveApiKey: (payload: { baseUrl: string; apiKey: string; model?: string }) => Promise<AppSettings>
  clearApiKey: () => Promise<AppSettings>
  testApiKey: (payload: { baseUrl: string; apiKey?: string }) => Promise<ConnectionTestResult>
  fetchAudioModels: (payload: { baseUrl: string; apiKey?: string }) => Promise<MultimodalModelCatalogItem[]>
  completeOnboarding: (payload: { baseUrl: string; apiKey: string; model?: string }) => Promise<AppSettings>
  declineOnboarding: () => Promise<AppSettings>

  getStatus: () => Promise<DictationStatus>
  onStatusChange: (listener: (status: DictationStatus) => void) => () => void

  getNotifications: () => Promise<AppNotification[]>
  onNotificationsChange: (listener: (list: AppNotification[]) => void) => () => void
  markNotificationRead: (id: string) => Promise<AppNotification[]>
  markAllNotificationsRead: () => Promise<AppNotification[]>
  clearNotifications: () => Promise<AppNotification[]>

  getHistory: () => Promise<HistoryRecord[]>
  onHistoryChange: (listener: (list: HistoryRecord[]) => void) => () => void
  deleteHistory: (id: string) => Promise<HistoryRecord[]>
  clearHistory: () => Promise<HistoryRecord[]>
  repolishHistory: (payload: { id: string; presetId: PolishPresetId }) => Promise<HistoryRecord>

  getModelCatalog: () => Promise<ModelCatalogItem[]>
  getLocalModelStates: () => Promise<LocalModelRuntimeState[]>
  onLocalModelStateChange: (listener: (states: LocalModelRuntimeState[]) => void) => () => void
  downloadLocalModel: (id: LocalModelId) => Promise<LocalModelRuntimeState>
  deleteLocalModel: (id: LocalModelId) => Promise<LocalModelRuntimeState[]>

  checkPermissions: () => Promise<PermissionDiagnostics>
  openPermissionSettings: (target: 'accessibility' | 'microphone') => Promise<void>

  onAudioCaptureStart: (listener: (opts: { deviceId: string; sandboxOnly?: boolean }) => void) => () => void
  onAudioCaptureStop: (listener: () => void) => () => void
  onAudioCaptureCancel: (listener: () => void) => () => void
  sendAudioLevel: (level: number) => void
  submitAudio: (payload: AudioSubmitPayload) => Promise<DictationResult>

  toggleDictation: (sandboxOnly?: boolean) => Promise<DictationStatus>
  simulateDictation: (rawSpokenText: string, sandboxOnly?: boolean) => Promise<DictationResult>
  copyText: (text: string) => Promise<void>

  showMainWindow: () => Promise<void>
  hideMainWindow: () => Promise<void>
}

declare global {
  interface Window {
    voxtype: VoxTypeBridgeApi
  }
}
