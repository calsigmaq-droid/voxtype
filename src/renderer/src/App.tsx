import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Bell,
  BookText,
  Cpu,
  History,
  Keyboard,
  Mic,
  Settings2,
  Sliders
} from 'lucide-react'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import { resolveEffectiveRuntime } from '@shared/policy'
import type {
  AppNotification,
  AppSettings,
  DictationResult,
  DictationStatus,
  HistoryRecord,
  LocalModelId,
  LocalModelRuntimeState,
  NotificationActionType,
  PermissionDiagnostics,
  PolishPresetId
} from '@shared/types'
import { MicrophoneRecorder } from './audio/recorder'
import { NotificationDrawer } from './components/NotificationDrawer'
import { OnboardingModal } from './components/OnboardingModal'
import { GeneralPage } from './pages/GeneralPage'
import { HistoryPage } from './pages/HistoryPage'
import { ModelsPage } from './pages/ModelsPage'
import { OverviewPage } from './pages/OverviewPage'
import { PolishPage } from './pages/PolishPage'
import { ShortcutsPage } from './pages/ShortcutsPage'

type PageKey = 'overview' | 'history' | 'shortcuts' | 'models' | 'polish' | 'general'

const PAGE_META: Record<PageKey, { title: string; subtitle: string; icon: typeof Activity }> = {
  overview: {
    title: '运行概览',
    subtitle: '查看后台常驻状态、系统权限体检并在试写区验证语音转书面语',
    icon: Activity
  },
  history: {
    title: '听写历史',
    subtitle: '检索历史听写文本，对照原始口语，支持一键复制或换风格重写',
    icon: History
  },
  shortcuts: {
    title: '快捷键与触发',
    subtitle: '配置跨应用全局热键与按住/双击/切换三种交互习惯',
    icon: Keyboard
  },
  models: {
    title: '识别引擎与模型',
    subtitle: '默认通过 OpenRouter 调用多模态大模型；无 API Key 时自动降级至本地轻量化离线 ASR',
    icon: Cpu
  },
  polish: {
    title: '书面语与词典',
    subtitle: '管理书面语场景预设、本地 L0 基础清洗规则与个人专有热词词典',
    icon: BookText
  },
  general: {
    title: '通用与上屏',
    subtitle: '配置开机自启、托盘静默运行、麦克风设备与无痕剪贴板还原参数',
    icon: Sliders
  }
}

