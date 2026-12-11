import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC_CHANNELS,
  type AppNotification,
  type AppSettings,
  type AudioSubmitPayload,
  type ConnectionTestResult,
  type DictationResult,
  type DictationStatus,
  type HistoryRecord,
  type LocalModelId,
  type LocalModelRuntimeState,
  type ModelCatalogItem,
  type MultimodalModelCatalogItem,
  type PermissionDiagnostics,
  type PolishPresetId
} from '@shared/types'
import type { VoxTypeBridgeApi } from './index.d'

const api: VoxTypeBridgeApi = {
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET) as Promise<AppSettings>,
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch) as Promise<AppSettings>,
  saveApiKey: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.API_KEY_SAVE, payload) as Promise<AppSettings>,
  clearApiKey: () => ipcRenderer.invoke(IPC_CHANNELS.API_KEY_CLEAR) as Promise<AppSettings>,
  testApiKey: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.API_KEY_TEST, payload) as Promise<ConnectionTestResult>,
  fetchAudioModels: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.API_MODELS_FETCH, payload) as Promise<
      MultimodalModelCatalogItem[]
    >,
  completeOnboarding: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.ONBOARDING_COMPLETE, payload) as Promise<AppSettings>,
  declineOnboarding: () =>
    ipcRenderer.invoke(IPC_CHANNELS.ONBOARDING_DECLINE) as Promise<AppSettings>,

  getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.STATUS_GET) as Promise<DictationStatus>,
  onStatusChange: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, status: DictationStatus): void => {
      listener(status)
    }
    ipcRenderer.on(IPC_CHANNELS.STATUS_CHANGED, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.STATUS_CHANGED, handler)
  },

  getNotifications: () =>
    ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATIONS_LIST) as Promise<AppNotification[]>,
  onNotificationsChange: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, list: AppNotification[]): void => {
      listener(list)
    }
    ipcRenderer.on(IPC_CHANNELS.NOTIFICATIONS_CHANGED, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.NOTIFICATIONS_CHANGED, handler)
  },
  markNotificationRead: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATIONS_MARK_READ, id) as Promise<AppNotification[]>,
  markAllNotificationsRead: () =>
    ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATIONS_MARK_ALL_READ) as Promise<AppNotification[]>,
  clearNotifications: () =>
    ipcRenderer.invoke(IPC_CHANNELS.NOTIFICATIONS_CLEAR) as Promise<AppNotification[]>,

  getHistory: () => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_LIST) as Promise<HistoryRecord[]>,
  onHistoryChange: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, list: HistoryRecord[]): void => {
      listener(list)
    }
    ipcRenderer.on(IPC_CHANNELS.HISTORY_CHANGED, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.HISTORY_CHANGED, handler)
  },
  deleteHistory: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.HISTORY_DELETE, id) as Promise<HistoryRecord[]>,
  clearHistory: () => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_CLEAR) as Promise<HistoryRecord[]>,
  repolishHistory: (payload: { id: string; presetId: PolishPresetId }) =>
    ipcRenderer.invoke(IPC_CHANNELS.HISTORY_REPOLISH, payload) as Promise<HistoryRecord>,

  getModelCatalog: () =>
    ipcRenderer.invoke(IPC_CHANNELS.MODELS_CATALOG) as Promise<ModelCatalogItem[]>,
  getLocalModelStates: () =>
    ipcRenderer.invoke(IPC_CHANNELS.MODELS_LOCAL_STATES) as Promise<LocalModelRuntimeState[]>,
  onLocalModelStateChange: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      states: LocalModelRuntimeState[]
    ): void => {
      listener(states)
    }
    ipcRenderer.on(IPC_CHANNELS.MODELS_LOCAL_STATE_CHANGED, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.MODELS_LOCAL_STATE_CHANGED, handler)
  },
  downloadLocalModel: (id: LocalModelId) =>
    ipcRenderer.invoke(IPC_CHANNELS.MODELS_DOWNLOAD, id) as Promise<LocalModelRuntimeState>,
  deleteLocalModel: (id: LocalModelId) =>
    ipcRenderer.invoke(IPC_CHANNELS.MODELS_DELETE, id) as Promise<LocalModelRuntimeState[]>,

  checkPermissions: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_CHECK) as Promise<PermissionDiagnostics>,
  openPermissionSettings: (target) =>
    ipcRenderer.invoke(IPC_CHANNELS.PERMISSIONS_OPEN_SETTINGS, target) as Promise<void>,

  onAudioCaptureStart: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      opts: { deviceId: string; sandboxOnly?: boolean }
    ): void => {
      listener(opts)
    }
    ipcRenderer.on(IPC_CHANNELS.AUDIO_CAPTURE_START, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_CAPTURE_START, handler)
  },
  onAudioCaptureStop: (listener) => {
    const handler = (): void => {
      listener()
    }
    ipcRenderer.on(IPC_CHANNELS.AUDIO_CAPTURE_STOP, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_CAPTURE_STOP, handler)
  },
  onAudioCaptureCancel: (listener) => {
    const handler = (): void => {
      listener()
    }
    ipcRenderer.on(IPC_CHANNELS.AUDIO_CAPTURE_CANCEL, handler)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_CAPTURE_CANCEL, handler)
  },
  sendAudioLevel: (level: number) => {
    ipcRenderer.send(IPC_CHANNELS.AUDIO_LEVEL_UPDATE, level)
  },
  submitAudio: (payload: AudioSubmitPayload) =>
    ipcRenderer.invoke(IPC_CHANNELS.AUDIO_SUBMIT, payload) as Promise<DictationResult>,

  toggleDictation: (sandboxOnly?: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.DICTATION_TOGGLE, sandboxOnly) as Promise<DictationStatus>,
  simulateDictation: (rawSpokenText: string, sandboxOnly?: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.DICTATION_SIMULATE, {
      rawSpokenText,
      sandboxOnly
    }) as Promise<DictationResult>,
  copyText: (text: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_COPY, text) as Promise<void>,

  showMainWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SHOW_MAIN) as Promise<void>,
  hideMainWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_HIDE_MAIN) as Promise<void>
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('voxtype', api)
} else {
  ;(globalThis as unknown as { voxtype: VoxTypeBridgeApi }).voxtype = api
}
