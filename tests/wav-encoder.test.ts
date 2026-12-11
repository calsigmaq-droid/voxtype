import { describe, expect, it } from 'vitest'
import {
  encodePcm16ToWav,
  encodeWavToBase64,
  float32ToInt16,
  splitPcmIntoChunks,
  trimSilenceAndCheckSpeech
} from '@shared/wav-encoder'

describe('wav-encoder', () => {
  it('writes a valid 16kHz mono PCM16 RIFF WAVE header', () => {
    const pcm = new Int16Array([0, 16384, -16384, 32767])
    const wav = encodePcm16ToWav(pcm, 16000)

    expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE')
    expect(wav.toString('ascii', 12, 16)).toBe('fmt ')
    expect(wav.readUInt16LE(20)).toBe(1) // PCM
    expect(wav.readUInt16LE(22)).toBe(1) // Mono
    expect(wav.readUInt32LE(24)).toBe(16000) // Sample rate
    expect(wav.readUInt16LE(34)).toBe(16) // 16-bit
    expect(wav.toString('ascii', 36, 40)).toBe('data')
    expect(wav.readUInt32LE(40)).toBe(8) // 4 samples * 2 bytes
    expect(wav.byteLength).toBe(52)
  })

  it('produces raw base64 bytes without a data URI prefix', () => {
    const floatSamples = new Float32Array([0, 0.5, -0.5, 1.2, -1.2])
    const pcm = float32ToInt16(floatSamples)
    const b64 = encodeWavToBase64(pcm, 16000)

    expect(b64.startsWith('data:')).toBe(false)
    expect(Buffer.from(b64, 'base64').toString('ascii', 0, 4)).toBe('RIFF')
  })

  it('rejects pure silence or sub-250ms noise via VAD gate', () => {
    const silent = new Int16Array(16000) // 1s silence
    const res = trimSilenceAndCheckSpeech(silent, 16000)
    expect(res.hasSpeech).toBe(false)
    expect(res.speechDurationMs).toBe(0)
  })

  it('trims leading and trailing silence while preserving speech segment', () => {
    const sampleRate = 16000
    const pcm = new Int16Array(sampleRate * 3) // 1s silence + 1s tone + 1s silence
    for (let i = sampleRate; i < sampleRate * 2; i += 1) {
      pcm[i] = Math.round(Math.sin((2 * Math.PI * 300 * i) / sampleRate) * 10000)
    }
    const res = trimSilenceAndCheckSpeech(pcm, sampleRate, { trim: true })
    expect(res.hasSpeech).toBe(true)
    expect(res.speechDurationMs).toBeGreaterThanOrEqual(900)
    expect(res.trimmedSamples.length).toBeLessThan(pcm.length)
  })

  it('splits long recordings into bounded chunks for upstream timeout safety', () => {
    const sampleRate = 16000
    const pcm = new Int16Array(sampleRate * 100) // 100 seconds
    const chunks = splitPcmIntoChunks(pcm, sampleRate, 45)
    expect(chunks.length).toBeGreaterThanOrEqual(3)
    for (const chunk of chunks) {
      expect(chunk.length).toBeGreaterThan(0)
      expect(chunk.length).toBeLessThanOrEqual(sampleRate * 45)
    }
    const totalSamples = chunks.reduce((sum, c) => sum + c.length, 0)
    expect(totalSamples).toBe(pcm.length)
  })
})
