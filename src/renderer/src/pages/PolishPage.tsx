import { useState } from 'react'
import { KeyRound, Lock, Plus, Trash2 } from 'lucide-react'
import { POLISH_PRESETS } from '@shared/defaults'
import { resolveEffectiveRuntime } from '@shared/policy'
import type { AppSettings, PolishMode, PolishPresetId } from '@shared/types'
import { ToggleSwitch } from '../components/ToggleSwitch'

interface PolishPageProps {
  settings: AppSettings
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
  onGoConfigureApiKey: () => void
}

const POLISH_MODES: Array<{ id: PolishMode; label: string; requiresLlm: boolean }> = [
  { id: 'single-pass-llm', label: '多模态一步直出书面语', requiresLlm: true },
  { id: 'two-stage-llm', label: '识别后文本大模型精润', requiresLlm: true },
  { id: 'rules-only', label: '仅本地 L0 规则清洗（离线可用）', requiresLlm: false },
  { id: 'off', label: '完全关闭，保留原始转写', requiresLlm: false }
]

export function PolishPage({
  settings,
  onUpdate,
  onGoConfigureApiKey
}: PolishPageProps): React.JSX.Element {
  const [spoken, setSpoken] = useState('')
  const [written, setWritten] = useState('')
  const policy = resolveEffectiveRuntime(settings)

  const handleAddTerm = async (): Promise<void> => {
    const s = spoken.trim()
    const w = written.trim()
    if (!s || !w) return
    const nextDict = [
      ...settings.polish.dictionary,
      { id: `${Date.now()}`, spoken: s, written: w, caseSensitive: false }
    ]
    await onUpdate({
      polish: { ...settings.polish, dictionary: nextDict }
    })
    setSpoken('')
    setWritten('')
  }

  const handleDeleteTerm = async (id: string): Promise<void> => {
    await onUpdate({
      polish: {
        ...settings.polish,
        dictionary: settings.polish.dictionary.filter((d) => d.id !== id)
      }
    })
  }

  return (
    <div className="space-y-5">
      {!policy.llmEnabled && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <div className="font-semibold">大模型智能书面语润色当前不可用</div>
              <p className="mt-0.5">
                未配置 API Key，已自动禁用场景预设与自定义 System Prompt，仅保留下方「本地 L0
                基础清洗」和「个人词典热词替换」。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoConfigureApiKey}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <KeyRound className="h-3.5 w-3.5" />
            前往配置 API Key
          </button>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">处理模式</h2>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {POLISH_MODES.map((m) => {
            const locked = m.requiresLlm && !policy.llmEnabled
            const active = policy.effectivePolishMode === m.id
            return (
              <button
                key={m.id}
                type="button"
                disabled={locked}
                onClick={() =>
                  void onUpdate({
                    polish: { ...settings.polish, mode: m.id }
                  })
                }
                className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition ${
                  locked
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                    : active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <span>{m.label}</span>
                {locked && <Lock className="h-3.5 w-3.5 shrink-0" />}
              </button>
            )
          })}
        </div>
      </section>

      <section
        className={`rounded-xl border border-slate-200 bg-white p-5 ${
          !policy.llmEnabled ? 'opacity-60' : ''
        }`}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">书面语场景预设（大模型）</h2>
            <p className="text-xs text-slate-500">
              决定多模态大模型或二段润色模型如何整理您的口语，不改变原意
            </p>
          </div>
          {!policy.llmEnabled && (
            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
              <Lock className="h-3 w-3" />
              需 API Key 解锁
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {(Object.keys(POLISH_PRESETS) as PolishPresetId[]).map((presetId) => {
            const preset = POLISH_PRESETS[presetId]
            const active = settings.polish.presetId === presetId
            return (
              <button
                key={presetId}
                type="button"
                disabled={!policy.llmEnabled}
                onClick={() =>
                  void onUpdate({
                    polish: { ...settings.polish, presetId }
                  })
                }
                className={`rounded-xl border p-3 text-left transition ${
                  !policy.llmEnabled
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50'
                    : active
                      ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{preset.name}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  {preset.description}
                </p>
              </button>
            )
          })}
        </div>

        <div className="mt-4">
          <label className="text-xs font-medium text-slate-700">
            附加自定义提示词（可选，追加在所选预设之后）
          </label>
          <textarea
            rows={2}
            disabled={!policy.llmEnabled}
            value={settings.polish.customSystemPrompt}
            onChange={(e) =>
              void onUpdate({
                polish: { ...settings.polish, customSystemPrompt: e.target.value }
              })
            }
            placeholder={
              policy.llmEnabled
                ? '例如：专业术语保留英文缩写，段落保持简洁明了。'
                : '配置 API Key 后可编辑自定义提示词'
            }
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-100"
          />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">本地 L0 基础清洗（离线始终可用）</h2>
        <div className="mt-2 divide-y divide-slate-100">
          <div className="flex items-center justify-between py-2.5">
            <div>
              <div className="text-xs font-medium text-slate-900">过滤口语填充词</div>
              <div className="text-xs text-slate-500">
                自动剔除句首或停顿处的「嗯、呃、那个、就是说」等口头禅
              </div>
            </div>
            <ToggleSwitch
              checked={settings.polish.removeFillers}
              onChange={(val) =>
                void onUpdate({
                  polish: { ...settings.polish, removeFillers: val }
                })
              }
            />
          </div>
          <div className="flex items-center justify-between py-2.5">
            <div>
              <div className="text-xs font-medium text-slate-900">规范化中英文混排空格与标点</div>
              <div className="text-xs text-slate-500">
                在中文与英文/数字之间自动插入半角空格并修正全角标点间距
              </div>
            </div>
            <ToggleSwitch
              checked={settings.polish.normalizeSpacing}
              onChange={(val) =>
                void onUpdate({
                  polish: { ...settings.polish, normalizeSpacing: val }
                })
              }
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900">个人专有词典（热词替换）</h2>
          <p className="text-xs text-slate-500">
            解决人名、项目代号与技术名词误识别，同时会作为上下文提示词注入大模型
          </p>
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={spoken}
            onChange={(e) => setSpoken(e.target.value)}
            placeholder="口语读音 / 常见误识别（如：语笔）"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <input
            type="text"
            value={written}
            onChange={(e) => setWritten(e.target.value)}
            placeholder="目标书面写法（如：VoxType）"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => void handleAddTerm()}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            添加词条
          </button>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">口语 / 误识别</th>
                <th className="px-3 py-2 font-medium">目标书面写法</th>
                <th className="px-3 py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {settings.polish.dictionary.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-3 py-2 text-slate-700">{entry.spoken}</td>
                  <td className="px-3 py-2 font-mono font-medium text-slate-900">
                    {entry.written}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDeleteTerm(entry.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
