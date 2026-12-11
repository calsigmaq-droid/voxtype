import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Cpu,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2
} from 'lucide-react'
import {
  CLOUD_STT_MODEL_CATALOG,
  MODEL_CATALOG,
  MULTIMODAL_MODEL_CATALOG,
  OPENROUTER_DEFAULT_BASE_URL
} from '@shared/defaults'
import { resolveEffectiveRuntime } from '@shared/policy'
import type {
  AppSettings,
  AsrProvider,
  ConnectionTestResult,
  LocalModelId,
  LocalModelRuntimeState,
  MultimodalModelCatalogItem
} from '@shared/types'
import { ToggleSwitch } from '../components/ToggleSwitch'

interface ModelsPageProps {
  settings: AppSettings
  localStates: LocalModelRuntimeState[]
  focusLocalSection?: boolean
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
  onSaveApiKey: (payload: { baseUrl: string; apiKey: string; model?: string }) => Promise<void>
  onClearApiKey: () => Promise<void>
  onTestApiKey: (payload: { baseUrl: string; apiKey?: string }) => Promise<ConnectionTestResult>
  onFetchAudioModels: (payload: {
    baseUrl: string
    apiKey?: string
  }) => Promise<MultimodalModelCatalogItem[]>
  onDownloadLocalModel: (id: LocalModelId) => Promise<void>
  onDeleteLocalModel: (id: LocalModelId) => Promise<void>
}

