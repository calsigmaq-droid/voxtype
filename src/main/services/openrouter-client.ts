import { POLISH_PRESETS } from '@shared/defaults'
import { encodeWavToBase64, splitPcmIntoChunks } from '@shared/wav-encoder'
import type {
  AppSettings,
  ConnectionTestResult,
  DictionaryEntry,
  MultimodalModelCatalogItem,
  PolishPresetId
} from '@shared/types'

export interface OpenRouterFetchLike {
  (input: string, init?: RequestInit): Promise<Response>
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>
    }
  }>
  error?: { message?: string }
}

interface ResponsesApiResponse {
  output_text?: string
  output?: Array<{
    content?: Array<{ type?: string; text?: string }>
  }>
  error?: { message?: string }
}

interface OpenRouterModelsResponse {
  data?: Array<{
    id: string
    name?: string
    description?: string
    architecture?: {
      input_modalities?: string[]
    }
    pricing?: {
      prompt?: string
      audio?: string
    }
  }>
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

function buildHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey.trim()}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': 'https://voxtype.desktop',
    'X-Title': 'VoxType Desktop Voice Input'
  }
}

function buildDictionaryHint(dictionary: DictionaryEntry[]): string {
  const valid = dictionary.filter((d) => d.spoken.trim() && d.written.trim())
  if (valid.length === 0) return ''
  const terms = valid.map((d) => `${d.spoken} -> ${d.written}`).join('；')
  return `\n请严格遵循以下个人术语拼写映射：${terms}。`
}

function extractTextFromChatResponse(json: ChatCompletionResponse): string {
  const content = json.choices?.[0]?.message?.content
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    return content
      .map((part) => part.text ?? '')
      .join('')
      .trim()
  }
  return ''
}

function extractTextFromResponsesApi(json: ResponsesApiResponse): string {
  if (typeof json.output_text === 'string' && json.output_text.trim()) {
    return json.output_text.trim()
  }
  if (Array.isArray(json.output)) {
    return json.output
      .flatMap((item) => item.content ?? [])
      .map((part) => part.text ?? '')
      .join('')
      .trim()
  }
  return ''
}

export class OpenRouterClient {
  private readonly fetchImpl: OpenRouterFetchLike

  constructor(fetchImpl: OpenRouterFetchLike = fetch) {
    this.fetchImpl = fetchImpl
  }

  async transcribeMultimodalLlm(
    pcmSamples: Int16Array,
    sampleRate: number,
    settings: AppSettings,
    apiKey: string
  ): Promise<string> {
    if (!apiKey.trim()) {
      throw new Error('未配置 API Key，无法调用多模态大模型')
    }

    const chunks = splitPcmIntoChunks(pcmSamples, sampleRate, 45)
    const results: string[] = []

    for (const chunk of chunks) {
      const base64Audio = encodeWavToBase64(chunk, sampleRate)
      const text = await this.sendSingleMultimodalChunk(base64Audio, settings, apiKey)
      if (text) results.push(text)
    }

    return results.join(' ').trim()
  }

