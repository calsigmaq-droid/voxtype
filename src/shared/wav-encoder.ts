export interface VadTrimResult {
  hasSpeech: boolean
  trimmedSamples: Int16Array
  originalDurationMs: number
  speechDurationMs: number
  peakRms: number
}

/**
 * Encodes mono 16-bit signed PCM audio into a standard RIFF WAVE buffer
 * suitable for OpenRouter / OpenAI multimodal `input_audio` payloads.
 */
export function encodePcm16ToWav(pcmSamples: Int16Array, sampleRate = 16000): Buffer {
  const numChannels = 1
  const bitsPerSample = 16
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8
  const blockAlign = (numChannels * bitsPerSample) / 8
  const dataSize = pcmSamples.byteLength
  const buffer = Buffer.alloc(44 + dataSize)

  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8, 'ascii')

  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(numChannels, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(byteRate, 28)
  buffer.writeUInt16LE(blockAlign, 32)
  buffer.writeUInt16LE(bitsPerSample, 34)

  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataSize, 40)

  const pcmBytes = Buffer.from(pcmSamples.buffer, pcmSamples.byteOffset, pcmSamples.byteLength)
  pcmBytes.copy(buffer, 44)

  return buffer
}

/**
 * Converts float32 audio samples [-1.0, 1.0] captured from Web Audio API into Int16 PCM.
 */
export function float32ToInt16(floatSamples: Float32Array): Int16Array {
  const output = new Int16Array(floatSamples.length)
  for (let i = 0; i < floatSamples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, floatSamples[i]))
    output[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff)
  }
  return output
}

/**
 * Converts Int16 PCM samples into normalized Float32Array [-1.0, 1.0] for sherpa-onnx.
 */
export function int16ToFloat32(pcmSamples: Int16Array): Float32Array {
  const output = new Float32Array(pcmSamples.length)
  for (let i = 0; i < pcmSamples.length; i += 1) {
    output[i] = pcmSamples[i] / 0x8000
  }
  return output
}

/**
 * Produces raw Base64 bytes (without data URI prefix) as required by OpenRouter `input_audio.data`.
 */
export function encodeWavToBase64(pcmSamples: Int16Array, sampleRate = 16000): string {
  return encodePcm16ToWav(pcmSamples, sampleRate).toString('base64')
}

/**
 * Local energy-based VAD gate & leading/trailing silence trimmer.
 * Rejects pure silence or clips shorter than `minSpeechMs` (default 250ms) to avoid LLM hallucinations.
 */
export function trimSilenceAndCheckSpeech(
  pcmSamples: Int16Array,
  sampleRate = 16000,
  options?: {
    rmsThreshold?: number
    minSpeechMs?: number
    paddingMs?: number
    trim?: boolean
  }
): VadTrimResult {
  const rmsThreshold = options?.rmsThreshold ?? 0.012
  const minSpeechMs = options?.minSpeechMs ?? 250
  const paddingMs = options?.paddingMs ?? 180
  const trim = options?.trim ?? true

  const originalDurationMs = Math.round((pcmSamples.length / sampleRate) * 1000)
  if (pcmSamples.length === 0) {
    return {
      hasSpeech: false,
      trimmedSamples: new Int16Array(0),
      originalDurationMs: 0,
      speechDurationMs: 0,
      peakRms: 0
    }
  }

  const frameSize = Math.max(1, Math.round((sampleRate * 20) / 1000)) // 20ms frames
  const totalFrames = Math.ceil(pcmSamples.length / frameSize)

  let firstActiveFrame = -1
  let lastActiveFrame = -1
  let activeFrameCount = 0
  let peakRms = 0

  for (let f = 0; f < totalFrames; f += 1) {
    const start = f * frameSize
    const end = Math.min(pcmSamples.length, start + frameSize)
    let sumSq = 0
    for (let i = start; i < end; i += 1) {
      const norm = pcmSamples[i] / 0x8000
      sumSq += norm * norm
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start))
    if (rms > peakRms) peakRms = rms

    if (rms >= rmsThreshold) {
      activeFrameCount += 1
      if (firstActiveFrame === -1) firstActiveFrame = f
      lastActiveFrame = f
    }
  }

  const speechDurationMs = activeFrameCount * 20
  if (firstActiveFrame === -1 || speechDurationMs < minSpeechMs) {
    return {
      hasSpeech: false,
      trimmedSamples: new Int16Array(0),
      originalDurationMs,
      speechDurationMs,
      peakRms
    }
  }

  if (!trim) {
    return {
      hasSpeech: true,
      trimmedSamples: pcmSamples,
      originalDurationMs,
      speechDurationMs,
      peakRms
    }
  }

  const paddingSamples = Math.round((sampleRate * paddingMs) / 1000)
  const sliceStart = Math.max(0, firstActiveFrame * frameSize - paddingSamples)
  const sliceEnd = Math.min(pcmSamples.length, (lastActiveFrame + 1) * frameSize + paddingSamples)

  return {
    hasSpeech: true,
    trimmedSamples: pcmSamples.slice(sliceStart, sliceEnd),
    originalDurationMs,
    speechDurationMs,
    peakRms
  }
}

/**
 * Splits long recordings (>45s) into chunks along low-energy boundaries so requests stay
 * well below OpenRouter's ~60-second upstream timeout.
 */
export function splitPcmIntoChunks(
  pcmSamples: Int16Array,
  sampleRate = 16000,
  maxChunkSeconds = 45
): Int16Array[] {
  const maxSamples = sampleRate * maxChunkSeconds
  if (pcmSamples.length <= maxSamples) {
    return [pcmSamples]
  }

  const chunks: Int16Array[] = []
  let offset = 0
  const searchWindow = sampleRate * 4 // Look 4s backward for quietest split point
  const frameSize = Math.round((sampleRate * 40) / 1000)

  while (offset < pcmSamples.length) {
    if (pcmSamples.length - offset <= maxSamples) {
      chunks.push(pcmSamples.slice(offset))
      break
    }

    const hardEnd = offset + maxSamples
    const searchStart = Math.max(offset + Math.round(maxSamples * 0.5), hardEnd - searchWindow)
    let bestSplit = hardEnd
    let lowestEnergy = Number.POSITIVE_INFINITY

    for (let pos = searchStart; pos + frameSize <= hardEnd; pos += frameSize) {
      let energy = 0
      for (let i = pos; i < pos + frameSize; i += 1) {
        const v = pcmSamples[i]
        energy += v * v
      }
      if (energy < lowestEnergy) {
        lowestEnergy = energy
        bestSplit = pos + Math.floor(frameSize / 2)
      }
    }

    chunks.push(pcmSamples.slice(offset, bestSplit))
    offset = bestSplit
  }

  return chunks
}
