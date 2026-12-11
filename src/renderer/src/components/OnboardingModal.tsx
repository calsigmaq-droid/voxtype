import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Eye, EyeOff, KeyRound, Mic, ShieldCheck } from 'lucide-react'
import { MULTIMODAL_MODEL_CATALOG, OPENROUTER_DEFAULT_BASE_URL } from '@shared/defaults'
import type { ConnectionTestResult } from '@shared/types'

interface OnboardingModalProps {
  open: boolean
  initialBaseUrl: string
  initialModel: string
  onComplete: (payload: { baseUrl: string; apiKey: string; model: string }) => Promise<void>
  onDecline: () => Promise<void>
  onTest: (payload: { baseUrl: string; apiKey: string }) => Promise<ConnectionTestResult>
}

export function OnboardingModal({
  open,
  initialBaseUrl,
  initialModel,
  onComplete,
  onDecline,
  onTest
}: OnboardingModalProps): React.JSX.Element | null {
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl || OPENROUTER_DEFAULT_BASE_URL)
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(initialModel || MULTIMODAL_MODEL_CATALOG[0].id)
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)

  if (!open) return null

  const handleTest = async (): Promise<void> => {
    setTesting(true)
    try {
      const res = await onTest({ baseUrl, apiKey })
      setTestResult(res)
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async (): Promise<void> => {
    if (!apiKey.trim()) {
      setTestResult({
        ok: false,
        latencyMs: 0,
        message: '请输入模型 API Key，或点击下方按钮暂不配置并切换本地轻量化离线模式。'
      })
      return
    }
    setSubmitting(true)
    try {
      await onComplete({ baseUrl: baseUrl.trim(), apiKey: apiKey.trim(), model })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDecline = async (): Promise<void> => {
    setSubmitting(true)
    try {
      await onDecline()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Mic className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">欢迎使用 VoxType 语笔</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              配置 OpenRouter / OpenAI 兼容 API Key 后，即可启用默认<strong>多模态大模型一步直出书面语</strong>与智能场景润色。密钥将通过系统钥匙串加密保存在本地。
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3.5">
          <div>
            <label className="text-xs font-medium text-slate-700">Base URL</label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              placeholder="https://openrouter.ai/api/v1"
            />
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>模型 API Key</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                safeStorage 本地加密
              </span>
            </label>
            <div className="mt-1 flex gap-2">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value)
                  setTestResult(null)
                }}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                placeholder="sk-or-v1-..."
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="rounded-lg border border-slate-300 px-2.5 text-slate-600 hover:bg-slate-100"
                title={showKey ? '隐藏密钥' : '显示密钥'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <button
                type="button"
                disabled={testing || !apiKey.trim()}
                onClick={() => void handleTest()}
                className="rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                {testing ? '测试中...' : '测试连接'}
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700">默认多模态音频模型</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {MULTIMODAL_MODEL_CATALOG.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}（{item.id}）{item.recommended ? ' · 推荐' : ''}
                </option>
              ))}
            </select>
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            <strong>如果不填写 API Key：</strong>系统将自动切换为<strong>本地离线轻量化 ASR（SenseVoice-Small）</strong>，仅保留本地基础规则清洗与个人词典，<strong>所有大模型多模态识别与智能书面语润色功能将不可用</strong>（后续可随时在设置页补充 API Key 解锁）。
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleDecline()}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            暂不配置，先用本地轻量化离线 ASR
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            保存并启用多模态大模型
          </button>
        </div>
      </div>
    </div>
  )
}
