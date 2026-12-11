import { existsSync } from 'fs'
import { join } from 'path'
import {
  app,
  BrowserWindow,
  clipboard,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  Tray
} from 'electron'
import { is } from '@electron-toolkit/utils'
import { MODEL_CATALOG, POLISH_PRESETS } from '@shared/defaults'
import {
  LIGHTWEIGHT_OFFLINE_MODEL_ID,
  LLM_DISABLED_REASON,
  resolveEffectiveRuntime
} from '@shared/policy'
import { applyRuleBasedPolish } from '@shared/text-rules'
import {
  IPC_CHANNELS,
  type AppNotification,
  type AppSettings,
  type AudioSubmitPayload,
  type DictationResult,
  type DictationStatus,
  type HistoryRecord,
  type LocalModelId,
  type LocalModelRuntimeState,
  type PolishPresetId
} from '@shared/types'
import { trimSilenceAndCheckSpeech } from '@shared/wav-encoder'
import { HistoryService } from './services/history-store'
import { HotkeyService } from './services/hotkey-service'
import { LocalAsrService } from './services/local-asr-service'
import { NotificationService } from './services/notification-service'
import { OpenRouterClient } from './services/openrouter-client'
import { PermissionService } from './services/permission-service'
import { SettingsService } from './services/settings-store'
import { TextInjectorService } from './services/text-injector'

const settingsService = new SettingsService()
const hotkeyService = new HotkeyService()
const openRouterClient = new OpenRouterClient()
const textInjector = new TextInjectorService()
const permissionService = new PermissionService()

let mainWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let idleResetTimer: NodeJS.Timeout | null = null
let localAsrService: LocalAsrService
let notificationService: NotificationService
let historyService: HistoryService

function sendToAllWindows(channel: string, payload: unknown): void {
  for (const win of [mainWindow, overlayWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload)
    }
  }
}

let currentStatus: DictationStatus = buildBaseStatus(settingsService.getAll(), 'disabled')

function buildBaseStatus(
  settings: AppSettings,
  backend: DictationStatus['hotkeyBackend']
): DictationStatus {
  const policy = resolveEffectiveRuntime(settings)
  return {
    phase: 'idle',
    hotkeyBackend: backend,
    activeProvider: policy.effectiveProvider,
    activeModelId: policy.effectiveModelId,
    llmEnabled: policy.llmEnabled,
    isOfflineFallback: policy.isOfflineFallback,
    updatedAt: Date.now()
  }
}

function broadcastStatus(patch: Partial<DictationStatus>): DictationStatus {
  const settings = settingsService.getAll()
  const policy = resolveEffectiveRuntime(settings)
  currentStatus = {
    ...currentStatus,
    activeProvider: policy.effectiveProvider,
    activeModelId: policy.effectiveModelId,
    llmEnabled: policy.llmEnabled,
    isOfflineFallback: policy.isOfflineFallback,
    ...patch,
    updatedAt: Date.now()
  }

  sendToAllWindows(IPC_CHANNELS.STATUS_CHANGED, currentStatus)

  if (overlayWindow && !overlayWindow.isDestroyed()) {
    const showHud = settings.general.showFloatingHud
    if (showHud && currentStatus.phase !== 'idle') {
      overlayWindow.showInactive()
    } else {
      overlayWindow.hide()
    }
  }

  return currentStatus
}

function scheduleReturnToIdle(delayMs = 1800): void {
  if (idleResetTimer) clearTimeout(idleResetTimer)
  idleResetTimer = setTimeout(() => {
    broadcastStatus({
      phase: 'idle',
      partialText: undefined,
      finalText: undefined,
      errorMessage: undefined,
      audioLevel: 0
    })
  }, delayMs)
}

