import { useEffect, useState } from 'react'
import { ToggleSwitch } from '../components/ToggleSwitch'
import type { AppSettings, DictationStatus, TriggerMode } from '@shared/types'

interface ShortcutsPageProps {
  settings: AppSettings
  status: DictationStatus
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
}

const TRIGGER_MODES: Array<{ id: TriggerMode; title: string; badge?: string; desc: string }> = [
  {
    id: 'push-to-talk',
    title: '按住说话',
    badge: '自然高效',
    desc: '按住修饰键（如右 Option / Alt）开始收音，松开即刻识别并插入光标处。'
  },
  {
    id: 'double-tap',
    title: '双击修饰键',
    desc: '快速双击指定按键进入长录音模式，说完后再按一次结束并上屏。'
  },
  {
    id: 'toggle',
    title: '组合键切换',
    badge: '全平台兼容',
    desc: '使用标准组合键（如 Ctrl/Cmd+Shift+Space）开关录音，零钩子依赖。'
  }
]

export function ShortcutsPage({
  settings,
  status,
  onUpdate
}: ShortcutsPageProps): React.JSX.Element {
  const [recording, setRecording] = useState(false)

  useEffect(() => {
    if (!recording) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopPropagation()

      const parts: string[] = []
      if (event.metaKey || event.ctrlKey) parts.push('CommandOrControl')
      if (event.altKey) parts.push('Alt')
      if (event.shiftKey) parts.push('Shift')

      const rawKey = event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key
      if (!['Control', 'Meta', 'Alt', 'Shift'].includes(event.key)) {
        parts.push(rawKey)
      }

      if (parts.length >= 2) {
        void onUpdate({
          hotkey: {
            ...settings.hotkey,
            accelerator: parts.join('+')
          }
        })
        setRecording(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [recording, settings.hotkey, onUpdate])

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">选择触发交互习惯</h2>
          <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            底层热键引擎：{status.hotkeyBackend}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {TRIGGER_MODES.map((mode) => {
            const selected = settings.hotkey.triggerMode === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  void onUpdate({
                    hotkey: { ...settings.hotkey, triggerMode: mode.id }
                  })
                }
                className={`rounded-xl border p-3.5 text-left transition ${
                  selected
                    ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{mode.title}</span>
                  {mode.badge && (
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-white">
                      {mode.badge}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{mode.desc}</p>
              </button>
            )
          })}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="divide-y divide-slate-100">
          <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
            <div>
              <div className="text-sm font-medium text-slate-900">全局组合快捷键（Toggle / 回退保底）</div>
              <div className="text-xs text-slate-500">点击「重新录制」后按下组合键即可更新</div>
            </div>
            <div className="flex items-center gap-2">
              <kbd className="rounded-lg border border-slate-300 border-b-2 bg-slate-50 px-3 py-1 font-mono text-xs font-semibold text-slate-900">
                {recording ? '请按下组合键...' : settings.hotkey.accelerator}
              </kbd>
              <button
                type="button"
                onClick={() => setRecording((r) => !r)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {recording ? '取消' : '重新录制'}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium text-slate-900">按住 / 双击监听键</div>
              <div className="text-xs text-slate-500">在按住说话或双击模式下监听的单修饰键</div>
            </div>
            <select
              value={settings.hotkey.holdKeyCode}
              onChange={(e) => {
                const code = Number(e.target.value)
                const label =
                  code === 3640
                    ? 'Right Option / Alt'
                    : code === 56
                      ? 'Left Option / Alt'
                      : 'Right Control'
                void onUpdate({
                  hotkey: { ...settings.hotkey, holdKeyCode: code, holdKeyLabel: label }
                })
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
            >
              <option value={3640}>Right Option / Alt</option>
              <option value={56}>Left Option / Alt</option>
              <option value={3613}>Right Control</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <div className="text-sm font-medium text-slate-900">双击时间窗口</div>
              <div className="text-xs text-slate-500">连按两次的时间间隔上限</div>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="range"
                min={180}
                max={500}
                step={20}
                value={settings.hotkey.doubleTapIntervalMs}
                onChange={(e) =>
                  void onUpdate({
                    hotkey: { ...settings.hotkey, doubleTapIntervalMs: Number(e.target.value) }
                  })
                }
              />
              <span className="w-14 font-mono text-xs text-slate-700">
                {settings.hotkey.doubleTapIntervalMs} ms
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
            <div>
              <div className="text-sm font-medium text-slate-900">原生钩子不可用时自动回退至组合键</div>
              <div className="text-xs text-slate-500">
                在 Wayland 或权限未就绪时自动启用 Electron globalShortcut 保证可用
              </div>
            </div>
            <ToggleSwitch
              checked={settings.hotkey.autoFallbackToGlobalShortcut}
              onChange={(val) =>
                void onUpdate({
                  hotkey: { ...settings.hotkey, autoFallbackToGlobalShortcut: val }
                })
              }
            />
          </div>
        </div>
      </section>
    </div>
  )
}
