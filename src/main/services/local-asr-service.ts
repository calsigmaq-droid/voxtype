import { createWriteStream, existsSync, mkdirSync, rmSync } from 'fs'
import { join } from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { app } from 'electron'
import { MODEL_CATALOG } from '@shared/defaults'
import { int16ToFloat32 } from '@shared/wav-encoder'
import type { LocalAsrConfig, LocalModelId, LocalModelRuntimeState } from '@shared/types'

const execFileAsync = promisify(execFile)

interface SherpaOfflineStream {
  acceptWaveform: (input: { sampleRate: number; samples: Float32Array }) => void
}

interface SherpaOfflineRecognizer {
  createStream: () => SherpaOfflineStream
  decode: (stream: SherpaOfflineStream) => void
  getResult: (stream: SherpaOfflineStream) => { text?: string }
}

interface SherpaModuleLike {
  OfflineRecognizer: new (config: Record<string, unknown>) => SherpaOfflineRecognizer
}

export class LocalAsrService {
  private readonly modelsRoot: string
  private readonly states = new Map<LocalModelId, LocalModelRuntimeState>()
  private readonly onStatesChanged?: (states: LocalModelRuntimeState[]) => void

  private loadedModelId: LocalModelId | null = null
  private recognizer: SherpaOfflineRecognizer | null = null
  private unloadTimer: NodeJS.Timeout | null = null

  constructor(onStatesChanged?: (states: LocalModelRuntimeState[]) => void) {
    this.modelsRoot = join(app.getPath('userData'), 'models')
    mkdirSync(this.modelsRoot, { recursive: true })
    this.onStatesChanged = onStatesChanged
    this.refreshInstalledStates()
  }

  private getModelDir(id: LocalModelId): string {
    const item = MODEL_CATALOG.find((m) => m.id === id)
    if (!item) return join(this.modelsRoot, id)
    return join(this.modelsRoot, item.archiveDirName)
  }

  private isModelFilesPresent(id: LocalModelId): boolean {
    const dir = this.getModelDir(id)
    if (!existsSync(dir)) return false
    const tokensPath = join(dir, 'tokens.txt')
    const modelInt8 = join(dir, 'model.int8.onnx')
    const modelFp32 = join(dir, 'model.onnx')
    const encoderInt8 = join(dir, 'encoder.int8.onnx')
    return (
      existsSync(tokensPath) &&
      (existsSync(modelInt8) || existsSync(modelFp32) || existsSync(encoderInt8))
    )
  }

  refreshInstalledStates(): LocalModelRuntimeState[] {
    for (const item of MODEL_CATALOG) {
      const prev = this.states.get(item.id)
      const installed = this.isModelFilesPresent(item.id)
      this.states.set(item.id, {
        id: item.id,
        installed,
        downloading: prev?.downloading ?? false,
        progress: installed ? 100 : (prev?.progress ?? 0),
        diskPath: installed ? this.getModelDir(item.id) : undefined,
        error: prev?.error
      })
    }
    return this.getStates()
  }

  getStates(): LocalModelRuntimeState[] {
    return MODEL_CATALOG.map((item) => {
      return (
        this.states.get(item.id) ?? {
          id: item.id,
          installed: false,
          downloading: false,
          progress: 0
        }
      )
    })
  }

  isInstalled(id: LocalModelId): boolean {
    return this.isModelFilesPresent(id)
  }

  private emitStates(): void {
    this.onStatesChanged?.(this.getStates())
  }

  async downloadModel(id: LocalModelId, useChinaMirror: boolean): Promise<LocalModelRuntimeState> {
    const spec = MODEL_CATALOG.find((m) => m.id === id)
    if (!spec) {
      throw new Error(`未知本地模型：${id}`)
    }

    if (this.isModelFilesPresent(id)) {
      this.refreshInstalledStates()
      this.emitStates()
      return this.states.get(id)!
    }

    const current = this.states.get(id)
    if (current?.downloading) {
      return current
    }

    this.states.set(id, {
      id,
      installed: false,
      downloading: true,
      progress: 1,
      error: undefined
    })
    this.emitStates()

    const archivePath = join(this.modelsRoot, `${spec.archiveDirName}.tar.bz2`)
    const primaryUrl = useChinaMirror && spec.mirrorUrl.endsWith('.tar.bz2')
      ? spec.mirrorUrl
      : spec.downloadUrl

    try {
      const res = await fetch(primaryUrl, { redirect: 'follow' })
      if (!res.ok || !res.body) {
        throw new Error(`模型下载失败（HTTP ${res.status}）`)
      }

      const totalBytes = Number(res.headers.get('content-length') || '0')
      let downloaded = 0
      const out = createWriteStream(archivePath)
      const reader = res.body.getReader()
      let lastReportedPct = 1

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          if (value) {
            out.write(Buffer.from(value))
            downloaded += value.byteLength
            if (totalBytes > 0) {
              const pct = Math.min(95, Math.max(1, Math.round((downloaded / totalBytes) * 95)))
              if (pct >= lastReportedPct + 2) {
                lastReportedPct = pct
                this.states.set(id, {
                  id,
                  installed: false,
                  downloading: true,
                  progress: pct
                })
                this.emitStates()
              }
            }
          }
        }
      } finally {
        out.end()
      }