function syncFallbackNotifications(settings: AppSettings): void {
  const policy = resolveEffectiveRuntime(settings)
  if (!policy.hasApiKey) {
    notificationService.push({
      code: 'api-key-missing-fallback',
      level: 'warning',
      title: '当前处于本地轻量化离线模式（大模型功能已禁用）',
      message: LLM_DISABLED_REASON,
      actionLabel: '配置 API Key',
      actionType: 'open-models'
    })

    if (!localAsrService.isInstalled(settings.asr.local.localModelId)) {
      notificationService.push({
        code: 'local-model-not-downloaded',
        level: 'info',
        title: '尚未下载本地离线语音模型',
        message:
          '检测到未配置 API Key 且本地轻量化 SenseVoice 模型（约 230 MB）尚未下载。你可以一键下载以启用离线识别，或填写 OpenRouter API Key 启用多模态大模型。',
        actionLabel: '下载离线模型',
        actionType: 'open-local-models'
      })
    }
  } else {
    notificationService.removeByCode('api-key-missing-fallback')
    notificationService.removeByCode('local-model-not-downloaded')
  }
}

function resolveResourceIcon(filename: string): Electron.NativeImage {
  const candidates = [
    join(process.resourcesPath, filename),
    join(__dirname, '../../resources', filename),
    join(app.getAppPath(), 'resources', filename)
  ]
  for (const p of candidates) {
    if (existsSync(p)) {
      const img = nativeImage.createFromPath(p)
      if (!img.isEmpty()) return img
    }
  }
  return nativeImage.createEmpty()
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1020,
    height: 700,
    minWidth: 860,
    minHeight: 580,
    show: false,
    icon: resolveResourceIcon('icon.png'),
    title: 'VoxType 语笔 — 桌面语音输入',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      win.hide()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

function createOverlayWindow(): BrowserWindow {
  const primaryDisplay = screen.getPrimaryDisplay()
  const { width, height } = primaryDisplay.workAreaSize
  const hudWidth = 380
  const hudHeight = 72

  const win = new BrowserWindow({
    width: hudWidth,
    height: hudHeight,
    x: Math.round((width - hudWidth) / 2),
    y: height - hudHeight - 28,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/overlay.html`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/overlay.html'))
  }

  return win
}

function refreshTrayMenu(): void {
  if (!tray) return
  const settings = settingsService.getAll()
  const policy = resolveEffectiveRuntime(settings)

  const presetItems: Electron.MenuItemConstructorOptions[] = (
    Object.keys(POLISH_PRESETS) as PolishPresetId[]
  ).map((presetId) => ({
    label: POLISH_PRESETS[presetId].name,
    type: 'radio',
    checked: settings.polish.presetId === presetId,
    enabled: policy.llmEnabled,
    click: () => {
      const next = settingsService.update({
        polish: { ...settings.polish, presetId }
      })
      broadcastStatus({})
      refreshTrayMenu()
      sendToAllWindows(IPC_CHANNELS.SETTINGS_GET, next)
    }
  }))

  const contextMenu = Menu.buildFromTemplate([
    {
      label: policy.isOfflineFallback
        ? 'VoxType（本地离线轻量化模式）'
        : `VoxType（${policy.effectiveModelId}）`,
      enabled: false
    },
    { type: 'separator' },
    {
      label: '打开设置与历史工作台',
      click: () => showMainWindow()
    },
    {
      label: currentStatus.phase === 'listening' ? '停止当前收音' : '开始语音输入',
      click: () => toggleListening(false)
    },
    { type: 'separator' },
    {
      label: policy.llmEnabled ? '快速切换书面语预设' : '书面语预设（需配置 API Key）',
      submenu: presetItems
    },
    { type: 'separator' },
    {
      label: '退出 VoxType',
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])

  tray.setContextMenu(contextMenu)
}

function createTray(): void {
  const icon = resolveResourceIcon('tray-icon.png').resize({ width: 18, height: 18 })
  tray = new Tray(icon)
  tray.setToolTip('VoxType 语笔 — 全局语音输入（后台常驻）')
  refreshTrayMenu()
  tray.on('double-click', () => showMainWindow())
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow()
  }
  mainWindow.show()
  mainWindow.focus()
}

function startListening(sandboxOnly = false): DictationStatus {
  if (idleResetTimer) {
    clearTimeout(idleResetTimer)
    idleResetTimer = null
  }
  const settings = settingsService.getAll()
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.AUDIO_CAPTURE_START, {
      deviceId: settings.general.audioDeviceId,
      sandboxOnly
    })
  }
  const status = broadcastStatus({
    phase: 'listening',
    errorMessage: undefined,
    finalText: undefined,
    partialText: undefined,
    audioLevel: 0.05
  })
  refreshTrayMenu()
  return status
}

function stopListening(): DictationStatus {
  if (currentStatus.phase !== 'listening') return currentStatus
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.AUDIO_CAPTURE_STOP)
  }
  const status = broadcastStatus({
    phase: 'transcribing',
    audioLevel: 0
  })
  refreshTrayMenu()
  return status
}

function cancelListening(): void {
  if (currentStatus.phase !== 'listening') return
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.AUDIO_CAPTURE_CANCEL)
  }
  broadcastStatus({
    phase: 'idle',
    errorMessage: undefined,
    audioLevel: 0
  })
  refreshTrayMenu()
}

function toggleListening(sandboxOnly = false): DictationStatus {
  if (currentStatus.phase === 'listening') {
    return stopListening()
  }
  if (currentStatus.phase !== 'idle') {
    return currentStatus
  }
  return startListening(sandboxOnly)
}

function bindGlobalHotkeys(settings: AppSettings): void {
  const backend = hotkeyService.start(settings.hotkey, {
    onStart: () => {
      if (currentStatus.phase === 'idle') startListening(false)
    },
    onStop: () => {
      if (currentStatus.phase === 'listening') stopListening()
    },
    onToggle: () => {
      toggleListening(false)
    },
    onCancel: () => {
      cancelListening()
    }
  })

  broadcastStatus({ hotkeyBackend: backend })
}

function applyLaunchAtLogin(enabled: boolean): void {
  try {
    if (process.platform === 'darwin' || process.platform === 'win32') {
      app.setLoginItemSettings({ openAtLogin: enabled })
    }
  } catch {
    // Ignore on unsupported desktop environments
  }
}

async function processSubmittedAudio(payload: AudioSubmitPayload): Promise<DictationResult> {
  const settings = settingsService.getAll()
  const policy = resolveEffectiveRuntime(settings)
  const apiKey = settingsService.getApiKey()

  try {
    const rawBuffer = Buffer.from(payload.pcmInt16Base64, 'base64')
    const pcmSamples = new Int16Array(
      rawBuffer.buffer,
      rawBuffer.byteOffset,
      Math.floor(rawBuffer.byteLength / 2)
    )

    const shouldVadGate =
      policy.effectiveProvider === 'multimodal-llm'
        ? settings.asr.multimodal.enableVadGate
        : settings.asr.local.enableVad

    let effectiveSamples: Int16Array = pcmSamples
    if (shouldVadGate) {
      const vad = trimSilenceAndCheckSpeech(pcmSamples, payload.sampleRate, {
        trim: settings.asr.multimodal.trimSilence
      })
      if (!vad.hasSpeech) {
        broadcastStatus({
          phase: 'error',
          errorMessage: '未检测到有效人声，本次已跳过'
        })
        scheduleReturnToIdle(1800)
        return {
          ok: false,
          rawText: '',
          polishedText: '',
          inserted: false,
          provider: policy.effectiveProvider,
          modelId: policy.effectiveModelId,
          durationMs: payload.durationMs,
          errorMessage: '未检测到有效人声，本次已跳过'
        }
      }
      effectiveSamples = vad.trimmedSamples
    }

    broadcastStatus({ phase: 'transcribing', errorMessage: undefined })

    let rawText = ''
    let polishedText = ''

    if (policy.effectiveProvider === 'multimodal-llm' && policy.llmEnabled) {
      polishedText = await openRouterClient.transcribeMultimodalLlm(
        effectiveSamples,
        payload.sampleRate,
        settings,
        apiKey
      )
      rawText = polishedText
    } else if (policy.effectiveProvider === 'cloud-stt' && policy.llmEnabled) {
      rawText = await openRouterClient.transcribeCloudStt(
        effectiveSamples,
        payload.sampleRate,
        settings,
        apiKey
      )
      polishedText = rawText
    } else {
      rawText = await localAsrService.transcribe(
        effectiveSamples,
        payload.sampleRate,
        settings.asr.local
      )
      polishedText = rawText
    }

    if (!polishedText.trim()) {
      broadcastStatus({ phase: 'error', errorMessage: '识别结果为空，请靠近麦克风重试' })
      scheduleReturnToIdle(2000)
      return {
        ok: false,
        rawText: '',
        polishedText: '',
        inserted: false,
        provider: policy.effectiveProvider,
        modelId: policy.effectiveModelId,
        durationMs: payload.durationMs,
        errorMessage: '识别结果为空'
      }
    }

    // Post-processing stage
    if (policy.effectivePolishMode === 'two-stage-llm' && policy.llmEnabled) {
      broadcastStatus({ phase: 'polishing' })
      try {
        polishedText = await openRouterClient.polishTextWithLlm(polishedText, settings, apiKey)
      } catch (polishErr) {
        notificationService.push({
          level: 'warning',
          title: '文本大模型润色超时，已回退本地规则清洗',
          message: polishErr instanceof Error ? polishErr.message : '润色请求异常'
        })
      }
    }

    if (policy.effectivePolishMode !== 'off') {
      polishedText = applyRuleBasedPolish(polishedText, {
        removeFillers: settings.polish.removeFillers,
        normalizeSpacing: settings.polish.normalizeSpacing,
        dictionary: settings.polish.dictionary
      })
    }

    let inserted = false
    if (!payload.sandboxOnly) {
      broadcastStatus({ phase: 'inserting', finalText: polishedText })
      const injectResult = await textInjector.injectText(polishedText, settings.injection)
      inserted = injectResult.inserted
      if (!inserted && injectResult.fallbackCopied) {
        notificationService.push({
          level: 'warning',
          title: '自动粘贴未生效，书面语已复制到剪贴板',
          message: injectResult.error || '请手动按下 Cmd/Ctrl + V 粘贴文本。',
          actionLabel: '检查权限与设置',
          actionType: 'open-general'
        })
      }
    }

    historyService.add({
      durationMs: payload.durationMs,
      rawText,
      polishedText,
      provider: policy.effectiveProvider,
      modelId: policy.effectiveModelId,
      presetId: settings.polish.presetId,
      inserted
    })

    broadcastStatus({
      phase: 'done',
      finalText: polishedText
    })
    scheduleReturnToIdle(1800)

    return {
      ok: true,
      rawText,
      polishedText,
      inserted,
      provider: policy.effectiveProvider,
      modelId: policy.effectiveModelId,
      durationMs: payload.durationMs
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : '语音识别异常'
    broadcastStatus({ phase: 'error', errorMessage: message })
    notificationService.push({
      level: 'error',
      title: '语音输入处理失败',
      message,
      actionLabel: policy.isOfflineFallback ? '前往模型设置' : '检查 API 设置',
      actionType: policy.isOfflineFallback ? 'open-local-models' : 'open-models'
    })
    scheduleReturnToIdle(3200)
    return {
      ok: false,
      rawText: '',
      polishedText: '',
      inserted: false,
      provider: policy.effectiveProvider,
      modelId: policy.effectiveModelId,
      durationMs: payload.durationMs,
      errorMessage: message
    }
  }
}

async function runSimulatedDictation(
  rawSpokenText: string,
  sandboxOnly = true
): Promise<DictationResult> {
  const settings = settingsService.getAll()
  const policy = resolveEffectiveRuntime(settings)
  const apiKey = settingsService.getApiKey()

  broadcastStatus({ phase: 'polishing' })
  let polished = rawSpokenText

  if (policy.llmEnabled && policy.effectivePolishMode !== 'off' && policy.effectivePolishMode !== 'rules-only') {
    try {
      polished = await openRouterClient.polishTextWithLlm(rawSpokenText, settings, apiKey)
    } catch {
      polished = rawSpokenText
    }
  }

  polished = applyRuleBasedPolish(polished, {
    removeFillers: settings.polish.removeFillers,
    normalizeSpacing: settings.polish.normalizeSpacing,
    dictionary: settings.polish.dictionary
  })

  let inserted = false
  if (!sandboxOnly) {
    const res = await textInjector.injectText(polished, settings.injection)
    inserted = res.inserted
  }

  historyService.add({
    durationMs: 4200,
    rawText: rawSpokenText,
    polishedText: polished,
    provider: policy.effectiveProvider,
    modelId: policy.effectiveModelId,
    presetId: settings.polish.presetId,
    inserted
  })

  broadcastStatus({ phase: 'done', finalText: polished })
  scheduleReturnToIdle(1800)

  return {
    ok: true,
    rawText: rawSpokenText,
    polishedText: polished,
    inserted,
    provider: policy.effectiveProvider,
    modelId: policy.effectiveModelId,
    durationMs: 4200
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => settingsService.getAll())

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_event, patch: Partial<AppSettings>) => {
    const next = settingsService.update(patch)
    bindGlobalHotkeys(next)
    applyLaunchAtLogin(next.general.launchAtLogin)
    syncFallbackNotifications(next)
    refreshTrayMenu()
    return next
  })

  ipcMain.handle(
    IPC_CHANNELS.API_KEY_SAVE,
    (_event, payload: { baseUrl: string; apiKey: string; model?: string }) => {
      const trimmedKey = payload.apiKey.trim()
      settingsService.setApiKey(trimmedKey)
      const current = settingsService.getAll()
      const next = settingsService.update({
        onboarding: {
          completed: true,
          declinedApiKey: !trimmedKey,
          completedAt: Date.now()
        },
        asr: {
          ...current.asr,
          provider: trimmedKey ? 'multimodal-llm' : 'local-sherpa',
          multimodal: {
            ...current.asr.multimodal,
            baseUrl: payload.baseUrl.trim() || current.asr.multimodal.baseUrl,
            model: payload.model?.trim() || current.asr.multimodal.model
          },
          local: {
            ...current.asr.local,
            localModelId: current.asr.local.localModelId || LIGHTWEIGHT_OFFLINE_MODEL_ID
          }
        }
      })

      if (trimmedKey) {
        notificationService.removeByCode('api-key-missing-fallback')
        notificationService.removeByCode('local-model-not-downloaded')
        notificationService.push({
          level: 'success',
          title: '模型 API Key 已加密保存',
          message: `已启用默认多模态大模型（${next.asr.multimodal.model}），一步直出书面语与智能润色功能已全部解锁。`
        })
      } else {
        syncFallbackNotifications(next)
      }

      broadcastStatus({})
      refreshTrayMenu()
      return next
    }
  )

  ipcMain.handle(IPC_CHANNELS.API_KEY_CLEAR, () => {
    settingsService.setApiKey('')
    const current = settingsService.getAll()
    const next = settingsService.update({
      asr: {
        ...current.asr,
        provider: 'local-sherpa',
        local: {
          ...current.asr.local,
          localModelId: LIGHTWEIGHT_OFFLINE_MODEL_ID
        }
      },
      polish: {
        ...current.polish,
        mode: 'rules-only'
      }
    })
    syncFallbackNotifications(next)
    broadcastStatus({})
    refreshTrayMenu()
    return next
  })

  ipcMain.handle(
    IPC_CHANNELS.API_KEY_TEST,
    async (_event, payload: { baseUrl: string; apiKey?: string }) => {
      const key = payload.apiKey?.trim() || settingsService.getApiKey()
      const res = await openRouterClient.testConnection(payload.baseUrl, key)
      notificationService.push({
        level: res.ok ? 'success' : 'error',
        title: res.ok ? 'OpenRouter 连通性测试通过' : 'OpenRouter 连通性测试失败',
        message: res.message
      })
      return res
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.API_MODELS_FETCH,
    async (_event, payload: { baseUrl: string; apiKey?: string }) => {
      const key = payload.apiKey?.trim() || settingsService.getApiKey()
      return openRouterClient.fetchAudioModels(payload.baseUrl, key)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.ONBOARDING_COMPLETE,
    (_event, payload: { baseUrl: string; apiKey: string; model?: string }) => {
      const trimmedKey = payload.apiKey.trim()
      settingsService.setApiKey(trimmedKey)
      const current = settingsService.getAll()
      const next = settingsService.update({
        onboarding: {
          completed: true,
          declinedApiKey: false,
          completedAt: Date.now()
        },
        asr: {
          ...current.asr,
          provider: 'multimodal-llm',
          multimodal: {
            ...current.asr.multimodal,
            baseUrl: payload.baseUrl.trim() || current.asr.multimodal.baseUrl,
            model: payload.model?.trim() || current.asr.multimodal.model
          }
        },
        polish: {
          ...current.polish,
          mode: 'single-pass-llm'
        }
      })
      notificationService.removeByCode('api-key-missing-fallback')
      notificationService.removeByCode('local-model-not-downloaded')
      notificationService.push({
        level: 'success',
        title: '欢迎使用 VoxType 语笔',
        message: `已完成初始配置，当前默认使用多模态大模型 ${next.asr.multimodal.model}。在任意应用按下快捷键即可直接说话上屏。`
      })
      broadcastStatus({})
      refreshTrayMenu()
      return next
    }
  )

  ipcMain.handle(IPC_CHANNELS.ONBOARDING_DECLINE, () => {
    settingsService.setApiKey('')
    const current = settingsService.getAll()
    const next = settingsService.update({
      onboarding: {
        completed: true,
        declinedApiKey: true,
        completedAt: Date.now()
      },
      asr: {
        ...current.asr,
        provider: 'local-sherpa',
        local: {
          ...current.asr.local,
          localModelId: LIGHTWEIGHT_OFFLINE_MODEL_ID
        }
      },
      polish: {
        ...current.polish,
        mode: 'rules-only'
      }
    })
    syncFallbackNotifications(next)
    broadcastStatus({})
    refreshTrayMenu()
    return next
  })

  ipcMain.handle(IPC_CHANNELS.STATUS_GET, () => currentStatus)

  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_LIST, () => notificationService.list())
  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_MARK_READ, (_e, id: string) =>
    notificationService.markRead(id)
  )
  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_MARK_ALL_READ, () =>
    notificationService.markAllRead()
  )
  ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_CLEAR, () => notificationService.clear())

  ipcMain.handle(IPC_CHANNELS.HISTORY_LIST, () => historyService.list())
  ipcMain.handle(IPC_CHANNELS.HISTORY_DELETE, (_e, id: string) => historyService.delete(id))
  ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR, () => historyService.clear())
  ipcMain.handle(
    IPC_CHANNELS.HISTORY_REPOLISH,
    async (_e, payload: { id: string; presetId: PolishPresetId }) => {
      const settings = settingsService.getAll()
      const policy = resolveEffectiveRuntime(settings)
      if (!policy.llmEnabled) {
        throw new Error('未配置 API Key，无法使用大模型换风格重写功能。')
      }
      const record = historyService.list().find((r) => r.id === payload.id)
      if (!record) throw new Error('历史记录不存在')
      const rewritten = await openRouterClient.polishTextWithLlm(
        record.rawText || record.polishedText,
        settings,
        settingsService.getApiKey(),
        payload.presetId
      )
      const updated = historyService.update(record.id, {
        polishedText: rewritten,
        presetId: payload.presetId
      })
      if (!updated) throw new Error('更新历史记录失败')
      return updated
    }
  )

  ipcMain.handle(IPC_CHANNELS.MODELS_CATALOG, () => MODEL_CATALOG)
  ipcMain.handle(IPC_CHANNELS.MODELS_LOCAL_STATES, () => localAsrService.refreshInstalledStates())
  ipcMain.handle(IPC_CHANNELS.MODELS_DOWNLOAD, async (_e, id: LocalModelId) => {
    const settings = settingsService.getAll()
    const state = await localAsrService.downloadModel(id, settings.asr.local.useChinaMirror)
    if (state.installed) {
      notificationService.removeByCode('local-model-not-downloaded')
      notificationService.push({
        level: 'success',
        title: '本地离线语音模型下载完成',
        message: `模型 ${id} 已就绪，断网状态下也可稳定使用全局语音输入。`
      })
    }
    return state
  })
  ipcMain.handle(IPC_CHANNELS.MODELS_DELETE, (_e, id: LocalModelId) =>
    localAsrService.deleteModel(id)
  )

  ipcMain.handle(IPC_CHANNELS.PERMISSIONS_CHECK, () => {
    const settings = settingsService.getAll()
    return permissionService.checkAll({
      apiKeyConfigured: settings.asr.multimodal.hasApiKey,
      safeStorageAvailable: settingsService.isSafeStorageAvailable(),
      localModelReady: localAsrService.isInstalled(settings.asr.local.localModelId),
      activeLocalModelId: settings.asr.local.localModelId
    })
  })
  ipcMain.handle(
    IPC_CHANNELS.PERMISSIONS_OPEN_SETTINGS,
    (_e, target: 'accessibility' | 'microphone') => permissionService.openSettings(target)
  )

  ipcMain.on(IPC_CHANNELS.AUDIO_LEVEL_UPDATE, (_e, level: number) => {
    if (currentStatus.phase === 'listening') {
      broadcastStatus({ audioLevel: Math.max(0, Math.min(1, level)) })
    }
  })

  ipcMain.handle(IPC_CHANNELS.AUDIO_SUBMIT, (_e, payload: AudioSubmitPayload) =>
    processSubmittedAudio(payload)
  )

  ipcMain.handle(IPC_CHANNELS.DICTATION_TOGGLE, (_e, sandboxOnly?: boolean) =>
    toggleListening(Boolean(sandboxOnly))
  )

  ipcMain.handle(
    IPC_CHANNELS.DICTATION_SIMULATE,
    (_e, payload: { rawSpokenText: string; sandboxOnly?: boolean }) =>
      runSimulatedDictation(payload.rawSpokenText, payload.sandboxOnly ?? true)
  )

  ipcMain.handle(IPC_CHANNELS.CLIPBOARD_COPY, async (_e, text: string) => {
    await clipboard.writeText(text)
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_SHOW_MAIN, () => showMainWindow())
  ipcMain.handle(IPC_CHANNELS.WINDOW_HIDE_MAIN, () => mainWindow?.hide())
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  void app.whenReady().then(() => {
    notificationService = new NotificationService((items: AppNotification[]) => {
      sendToAllWindows(IPC_CHANNELS.NOTIFICATIONS_CHANGED, items)
    })
    historyService = new HistoryService((records: HistoryRecord[]) => {
      sendToAllWindows(IPC_CHANNELS.HISTORY_CHANGED, records)
    })
    localAsrService = new LocalAsrService((states: LocalModelRuntimeState[]) => {
      sendToAllWindows(IPC_CHANNELS.MODELS_LOCAL_STATE_CHANGED, states)
    })

    const settings = settingsService.getAll()
    registerIpcHandlers()
    createTray()
    mainWindow = createMainWindow()
    overlayWindow = createOverlayWindow()
    bindGlobalHotkeys(settings)

    // Always show the main window on first run so the API Key onboarding modal guides the user
    const needsOnboarding = !settings.onboarding.completed
    if (!needsOnboarding) {
      syncFallbackNotifications(settings)
    }

    if (needsOnboarding || !settings.general.startMinimizedToTray) {
      mainWindow.show()
    }
  })

  app.on('window-all-closed', () => {
    // Keep resident in system tray across platforms
  })

  app.on('before-quit', () => {
    isQuitting = true
    hotkeyService.stop()
    localAsrService?.unload()
  })
}