export function App(): React.JSX.Element {
  const [page, setPage] = useState<PageKey>('overview')
  const [focusLocalModels, setFocusLocalModels] = useState(false)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [status, setStatus] = useState<DictationStatus>({
    phase: 'idle',
    hotkeyBackend: 'disabled',
    activeProvider: 'local-sherpa',
    activeModelId: 'sensevoice-small-int8',
    llmEnabled: false,
    isOfflineFallback: true,
    updatedAt: Date.now()
  })
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [history, setHistory] = useState<HistoryRecord[]>([])
  const [localStates, setLocalStates] = useState<LocalModelRuntimeState[]>([])
  const [diagnostics, setDiagnostics] = useState<PermissionDiagnostics | null>(null)
  const [sandboxText, setSandboxText] = useState('')
  const [sandboxMeta, setSandboxMeta] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const recorderRef = useRef<MicrophoneRecorder>(new MicrophoneRecorder())
  const captureSandboxRef = useRef<boolean>(false)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev))
    }, 2800)
  }, [])

  const refreshDiagnostics = useCallback(async () => {
    if (!window.voxtype) return
    const diag = await window.voxtype.checkPermissions()
    setDiagnostics(diag)
  }, [])

  useEffect(() => {
    if (!window.voxtype) return

    void Promise.all([
      window.voxtype.getSettings(),
      window.voxtype.getStatus(),
      window.voxtype.getNotifications(),
      window.voxtype.getHistory(),
      window.voxtype.getLocalModelStates(),
      window.voxtype.checkPermissions()
    ]).then(([s, st, notif, hist, states, diag]) => {
      setSettings(s)
      setStatus(st)
      setNotifications(notif)
      setHistory(hist)
      setLocalStates(states)
      setDiagnostics(diag)
    })

    const unsubStatus = window.voxtype.onStatusChange(setStatus)
    const unsubNotif = window.voxtype.onNotificationsChange(setNotifications)
    const unsubHist = window.voxtype.onHistoryChange(setHistory)
    const unsubLocal = window.voxtype.onLocalModelStateChange(setLocalStates)

    const unsubStart = window.voxtype.onAudioCaptureStart(({ deviceId, sandboxOnly }) => {
      captureSandboxRef.current = Boolean(sandboxOnly)
      void recorderRef.current
        .start(deviceId, (level) => {
          window.voxtype.sendAudioLevel(level)
        })
        .catch((err) => {
          showToast(
            err instanceof Error
              ? `无法访问麦克风：${err.message}`
              : '无法打开麦克风设备，请检查系统麦克风权限'
          )
        })
    })

    const unsubStop = window.voxtype.onAudioCaptureStop(() => {
      if (!recorderRef.current.isRecording()) return
      const audio = recorderRef.current.stop()
      void window.voxtype
        .submitAudio({
          ...audio,
          sandboxOnly: captureSandboxRef.current
        })
        .then((res) => {
          if (res.ok && captureSandboxRef.current) {
            setSandboxText((prev) => (prev ? `${prev}\n${res.polishedText}` : res.polishedText))
            setSandboxMeta(
              `已通过 ${res.modelId} 识别并整理（耗时 ${(res.durationMs / 1000).toFixed(1)}s）`
            )
          }
        })
    })

    const unsubCancel = window.voxtype.onAudioCaptureCancel(() => {
      recorderRef.current.cancel()
    })

    return () => {
      unsubStatus()
      unsubNotif()
      unsubHist()
      unsubLocal()
      unsubStart()
      unsubStop()
      unsubCancel()
    }
  }, [showToast])

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  )
  const policy = useMemo(() => resolveEffectiveRuntime(settings), [settings])

  const handleUpdateSettings = async (patch: Partial<AppSettings>): Promise<void> => {
    const next = await window.voxtype.updateSettings(patch)
    setSettings(next)
    await refreshDiagnostics()
  }

  const handleCompleteOnboarding = async (payload: {
    baseUrl: string
    apiKey: string
    model: string
  }): Promise<void> => {
    const next = await window.voxtype.completeOnboarding(payload)
    setSettings(next)
    await refreshDiagnostics()
    showToast('API Key 已加密保存，多模态大模型已就绪')
  }

  const handleDeclineOnboarding = async (): Promise<void> => {
    const next = await window.voxtype.declineOnboarding()
    setSettings(next)
    await refreshDiagnostics()
    showToast('已切换为本地轻量化离线模式（大模型功能已禁用）')
  }

  const handleNotificationAction = (actionType: NotificationActionType): void => {
    if (actionType === 'open-models') {
      setFocusLocalModels(false)
      setPage('models')
    } else if (actionType === 'open-local-models') {
      setFocusLocalModels(true)
      setPage('models')
    } else if (actionType === 'open-general') {
      setPage('general')
    } else if (actionType === 'open-onboarding') {
      setPage('models')
    }
  }

  const handleRunSimulated = async (rawSpoken: string): Promise<DictationResult> => {
    const res = await window.voxtype.simulateDictation(rawSpoken, true)
    if (res.ok) {
      setSandboxText((prev) => (prev ? `${prev}\n${res.polishedText}` : res.polishedText))
      setSandboxMeta(`模拟处理完成 · 当前引擎：${res.modelId}`)
    }
    return res
  }

  const meta = PAGE_META[page]

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Mic className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">VoxType 语笔</div>
            <div className="text-[11px] text-slate-500">桌面全局语音输入</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {(Object.keys(PAGE_META) as PageKey[]).map((key) => {
            const Icon = PAGE_META[key].icon
            const active = page === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFocusLocalModels(false)
                  setPage(key)
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{PAGE_META[key].title}</span>
                {key === 'models' && policy.isOfflineFallback && (
                  <span className="ml-auto rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    离线
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <div
            className={`rounded-xl border px-3 py-2.5 text-[11px] ${
              policy.isOfflineFallback
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <span
                className={`h-2 w-2 rounded-full ${
                  status.phase === 'listening'
                    ? 'animate-pulse bg-emerald-500'
                    : policy.isOfflineFallback
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                }`}
              />
              {policy.isOfflineFallback ? '本地轻量化离线模式' : '多模态大模型就绪'}
            </div>
            <div className="mt-1 truncate font-mono text-[10px] opacity-80">
              {policy.effectiveModelId}
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-slate-900">{meta.title}</h1>
            <p className="truncate text-xs text-slate-500">{meta.subtitle}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              title="打开通知中心"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>通知</span>
              {unreadCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void window.voxtype.hideMainWindow()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              title="隐藏到系统托盘后台继续监听快捷键"
            >
              <Settings2 className="h-3.5 w-3.5" />
              最小化到托盘
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-4xl">
            {page === 'overview' && (
              <OverviewPage
                settings={settings}
                status={status}
                diagnostics={diagnostics}
                sandboxText={sandboxText}
                sandboxMeta={sandboxMeta}
                onSandboxTextChange={setSandboxText}
                onRefreshDiagnostics={refreshDiagnostics}
                onOpenPermissionSettings={(target) => window.voxtype.openPermissionSettings(target)}
                onGoConfigureApiKey={() => {
                  setFocusLocalModels(false)
                  setPage('models')
                }}
                onGoLocalModels={() => {
                  setFocusLocalModels(true)
                  setPage('models')
                }}
                onToggleRealSandboxDictation={async () => {
                  await window.voxtype.toggleDictation(true)
                }}
                onRunSimulatedDictation={handleRunSimulated}
              />
            )}

            {page === 'history' && (
              <HistoryPage
                settings={settings}
                history={history}
                onCopy={(text) => {
                  void window.voxtype.copyText(text)
                  showToast('已复制到剪贴板')
                }}
                onDelete={async (id) => {
                  await window.voxtype.deleteHistory(id)
                }}
                onClear={async () => {
                  await window.voxtype.clearHistory()
                  showToast('已清空听写历史')
                }}
                onRepolish={async (id, presetId: PolishPresetId) => {
                  try {
                    await window.voxtype.repolishHistory({ id, presetId })
                    showToast('已重新润色该条记录')
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : '重写失败')
                  }
                }}
                onGoConfigureApiKey={() => {
                  setFocusLocalModels(false)
                  setPage('models')
                }}
              />
            )}

            {page === 'shortcuts' && (
              <ShortcutsPage
                settings={settings}
                status={status}
                onUpdate={handleUpdateSettings}
              />
            )}

            {page === 'models' && (
              <ModelsPage
                settings={settings}
                localStates={localStates}
                focusLocalSection={focusLocalModels}
                onUpdate={handleUpdateSettings}
                onSaveApiKey={async (payload) => {
                  const next = await window.voxtype.saveApiKey(payload)
                  setSettings(next)
                  await refreshDiagnostics()
                  showToast('API Key 已加密保存')
                }}
                onClearApiKey={async () => {
                  const next = await window.voxtype.clearApiKey()
                  setSettings(next)
                  await refreshDiagnostics()
                  showToast('已清除 API Key，自动回退至本地轻量化离线模式')
                }}
                onTestApiKey={(payload) => window.voxtype.testApiKey(payload)}
                onFetchAudioModels={(payload) => window.voxtype.fetchAudioModels(payload)}
                onDownloadLocalModel={async (id: LocalModelId) => {
                  await window.voxtype.downloadLocalModel(id)
                  await refreshDiagnostics()
                }}
                onDeleteLocalModel={async (id: LocalModelId) => {
                  await window.voxtype.deleteLocalModel(id)
                  await refreshDiagnostics()
                  showToast('已移除本地离线模型文件')
                }}
              />
            )}

            {page === 'polish' && (
              <PolishPage
                settings={settings}
                onUpdate={handleUpdateSettings}
                onGoConfigureApiKey={() => {
                  setFocusLocalModels(false)
                  setPage('models')
                }}
              />
            )}

            {page === 'general' && (
              <GeneralPage settings={settings} onUpdate={handleUpdateSettings} />
            )}
          </div>
        </main>
      </div>

      <OnboardingModal
        open={!settings.onboarding.completed}
        initialBaseUrl={settings.asr.multimodal.baseUrl}
        initialModel={settings.asr.multimodal.model}
        onComplete={handleCompleteOnboarding}
        onDecline={handleDeclineOnboarding}
        onTest={(payload) => window.voxtype.testApiKey(payload)}
      />

      <NotificationDrawer
        open={drawerOpen}
        notifications={notifications}
        onClose={() => setDrawerOpen(false)}
        onMarkRead={(id) => void window.voxtype.markNotificationRead(id)}
        onMarkAllRead={() => void window.voxtype.markAllNotificationsRead()}
        onClear={() => void window.voxtype.clearNotifications()}
        onAction={handleNotificationAction}
      />

      {toast && (
        <div className="fixed right-6 bottom-6 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}
