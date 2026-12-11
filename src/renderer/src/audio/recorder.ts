const TARGET_SAMPLE_RATE = 16000

function downsampleBuffer(
  buffer: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number
): Int16Array {
  if (targetSampleRate >= inputSampleRate) {
    const out = new Int16Array(buffer.length)
    for (let i = 0; i < buffer.length; i += 1) {
      const s = Math.max(-1, Math.min(1, buffer[i]))
      out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff)
    }
    return out
  }

  const ratio = inputSampleRate / targetSampleRate
  const newLength = Math.round(buffer.length / ratio)
  const result = new Int16Array(newLength)
  let offsetResult = 0
  let offsetBuffer = 0

  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio)
    let accum = 0
    let count = 0
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i += 1) {
      accum += buffer[i]
      count += 1
    }
    const sample = count > 0 ? Math.max(-1, Math.min(1, accum / count)) : 0
    result[offsetResult] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff)
    offsetResult += 1
    offsetBuffer = nextOffsetBuffer
  }

  return result
}

function int16ArrayToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export class MicrophoneRecorder {
  private stream: MediaStream | null = null
  private audioCtx: AudioContext | null = null
  private processor: ScriptProcessorNode | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private chunks: Int16Array[] = []
  private startedAt = 0
  private lastLevelSent = 0
  private active = false

  isRecording(): boolean {
    return this.active
  }

  async start(deviceId: string, onLevel: (level: number) => void): Promise<void> {
    if (this.active) return

    const audioConstraints: MediaTrackConstraints = {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    }
    if (deviceId && deviceId !== 'default') {
      audioConstraints.deviceId = { exact: deviceId }
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
    this.audioCtx = new AudioContext()
    this.source = this.audioCtx.createMediaStreamSource(this.stream)
    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1)
    this.chunks = []
    this.startedAt = Date.now()
    this.active = true

    this.processor.onaudioprocess = (event: AudioProcessingEvent) => {
      if (!this.active || !this.audioCtx) return
      const input = event.inputBuffer.getChannelData(0)
      const pcm16 = downsampleBuffer(input, this.audioCtx.sampleRate, TARGET_SAMPLE_RATE)
      this.chunks.push(pcm16)

      const now = Date.now()
      if (now - this.lastLevelSent >= 80) {
        this.lastLevelSent = now
        let sumSq = 0
        for (let i = 0; i < input.length; i += 1) {
          sumSq += input[i] * input[i]
        }
        const rms = Math.sqrt(sumSq / Math.max(1, input.length))
        onLevel(Math.min(1, rms * 5))
      }
    }

    this.source.connect(this.processor)
    this.processor.connect(this.audioCtx.destination)
  }

  stop(): { pcmInt16Base64: string; sampleRate: number; durationMs: number } {
    this.active = false
    const durationMs = Math.max(0, Date.now() - this.startedAt)
    const totalLen = this.chunks.reduce((sum, c) => sum + c.length, 0)
    const merged = new Int16Array(totalLen)
    let offset = 0
    for (const chunk of this.chunks) {
      merged.set(chunk, offset)
      offset += chunk.length
    }
    this.cleanup()

    return {
      pcmInt16Base64: int16ArrayToBase64(merged),
      sampleRate: TARGET_SAMPLE_RATE,
      durationMs
    }
  }

  cancel(): void {
    this.active = false
    this.chunks = []
    this.cleanup()
  }

  private cleanup(): void {
    try {
      this.processor?.disconnect()
      this.source?.disconnect()
      void this.audioCtx?.close()
      this.stream?.getTracks().forEach((t) => t.stop())
    } catch {
      // Ignore cleanup failures
    }
    this.processor = null
    this.source = null
    this.audioCtx = null
    this.stream = null
    this.chunks = []
  }
}