      // Extract tar.bz2 archive using system tar
      await execFileAsync('tar', ['-xjf', archivePath, '-C', this.modelsRoot])
      rmSync(archivePath, { force: true })

      this.states.set(id, {
        id,
        installed: this.isModelFilesPresent(id),
        downloading: false,
        progress: 100,
        diskPath: this.getModelDir(id)
      })
      this.emitStates()
      return this.states.get(id)!
    } catch (err) {
      rmSync(archivePath, { force: true })
      const message = err instanceof Error ? err.message : '模型下载或解压失败'
      this.states.set(id, {
        id,
        installed: false,
        downloading: false,
        progress: 0,
        error: message
      })
      this.emitStates()
      throw new Error(message)
    }
  }

  deleteModel(id: LocalModelId): LocalModelRuntimeState[] {
    if (this.loadedModelId === id) {
      this.unload()
    }
    const dir = this.getModelDir(id)
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true })
    }
    this.states.set(id, {
      id,
      installed: false,
      downloading: false,
      progress: 0,
      error: undefined
    })
    this.emitStates()
    return this.getStates()
  }

  unload(): void {
    if (this.unloadTimer) {
      clearTimeout(this.unloadTimer)
      this.unloadTimer = null
    }
    this.recognizer = null
    this.loadedModelId = null
  }

  private scheduleIdleUnload(minutes: number): void {
    if (this.unloadTimer) {
      clearTimeout(this.unloadTimer)
      this.unloadTimer = null
    }
    if (minutes <= 0) return
    this.unloadTimer = setTimeout(
      () => {
        this.unload()
      },
      minutes * 60 * 1000
    )
  }

  private ensureRecognizer(config: LocalAsrConfig): SherpaOfflineRecognizer {
    const modelId = config.localModelId
    if (this.recognizer && this.loadedModelId === modelId) {
      return this.recognizer
    }

    if (!this.isModelFilesPresent(modelId)) {
      throw new Error(
        `本地离线模型尚未下载（${modelId}）。请前往「语音模型与 API -> 本地离线 ONNX」一键下载轻量化 SenseVoice 模型（约 230 MB），或配置 OpenRouter API Key。`
      )
    }

    const dir = this.getModelDir(modelId)
    const tokens = join(dir, 'tokens.txt')
    const modelFile = existsSync(join(dir, 'model.int8.onnx'))
      ? join(dir, 'model.int8.onnx')
      : join(dir, 'model.onnx')

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sherpa = require('sherpa-onnx-node') as SherpaModuleLike

    const modelConfig: Record<string, unknown> = {
      tokens,
      numThreads: Math.max(1, config.numThreads || 4),
      provider: 'cpu',
      debug: 0
    }

    if (modelId === 'sensevoice-small-int8') {
      modelConfig.senseVoice = {
        model: modelFile,
        language: config.language === 'auto' ? '' : config.language,
        useInverseTextNormalization: 1
      }
    } else if (modelId === 'firered-asr2-ctc-int8') {
      modelConfig.fireRedAsr = {
        encoder: existsSync(join(dir, 'encoder.int8.onnx'))
          ? join(dir, 'encoder.int8.onnx')
          : modelFile,
        decoder: existsSync(join(dir, 'decoder.int8.onnx'))
          ? join(dir, 'decoder.int8.onnx')
          : ''
      }
    } else {
      modelConfig.paraformer = { model: modelFile }
    }

    this.unload()
    this.recognizer = new sherpa.OfflineRecognizer({
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig
    })
    this.loadedModelId = modelId
    return this.recognizer
  }

  async transcribe(
    pcmSamples: Int16Array,
    sampleRate: number,
    config: LocalAsrConfig
  ): Promise<string> {
    const recognizer = this.ensureRecognizer(config)
    const stream = recognizer.createStream()
    stream.acceptWaveform({
      sampleRate,
      samples: int16ToFloat32(pcmSamples)
    })
    recognizer.decode(stream)
    const result = recognizer.getResult(stream)
    this.scheduleIdleUnload(config.idleUnloadMinutes)
    return (result.text ?? '').trim()
  }
}