export function ModelsPage({
  settings,
  localStates,
  focusLocalSection = false,
  onUpdate,
  onSaveApiKey,
  onClearApiKey,
  onTestApiKey,
  onFetchAudioModels,
  onDownloadLocalModel,
  onDeleteLocalModel
}: ModelsPageProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<AsrProvider>(
    focusLocalSection ? 'local-sherpa' : settings.asr.provider
  )
  const [baseUrl, setBaseUrl] = useState(
    settings.asr.multimodal.baseUrl || OPENROUTER_DEFAULT_BASE_URL
  )
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [fetchingModels, setFetchingModels] = useState(false)
  const [liveModels, setLiveModels] = useState<MultimodalModelCatalogItem[]>(
    MULTIMODAL_MODEL_CATALOG
  )
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)

  useEffect(() => {
    if (focusLocalSection) {
      setActiveTab('local-sherpa')
    }
  }, [focusLocalSection])

  useEffect(() => {
    setBaseUrl(settings.asr.multimodal.baseUrl || OPENROUTER_DEFAULT_BASE_URL)
  }, [settings.asr.multimodal.baseUrl])

  const policy = resolveEffectiveRuntime(settings)

  const selectProvider = async (provider: AsrProvider): Promise<void> => {
    setActiveTab(provider)
    await onUpdate({
      asr: {
        ...settings.asr,
        provider
      }
    })
  }

  const handleSaveKey = async (): Promise<void> => {
    if (!apiKeyInput.trim()) {
      await onUpdate({
        asr: {
          ...settings.asr,
          multimodal: {
            ...settings.asr.multimodal,
            baseUrl: baseUrl.trim() || OPENROUTER_DEFAULT_BASE_URL
          }
        }
      })
      setTestResult({ ok: true, latencyMs: 0, message: 'Base URL 已保存。' })
      return
    }
    await onSaveApiKey({
      baseUrl: baseUrl.trim() || OPENROUTER_DEFAULT_BASE_URL,
      apiKey: apiKeyInput.trim(),
      model: settings.asr.multimodal.model
    })
    setApiKeyInput('')
    setTestResult({
      ok: true,
      latencyMs: 0,
      message: 'API Key 已通过系统钥匙串加密保存，多模态大模型与智能润色功能已启用。'
    })
  }

  const handleTest = async (): Promise<void> => {
    setTesting(true)
    try {
      const res = await onTestApiKey({
        baseUrl: baseUrl.trim() || OPENROUTER_DEFAULT_BASE_URL,
        apiKey: apiKeyInput.trim() || undefined
      })
      setTestResult(res)
      if (res.models && res.models.length > 0) {
        setLiveModels(res.models)
      }
    } finally {
      setTesting(false)
    }
  }

  const handleFetchModels = async (): Promise<void> => {
    setFetchingModels(true)
    try {
      const list = await onFetchAudioModels({
        baseUrl: baseUrl.trim() || OPENROUTER_DEFAULT_BASE_URL,
        apiKey: apiKeyInput.trim() || undefined
      })
      if (list.length > 0) {
        setLiveModels(list)
        setTestResult({
          ok: true,
          latencyMs: 0,
          message: `已从 OpenRouter 同步 ${list.length} 个支持音频输入的多模态模型。`
        })
      }
    } catch (err) {
      setTestResult({
        ok: false,
        latencyMs: 0,
        message: err instanceof Error ? err.message : '拉取模型列表失败'
      })
    } finally {
      setFetchingModels(false)
    }
  }

  return (
    <div className="space-y-5">
      {policy.isOfflineFallback && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong>当前未配置模型 API Key：</strong>即使切换到云端标签页，实际语音识别仍会自动回退为
            <strong>本地轻量化离线 ASR（SenseVoice-Small INT8）</strong>
            ，所有大模型相关功能均处于锁定状态。请在下方填写并保存 API Key 即可解锁。
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => void selectProvider('multimodal-llm')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
            activeTab === 'multimodal-llm'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Cloud className="h-3.5 w-3.5" />
          多模态大模型（默认推荐）
        </button>
        <button
          type="button"
          onClick={() => void selectProvider('cloud-stt')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
            activeTab === 'cloud-stt'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Cpu className="h-3.5 w-3.5" />
          云端专用 STT
        </button>
        <button
          type="button"
          onClick={() => void selectProvider('local-sherpa')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
            activeTab === 'local-sherpa'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <HardDrive className="h-3.5 w-3.5" />
          本地离线 ONNX（兜底）
        </button>
      </div>

      {activeTab !== 'local-sherpa' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                OpenRouter / OpenAI 兼容 API 凭证
              </h2>
              <p className="text-xs text-slate-500">
                支持 OpenRouter 官方网关及任何 OpenAI 兼容端点，密钥使用系统 safeStorage 加密保存
              </p>
            </div>
            {settings.asr.multimodal.hasApiKey ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                已配置 ({settings.asr.multimodal.apiKeyMasked})
              </span>
            ) : (
              <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                未配置 API Key
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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
              <label className="text-xs font-medium text-slate-700">
                API Key {settings.asr.multimodal.hasApiKey ? '（留空保持当前密钥不变）' : '（必填以解锁大模型）'}
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  placeholder={
                    settings.asr.multimodal.hasApiKey
                      ? settings.asr.multimodal.apiKeyMasked
                      : 'sk-or-v1-...'
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="rounded-lg border border-slate-300 px-2.5 text-slate-600 hover:bg-slate-100"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveKey()}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              加密保存 API 配置
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {testing ? '测试中...' : '测试连通性'}
            </button>
            <button
              type="button"
              disabled={fetchingModels}
              onClick={() => void handleFetchModels()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${fetchingModels ? 'animate-spin' : ''}`} />
              拉取最新音频模型
            </button>
            {settings.asr.multimodal.hasApiKey && (
              <button
                type="button"
                onClick={() => void onClearApiKey()}
                className="ml-auto rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100"
              >
                清除密钥（切回离线模式）
              </button>
            )}
          </div>

          {testResult && (
            <div
              className={`mt-3 flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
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
        </section>
      )}

      {activeTab === 'multimodal-llm' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">多模态音频传输参数</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            遵循 OpenRouter 官方规范，将 16kHz Mono 16-bit WAV 裸 Base64 通过 input_audio 直传大模型，一步完成识别与书面语整理
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">多模态音频模型</label>
              <select
                value={settings.asr.multimodal.model}
                onChange={(e) =>
                  void onUpdate({
                    asr: {
                      ...settings.asr,
                      multimodal: { ...settings.asr.multimodal, model: e.target.value }
                    }
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {liveModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.id}) {m.recommended ? '· 推荐' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">请求协议与音频格式</label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <select
                  value={settings.asr.multimodal.apiProtocol}
                  onChange={(e) =>
                    void onUpdate({
                      asr: {
                        ...settings.asr,
                        multimodal: {
                          ...settings.asr.multimodal,
                          apiProtocol: e.target.value as 'chat-completions' | 'responses'
                        }
                      }
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="chat-completions">/chat/completions</option>
                  <option value="responses">/responses</option>
                </select>
                <select
                  value={settings.asr.multimodal.audioFormat}
                  onChange={(e) =>
                    void onUpdate({
                      asr: {
                        ...settings.asr,
                        multimodal: {
                          ...settings.asr.multimodal,
                          audioFormat: e.target.value as 'wav' | 'mp3'
                        }
                      }
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="wav">WAV (16kHz PCM16)</option>
                  <option value="mp3">MP3 (需外置编码)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            <div className="flex items-center justify-between py-2.5">
              <div>
                <div className="text-xs font-medium text-slate-900">本地静音门控（VAD Gate）</div>
                <div className="text-xs text-slate-500">
                  误触按键或无人声（&lt;250ms）时直接本地丢弃，避免浪费 Token 与幻觉输出
                </div>
              </div>
              <ToggleSwitch
                checked={settings.asr.multimodal.enableVadGate}
                onChange={(val) =>
                  void onUpdate({
                    asr: {
                      ...settings.asr,
                      multimodal: { ...settings.asr.multimodal, enableVadGate: val }
                    }
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between py-2.5">
              <div>
                <div className="text-xs font-medium text-slate-900">自动裁剪首尾静音片段</div>
                <div className="text-xs text-slate-500">
                  上传前裁剪首尾无效静音，可降低 20%–35% 音频体积与响应延迟
                </div>
              </div>
              <ToggleSwitch
                checked={settings.asr.multimodal.trimSilence}
                onChange={(val) =>
                  void onUpdate({
                    asr: {
                      ...settings.asr,
                      multimodal: { ...settings.asr.multimodal, trimSilence: val }
                    }
                  })
                }
              />
            </div>
          </div>
        </section>
      )}

      {activeTab === 'cloud-stt' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">云端专用语音转写模型</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            通过 /audio/transcriptions 端点直传 WAV 二进制流，适合超长语音或与二段式大模型润色搭配使用
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">STT 模型</label>
              <select
                value={settings.asr.cloudStt.model}
                onChange={(e) =>
                  void onUpdate({
                    asr: {
                      ...settings.asr,
                      cloudStt: { ...settings.asr.cloudStt, model: e.target.value }
                    }
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {CLOUD_STT_MODEL_CATALOG.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">语言提示</label>
              <select
                value={settings.asr.cloudStt.language}
                onChange={(e) =>
                  void onUpdate({
                    asr: {
                      ...settings.asr,
                      cloudStt: {
                        ...settings.asr.cloudStt,
                        language: e.target.value as AppSettings['asr']['cloudStt']['language']
                      }
                    }
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="auto">自动检测中英混说</option>
                <option value="zh">中文优先 (zh)</option>
                <option value="en">英文优先 (en)</option>
                <option value="ja">日语 (ja)</option>
                <option value="ko">韩语 (ko)</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'local-sherpa' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                本地离线 ONNX 模型库（按需下载 · 零内置膨胀）
              </h2>
              <p className="text-xs text-slate-500">
                安装包不含权重；未配置 API Key 时默认使用轻量化的 SenseVoice-Small INT8（~230 MB）
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-slate-600">
                <span>国内镜像加速</span>
                <ToggleSwitch
                  checked={settings.asr.local.useChinaMirror}
                  onChange={(val) =>
                    void onUpdate({
                      asr: {
                        ...settings.asr,
                        local: { ...settings.asr.local, useChinaMirror: val }
                      }
                    })
                  }
                />
              </label>
              <select
                value={settings.asr.local.idleUnloadMinutes}
                onChange={(e) =>
                  void onUpdate({
                    asr: {
                      ...settings.asr,
                      local: { ...settings.asr.local, idleUnloadMinutes: Number(e.target.value) }
                    }
                  })
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
              >
                <option value={5}>空闲 5 分钟自动卸载内存</option>
                <option value={10}>空闲 10 分钟自动卸载内存</option>
                <option value={0}>常驻内存不卸载</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {MODEL_CATALOG.map((item) => {
              const state = localStates.find((s) => s.id === item.id)
              const selected = settings.asr.local.localModelId === item.id

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 transition ${
                    selected ? 'border-slate-900 bg-slate-50/70' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{item.name}</span>
                        {item.recommended && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                            默认轻量化推荐
                          </span>
                        )}
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                          磁盘 {item.sizeLabel} · 内存 {item.ramLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                      {state?.error && (
                        <p className="mt-1 text-xs text-red-600">下载/加载异常：{state.error}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {state?.installed ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdate({
                                asr: {
                                  ...settings.asr,
                                  local: { ...settings.asr.local, localModelId: item.id }
                                }
                              })
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                              selected
                                ? 'bg-slate-900 text-white'
                                : 'border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {selected ? '当前已选用' : '设为当前'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteLocalModel(item.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="删除本地模型文件"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={state?.downloading}
                          onClick={() => void onDownloadLocalModel(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {state?.downloading ? `下载中 ${state.progress}%` : '按需下载'}
                        </button>
                      )}
                    </div>
                  </div>

                  {state?.downloading && (
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-slate-900 transition-all"
                        style={{ width: `${state.progress}%` }}
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
