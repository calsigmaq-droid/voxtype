import { useMemo, useState } from 'react'
import { Copy, Lock, Search, Sparkles, Trash2 } from 'lucide-react'
import { POLISH_PRESETS } from '@shared/defaults'
import { resolveEffectiveRuntime } from '@shared/policy'
import type { AppSettings, HistoryRecord, PolishPresetId } from '@shared/types'

interface HistoryPageProps {
  settings: AppSettings
  history: HistoryRecord[]
  onCopy: (text: string) => void
  onDelete: (id: string) => Promise<void>
  onClear: () => Promise<void>
  onRepolish: (id: string, presetId: PolishPresetId) => Promise<void>
  onGoConfigureApiKey: () => void
}

export function HistoryPage({
  settings,
  history,
  onCopy,
  onDelete,
  onClear,
  onRepolish,
  onGoConfigureApiKey
}: HistoryPageProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [providerFilter, setProviderFilter] = useState<'all' | HistoryRecord['provider']>('all')
  const [repolishingId, setRepolishingId] = useState<string | null>(null)
  const policy = resolveEffectiveRuntime(settings)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return history.filter((item) => {
      if (providerFilter !== 'all' && item.provider !== providerFilter) return false
      if (!q) return true
      return (
        item.polishedText.toLowerCase().includes(q) ||
        item.rawText.toLowerCase().includes(q) ||
        item.modelId.toLowerCase().includes(q)
      )
    })
  }, [history, query, providerFilter])

  const handleRepolish = async (id: string, presetId: PolishPresetId): Promise<void> => {
    setRepolishingId(id)
    try {
      await onRepolish(id, presetId)
    } finally {
      setRepolishingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索书面语内容、口语原文或模型名称..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value as 'all' | HistoryRecord['provider'])}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
        >
          <option value="all">全部引擎</option>
          <option value="multimodal-llm">多模态大模型</option>
          <option value="cloud-stt">云端专用 STT</option>
          <option value="local-sherpa">本地离线 ONNX</option>
        </select>
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => void onClear()}
            className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-100"
          >
            清空历史
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          暂无匹配的听写历史。在任意应用中按下快捷键说话，或前往「运行概览」试写即可生成记录。
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {new Date(item.createdAt).toLocaleString('zh-CN')} · 时长{' '}
                  {(item.durationMs / 1000).toFixed(1)}s · {item.inserted ? '已自动上屏' : '仅保存/试写'}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-blue-700">
                    {item.modelId}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                    {POLISH_PRESETS[item.presetId]?.name ?? item.presetId}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-sm leading-relaxed text-slate-900">{item.polishedText}</p>

              {item.rawText && item.rawText !== item.polishedText && (
                <div className="mt-2 rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  原始口语：{item.rawText}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCopy(item.polishedText)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                >
                  <Copy className="h-3.5 w-3.5" />
                  复制文本
                </button>

                {policy.llmEnabled ? (
                  <button
                    type="button"
                    disabled={repolishingId === item.id}
                    onClick={() =>
                      void handleRepolish(
                        item.id,
                        item.presetId === 'email-doc' ? 'instant-chat' : 'email-doc'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {repolishingId === item.id ? '重写中...' : '换风格重写'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoConfigureApiKey}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs text-slate-500 hover:bg-amber-50 hover:text-amber-800"
                    title="未配置 API Key，大模型重写功能不可用"
                  >
                    <Lock className="h-3 w-3" />
                    换风格重写（需 API Key）
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void onDelete(item.id)}
                  className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
