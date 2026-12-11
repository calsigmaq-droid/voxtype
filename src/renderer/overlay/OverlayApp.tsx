import { useEffect, useState } from 'react'
import type { DictationStatus } from '@shared/types'

const PHASE_LABEL: Record<DictationStatus['phase'], string> = {
  idle: '待命',
  listening: '正在聆听…（Esc 取消）',
  transcribing: '正在语音识别…',
  polishing: '正在润色书面语…',
  inserting: '正在插入光标处…',
  done: '已上屏',
  error: '识别异常'
}

export function OverlayApp(): React.JSX.Element {
  const [status, setStatus] = useState<DictationStatus>({
    phase: 'idle',
    hotkeyBackend: 'disabled',
    activeProvider: 'local-sherpa',
    activeModelId: 'sensevoice-small-int8',
    llmEnabled: false,
    isOfflineFallback: true,
    updatedAt: Date.now()
  })

  useEffect(() => {
    if (!window.voxtype) return
    void window.voxtype.getStatus().then(setStatus)
    return window.voxtype.onStatusChange(setStatus)
  }, [])

  const level = Math.max(0.15, status.audioLevel ?? 0.2)
  const barMultipliers = [0.55, 0.9, 1.0, 0.75, 0.5]

  const dotColor =
    status.phase === 'listening'
      ? 'bg-emerald-400 animate-pulse'
      : status.phase === 'error'
        ? 'bg-red-400'
        : status.phase === 'done'
          ? 'bg-sky-400'
          : 'bg-amber-400 animate-pulse'

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent select-none">
      <div className="flex max-w-[360px] items-center gap-3 rounded-full border border-white/15 bg-slate-900/92 px-4 py-2.5 text-white shadow-2xl backdrop-blur-md">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />

        {status.phase === 'listening' && (
          <div className="flex h-5 items-center gap-0.5">
            {barMultipliers.map((mult, idx) => (
              <span
                key={idx}
                className="w-1 rounded-full bg-emerald-400 transition-all duration-75"
                style={{ height: `${Math.round(Math.min(20, Math.max(5, level * 22 * mult)))}px` }}
              />
            ))}
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span>{PHASE_LABEL[status.phase]}</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
              {status.isOfflineFallback ? '本地离线' : '多模态'}
            </span>
          </div>
          {(status.errorMessage || status.finalText) && (
            <div className="max-w-[230px] truncate text-[11px] text-slate-300">
              {status.errorMessage ?? status.finalText}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