  private async sendSingleMultimodalChunk(
    rawBase64Wav: string,
    settings: AppSettings,
    apiKey: string
  ): Promise<string> {
    const { multimodal } = settings.asr
    const baseUrl = normalizeBaseUrl(multimodal.baseUrl)
    const preset = POLISH_PRESETS[settings.polish.presetId]
    const systemPrompt = settings.polish.customSystemPrompt.trim() || preset.systemPrompt
    const userInstruction =
      `请直接将下方音频内容转写并按「${preset.name}」风格整理为书面语。` +
      '不要回答语音中的问题，若无清晰人声则返回空字符串。' +
      buildDictionaryHint(settings.polish.dictionary)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), multimodal.timeoutMs)

    try {
      if (multimodal.apiProtocol === 'responses') {
        const res = await this.fetchImpl(`${baseUrl}/responses`, {
          method: 'POST',
          headers: buildHeaders(apiKey),
          signal: controller.signal,
          body: JSON.stringify({
            model: multimodal.model,
            instructions: systemPrompt,
            temperature: multimodal.temperature,
            input: [
              {
                role: 'user',
                content: [
                  { type: 'input_text', text: userInstruction },
                  {
                    type: 'input_audio',
                    input_audio: {
                      data: rawBase64Wav,
                      format: multimodal.audioFormat
                    }
                  }
                ]
              }
            ]
          })
        })

        const json = (await res.json()) as ResponsesApiResponse
        if (!res.ok) {
          throw new Error(json.error?.message || `OpenRouter 请求失败（HTTP ${res.status}）`)
        }
        return extractTextFromResponsesApi(json)
      }

      const res = await this.fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: buildHeaders(apiKey),
        signal: controller.signal,
        body: JSON.stringify({
          model: multimodal.model,
          temperature: multimodal.temperature,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: userInstruction },
                {
                  type: 'input_audio',
                  input_audio: {
                    data: rawBase64Wav,
                    format: multimodal.audioFormat
                  }
                }
              ]
            }
          ]
        })
      })

      const json = (await res.json()) as ChatCompletionResponse
      if (!res.ok) {
        throw new Error(json.error?.message || `OpenRouter 请求失败（HTTP ${res.status}）`)
      }
      return extractTextFromChatResponse(json)
    } finally {
      clearTimeout(timer)
    }
  }

  async transcribeCloudStt(
    pcmSamples: Int16Array,
    sampleRate: number,
    settings: AppSettings,
    apiKey: string
  ): Promise<string> {
    if (!apiKey.trim()) {
      throw new Error('未配置 API Key，无法调用云端专用 STT 接口')
    }

    const baseUrl = normalizeBaseUrl(settings.asr.multimodal.baseUrl)
    const { cloudStt } = settings.asr
    const chunks = splitPcmIntoChunks(pcmSamples, sampleRate, 45)
    const parts: string[] = []

    for (const chunk of chunks) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), settings.asr.multimodal.timeoutMs)
      try {
        const body: Record<string, unknown> = {
          model: cloudStt.model,
          input_audio: {
            data: encodeWavToBase64(chunk, sampleRate),
            format: cloudStt.audioFormat
          }
        }
        if (cloudStt.language !== 'auto') {
          body.language = cloudStt.language
        }

        const res = await this.fetchImpl(`${baseUrl}/audio/transcriptions`, {
          method: 'POST',
          headers: buildHeaders(apiKey),
          signal: controller.signal,
          body: JSON.stringify(body)
        })
        const json = (await res.json()) as { text?: string; error?: { message?: string } }
        if (!res.ok) {
          throw new Error(json.error?.message || `云端 STT 失败（HTTP ${res.status}）`)
        }
        if (json.text?.trim()) parts.push(json.text.trim())
      } finally {
        clearTimeout(timer)
      }
    }

    return parts.join(' ').trim()
  }

  async polishTextWithLlm(
    rawText: string,
    settings: AppSettings,
    apiKey: string,
    overridePresetId?: PolishPresetId
  ): Promise<string> {
    if (!apiKey.trim()) {
      throw new Error('未配置 API Key，大模型书面润色不可用')
    }
    const baseUrl = normalizeBaseUrl(settings.asr.multimodal.baseUrl)
    const presetId = overridePresetId ?? settings.polish.presetId
    const preset = POLISH_PRESETS[presetId]
    const systemPrompt =
      (!overridePresetId && settings.polish.customSystemPrompt.trim()) || preset.systemPrompt

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), settings.polish.timeoutMs)

    try {
      const res = await this.fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: buildHeaders(apiKey),
        signal: controller.signal,
        body: JSON.stringify({
          model: settings.polish.llmModel || settings.asr.multimodal.model,
          temperature: 0.1,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content:
                `请整理以下口语转写文本为书面语（只输出最终文本）：\n${rawText}` +
                buildDictionaryHint(settings.polish.dictionary)
            }
          ]
        })
      })
      const json = (await res.json()) as ChatCompletionResponse
      if (!res.ok) {
        throw new Error(json.error?.message || `文本润色失败（HTTP ${res.status}）`)
      }
      return extractTextFromChatResponse(json) || rawText
    } finally {
      clearTimeout(timer)
    }
  }

  async fetchAudioModels(baseUrl: string, apiKey: string): Promise<MultimodalModelCatalogItem[]> {
    const normalized = normalizeBaseUrl(baseUrl)
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (apiKey.trim()) {
      headers.Authorization = `Bearer ${apiKey.trim()}`
    }

    const res = await this.fetchImpl(`${normalized}/models`, {
      method: 'GET',
      headers
    })
    if (!res.ok) {
      throw new Error(`拉取模型列表失败（HTTP ${res.status}）`)
    }

    const json = (await res.json()) as OpenRouterModelsResponse
    const items = (json.data ?? [])
      .filter((m) => (m.architecture?.input_modalities ?? []).includes('audio'))
      .filter((m) => !m.id.endsWith(':batch') && !m.id.startsWith('~'))
      .slice(0, 30)
      .map((m): MultimodalModelCatalogItem => {
        const provider = m.id.includes('/') ? m.id.split('/')[0] : 'OpenRouter'
        return {
          id: m.id,
          name: m.name || m.id,
          provider,
          supportedFormats: ['wav', 'mp3'],
          pricingHint: m.pricing?.prompt === '0' ? '免费额度' : '按量计费',
          description: (m.description || '支持音频多模态输入').slice(0, 96)
        }
      })

    return items
  }

  async testConnection(baseUrl: string, apiKey: string): Promise<ConnectionTestResult> {
    const started = Date.now()
    if (!apiKey.trim()) {
      return {
        ok: false,
        latencyMs: 0,
        message: '请输入有效的 API Key 后再测试连接。'
      }
    }

    try {
      const normalized = normalizeBaseUrl(baseUrl)
      // Verify auth key validity on OpenRouter /auth/key if openrouter.ai, else probe /models
      if (normalized.includes('openrouter.ai')) {
        const authRes = await this.fetchImpl(`${normalized}/auth/key`, {
          method: 'GET',
          headers: buildHeaders(apiKey)
        })
        if (!authRes.ok) {
          const latencyMs = Date.now() - started
          return {
            ok: false,
            latencyMs,
            message:
              authRes.status === 401
                ? 'API Key 无效或已过期（HTTP 401）。'
                : `鉴权检查失败（HTTP ${authRes.status}）。`
          }
        }
      }

      const models = await this.fetchAudioModels(normalized, apiKey)
      const latencyMs = Date.now() - started
      return {
        ok: true,
        latencyMs,
        audioModelCount: models.length,
        models,
        message: `连接成功（${latencyMs}ms），检测到 ${models.length} 个支持音频输入的多模态模型。`
      }
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : '网络连接失败，请检查 Base URL 与网络环境。'
      }
    }
  }
}
