import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/defaults'
import { OpenRouterClient } from '../src/main/services/openrouter-client'
import type { AppSettings } from '../src/shared/types'

function makeSpeechSamples(durationSec = 1, sampleRate = 16000): Int16Array {
  const count = Math.floor(durationSec * sampleRate)
  const samples = new Int16Array(count)
  for (let i = 0; i < count; i += 1) {
    samples[i] = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 9000)
  }
  return samples
}

function makeConfiguredSettings(): AppSettings {
  const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as AppSettings
  settings.asr.multimodal.hasApiKey = true
  settings.asr.multimodal.baseUrl = 'https://openrouter.ai/api/v1'
  settings.asr.multimodal.model = 'google/gemini-2.5-flash-lite'
  return settings
}

describe('OpenRouterClient multimodal audio protocol', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends raw base64 WAV (without data URI prefix) in input_audio to /chat/completions', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '今天我们完成了架构评审。' } }]
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = new OpenRouterClient()
    const settings = makeConfiguredSettings()
    const out = await client.transcribeMultimodalLlm(
      makeSpeechSamples(1),
      16000,
      settings,
      'sk-or-test-key'
    )

    expect(out).toBe('今天我们完成了架构评审。')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    const body = JSON.parse(String(init.body)) as {
      model: string
      messages: Array<{ role: string; content: unknown }>
    }
    expect(body.model).toBe('google/gemini-2.5-flash-lite')
    const userMsg = body.messages.find((m) => m.role === 'user')
    const parts = userMsg?.content as Array<{
      type: string
      input_audio?: { data: string; format: string }
    }>
    const audioPart = parts.find((p) => p.type === 'input_audio')
    expect(audioPart?.input_audio?.format).toBe('wav')
    expect(audioPart?.input_audio?.data.startsWith('data:')).toBe(false)

    // Verify decoded base64 begins with RIFF...WAVE header
    const decoded = Buffer.from(audioPart!.input_audio!.data, 'base64')
    expect(decoded.subarray(0, 4).toString('ascii')).toBe('RIFF')
    expect(decoded.subarray(8, 12).toString('ascii')).toBe('WAVE')
  })

  it('supports /responses protocol with input_audio payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        output_text: '已通过新版 Responses 接口整理。'
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = new OpenRouterClient()
    const settings = makeConfiguredSettings()
    settings.asr.multimodal.apiProtocol = 'responses'

    const out = await client.transcribeMultimodalLlm(
      makeSpeechSamples(0.6),
      16000,
      settings,
      'sk-or-test-key'
    )
    expect(out).toBe('已通过新版 Responses 接口整理。')
    const [url] = fetchMock.mock.calls[0] as [string]
    expect(url).toBe('https://openrouter.ai/api/v1/responses')
  })

  it('filters audio-capable models from GET /models', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            id: 'google/gemini-2.5-flash-lite',
            name: 'Gemini 2.5 Flash Lite',
            architecture: { input_modalities: ['text', 'audio'] }
          },
          {
            id: 'meta-llama/llama-3.3-70b-instruct',
            name: 'Llama 3.3 70B',
            architecture: { input_modalities: ['text'] }
          }
        ]
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = new OpenRouterClient()
    const models = await client.fetchAudioModels('https://openrouter.ai/api/v1', 'sk-or-test')
    expect(models.map((m) => m.id)).toEqual(['google/gemini-2.5-flash-lite'])
  })
})
