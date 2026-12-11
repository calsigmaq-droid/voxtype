import { useEffect, useState } from 'react'
import { ToggleSwitch } from '../components/ToggleSwitch'
import type { AppSettings } from '@shared/types'

interface GeneralPageProps {
  settings: AppSettings
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
}

export function GeneralPage({ settings, onUpdate }: GeneralPageProps): React.JSX.Element {
  const [devices, setDevices] = useState<Array<{ deviceId: string; label: string }>>([])

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    void navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const inputs = list
          .filter((d) => d.kind === 'audioinput')
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label: d.label || `麦克风设备 ${idx + 1}`
          }))
        setDevices(inputs)
      })
      .catch(() => {
        setDevices([])
      })
  }, [])

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-2 text-sm font-semibold text-slate-900">后台常驻与外观</h2>
        <div className="divide-y divide-slate-100">
          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">开机自启动</div>
              <div className="text-xs text-slate-500">系统登录后自动进入托盘后台监听快捷键</div>
            </div>
            <ToggleSwitch
              checked={settings.general.launchAtLogin}
              onChange={(val) =>
                void onUpdate({ general: { ...settings.general, launchAtLogin: val } })
              }
            />
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">启动后静默驻留托盘</div>
              <div className="text-xs text-slate-500">
                完成首次引导后，每次启动不弹出主窗口，直接在后台监听快捷键
              </div>
            </div>
            <ToggleSwitch
              checked={settings.general.startMinimizedToTray}
              onChange={(val) =>
                void onUpdate({ general: { ...settings.general, startMinimizedToTray: val } })
              }
            />
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">显示置顶不抢焦悬浮胶囊（HUD）</div>
              <div className="text-xs text-slate-500">
                收音与处理期间在屏幕底部居中显示轻量波形与阶段状态，不打断原窗口光标焦点
              </div>
            </div>
            <ToggleSwitch
              checked={settings.general.showFloatingHud}
              onChange={(val) =>
                void onUpdate({ general: { ...settings.general, showFloatingHud: val } })
              }
            />
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">录音输入麦克风</div>
              <div className="text-xs text-slate-500">指定语音采集设备，默认跟随系统输入</div>
            </div>
            <select
              value={settings.general.audioDeviceId}
              onChange={(e) =>
                void onUpdate({
                  general: { ...settings.general, audioDeviceId: e.target.value }
                })
              }
              className="max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
            >
              <option value="default">跟随系统默认麦克风</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-2 text-sm font-semibold text-slate-900">活跃输入框文本插入策略</h2>
        <div className="divide-y divide-slate-100">
          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">文本上屏方式</div>
              <div className="text-xs text-slate-500">
                推荐使用无痕剪贴板粘贴，兼容浏览器、VS Code、飞书、微信与系统原生输入框
              </div>
            </div>
            <select
              value={settings.injection.strategy}
              onChange={(e) =>
                void onUpdate({
                  injection: {
                    ...settings.injection,
                    strategy: e.target.value as 'clipboard-paste' | 'copy-only'
                  }
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
            >
              <option value="clipboard-paste">无痕剪贴板粘贴（推荐）</option>
              <option value="copy-only">仅复制到剪贴板，由我手动粘贴</option>
            </select>
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">粘贴完成后自动还原原剪贴板</div>
              <div className="text-xs text-slate-500">
                插入前备份文本/HTML/RTF/图片，完成粘贴后自动恢复，零破坏日常剪贴板
              </div>
            </div>
            <ToggleSwitch
              checked={settings.injection.restoreClipboard}
              onChange={(val) =>
                void onUpdate({
                  injection: { ...settings.injection, restoreClipboard: val }
                })
              }
            />
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">粘贴前等待延迟 / 剪贴板还原延迟</div>
              <div className="text-xs text-slate-500">
                若部分 Electron 应用偶发粘贴旧内容，可适当增大还原延迟
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <input
                type="number"
                min={10}
                max={300}
                step={10}
                value={settings.injection.pasteDelayMs}
                onChange={(e) =>
                  void onUpdate({
                    injection: { ...settings.injection, pasteDelayMs: Number(e.target.value) }
                  })
                }
                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono"
              />
              <span className="text-slate-400">ms /</span>
              <input
                type="number"
                min={60}
                max={1000}
                step={20}
                value={settings.injection.clipboardRestoreDelayMs}
                onChange={(e) =>
                  void onUpdate({
                    injection: {
                      ...settings.injection,
                      clipboardRestoreDelayMs: Number(e.target.value)
                    }
                  })
                }
                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono"
              />
              <span className="text-slate-400">ms</span>
            </div>
          </div>

          <div className="flex items-center justify-between py-3">
            <div>
              <div className="text-xs font-medium text-slate-900">
                Linux 终端自动切换 Ctrl+Shift+V
              </div>
              <div className="text-xs text-slate-500">
                在 Linux 桌面环境下向终端模拟器插入文本时自动使用 Ctrl+Shift+V
              </div>
            </div>
            <ToggleSwitch
              checked={settings.injection.linuxTerminalShiftPaste}
              onChange={(val) =>
                void onUpdate({
                  injection: { ...settings.injection, linuxTerminalShiftPaste: val }
                })
              }
            />
          </div>
        </div>
      </section>
    </div>
  )
}
