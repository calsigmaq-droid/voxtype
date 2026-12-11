import type {
  AppSettings,
  CloudSttModelCatalogItem,
  ModelCatalogItem,
  MultimodalModelCatalogItem,
  PolishPresetId
} from './types'

export const OPENROUTER_DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1'

export const MULTIMODAL_MODEL_CATALOG: MultimodalModelCatalogItem[] = [
  {
    id: 'google/gemini-2.5-flash-lite',
    name: 'Gemini 2.5 Flash Lite',
    provider: 'Google (via OpenRouter)',
    recommended: true,
    supportedFormats: ['wav', 'mp3'],
    pricingHint: '极低成本 / 低延迟',
    description:
      '原生支持音频模态输入，响应快、中文与中英混说理解准确，适合高频桌面语音输入一步完成转写与书面化。'
  },
  {
    id: 'qwen/qwen3.8-omni-flash',
    name: 'Qwen 3.8 Omni Flash',
    provider: 'Qwen (via OpenRouter)',
    supportedFormats: ['wav', 'mp3'],
    pricingHint: '超低成本 / 中文优势',
    description: '通义全模态轻量模型，中文口语、国内专有名词与方言口音适应性强，性价比高。'
  },
  {
    id: 'google/gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    provider: 'Google (via OpenRouter)',
    supportedFormats: ['wav', 'mp3'],
    pricingHint: '低成本 / 新一代轻量多模态',
    description: '新一代轻量原生多模态模型，长句逻辑梳理与书面化表达更强。'
  },
  {
    id: 'openai/gpt-audio-mini',
    name: 'GPT Audio Mini',
    provider: 'OpenAI (via OpenRouter)',
    supportedFormats: ['wav', 'mp3'],
    pricingHint: '均衡成本 / 原生音频',
    description: 'OpenAI 轻量原生音频理解模型，适合中英双语和英文书面表达场景。'
  },
  {
    id: 'mistralai/voxtral-small-24b-2507',
    name: 'Voxtral Small 24B',
    provider: 'Mistral (via OpenRouter)',
    supportedFormats: ['wav', 'mp3'],
    pricingHint: '开源权重 / 多语种语音',
    description: '专注音频理解的开源多模态语音模型，支持多语言转写与指令理解。'
  }
]

export const CLOUD_STT_MODEL_CATALOG: CloudSttModelCatalogItem[] = [
  {
    id: 'openai/whisper-large-v3-turbo',
    name: 'Whisper Large v3 Turbo',
    provider: 'OpenAI (via OpenRouter)',
    recommended: true,
    description: '均衡高速多语种专用转写模型，适合逐字转写。'
  },
  {
    id: 'qwen/qwen-audio-3.1-asr-flash',
    name: 'Qwen-Audio 3.1 ASR Flash',
    provider: 'Qwen (via OpenRouter)',
    description: '中文与中英混说专用高速语音转写模型。'
  },
  {
    id: 'mistralai/voxtral-mini-transcribe-3-0',
    name: 'Voxtral Mini Transcribe 3',
    provider: 'Mistral (via OpenRouter)',
    description: '轻量高速多语言转写模型。'
  },
  {
    id: 'google/gemini-3.5-transcribe',
    name: 'Gemini 3.5 Transcribe',
    provider: 'Google (via OpenRouter)',
    description: 'Google 专用语音转写端点，标点与语种切换表现稳定。'
  }
]

export const MODEL_CATALOG: ModelCatalogItem[] = [
  {
    id: 'sensevoice-small-int8',
    name: 'SenseVoice-Small (INT8 ONNX)',
    family: 'FunAudioLLM / sherpa-onnx',
    sourceUrl: 'https://github.com/QwenAudio/SenseVoice',
    downloadUrl:
      'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2',
    mirrorUrl:
      'https://hf-mirror.com/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/main/model.int8.onnx',
    archiveDirName: 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17',
    languages: ['中文', '英文', '粤语', '日语', '韩语'],
    sizeLabel: '~230 MB',
    ramLabel: '~450 MB',
    speedTier: 'ultra-fast',
    recommended: true,
    description:
      '轻量化默认离线模型：非自回归架构，CPU 推理百毫秒级，原生支持标点与逆文本正则化（ITN）。'
  },
  {
    id: 'firered-asr2-ctc-int8',
    name: 'FireRedASR2-CTC (INT8 ONNX)',
    family: 'FireRedTeam / sherpa-onnx',
    sourceUrl: 'https://github.com/FireRedTeam/FireRedASR',
    downloadUrl:
      'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-fire-red-asr2-ctc-zh_en-int8-2026-02-25.tar.bz2',
    mirrorUrl:
      'https://gh-proxy.com/https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-fire-red-asr2-ctc-zh_en-int8-2026-02-25.tar.bz2',
    archiveDirName: 'sherpa-onnx-fire-red-asr2-ctc-zh_en-int8-2026-02-25',
    languages: ['中文', '英文', '部分方言'],
    sizeLabel: '~650 MB',
    ramLabel: '~1.0 GB',
    speedTier: 'fast',
    description: '工业级中英双语模型，在普通话、口音与会议口语场景下识别准确率突出。'
  },
  {
    id: 'funasr-nano-int8',
    name: 'Fun-ASR-Nano-2512 (INT8 ONNX)',
    family: 'Tongyi Lab / sherpa-onnx',
    sourceUrl: 'https://github.com/QwenAudio/Fun-ASR',
    downloadUrl:
      'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-funasr-nano-int8-2025-12-30.tar.bz2',
    mirrorUrl:
      'https://gh-proxy.com/https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-funasr-nano-int8-2025-12-30.tar.bz2',
    archiveDirName: 'sherpa-onnx-funasr-nano-int8-2025-12-30',
    languages: ['中文(含7大方言/26种口音)', '英文', '日语'],
    sizeLabel: '~1.0 GB',
    ramLabel: '~1.8 GB',
    speedTier: 'balanced',
    description: '800M 端到端语音大模型，针对高噪声、方言与复杂背景音深度优化。'
  },
  {
    id: 'qwen3-asr-0.6b-int8',
    name: 'Qwen3-ASR-0.6B (INT8 ONNX)',
    family: 'Qwen / sherpa-onnx',
    sourceUrl: 'https://huggingface.co/collections/Qwen/qwen3-asr',
    downloadUrl:
      'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25.tar.bz2',
    mirrorUrl:
      'https://gh-proxy.com/https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25.tar.bz2',
    archiveDirName: 'sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25',
    languages: ['多语言', '中文', '英文'],
    sizeLabel: '~1.0 GB',
    ramLabel: '~1.8 GB',
    speedTier: 'balanced',
    description: '通义千问新一代轻量多语言语音大模型，具备更强的语义纠错与跨语种混说理解能力。'
  }
]

export const POLISH_PRESETS: Record<
  PolishPresetId,
  { name: string; description: string; systemPrompt: string }
> = {
  'general-written': {
    name: '通用书面语',
    description: '去除口头禅、重复词与语病，保留原意并补充规范标点。',
    systemPrompt:
      '你是桌面端语音输入法的书面语整理引擎。请忠实理解用户语音内容，去除语气词、重复与口误（如自我纠正时仅保留最终意图），整理为自然、简洁、准确的书面语。严禁回答语音中的问题或编造未提及信息；若无有效人声，返回空字符串；只输出最终文本。'
  },
  'email-doc': {
    name: '邮件与文档',
    description: '适合正式邮件、周报、方案与纪要，语气清晰克制、结构紧凑。',
    systemPrompt:
      '你是桌面端语音输入法的书面语整理引擎。请将用户语音转写并整理为正式、得体、条理清晰的书面表达，适用于邮件、周报或方案文档。严禁回答问题或扩写事实，只输出最终文本。'
  },
  'instant-chat': {
    name: '即时通讯',
    description: '适合飞书、微信、Slack 等聊天工具，简洁顺口不过度书面化。',
    systemPrompt:
      '你是桌面端语音输入法的文字整理引擎。请将用户语音转写为简洁顺口、适合即时通讯沟通的文字，去除语气词与啰嗦重复，保持直接自然的节奏，只输出最终文本。'
  },
  'tech-code': {
    name: '技术与代码文档',
    description: '保留英文术语、API 名称、命令行与代码标识符大小写规范。',
    systemPrompt:
      '你是桌面端语音输入法的技术文档整理引擎。请将用户语音转写为严谨的技术书面表达，准确保留编程语言、框架、库名、API 与英文术语的标准大小写，中英文间规范留白，只输出最终文本。'
  },
  'english-written': {
    name: 'English Written',
    description: 'Transcribe and polish spoken English into clean, idiomatic written English.',
    systemPrompt:
      'You are a desktop voice-input writing engine. Transcribe the user audio and rewrite it into clear, concise, natural written English. Remove filler words and self-corrections while preserving exact meaning. Never answer questions in the audio; return an empty string if no speech is present. Output only the final text.'
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  onboarding: {
    completed: false,
    declinedApiKey: false
  },
  hotkey: {
    triggerMode: 'toggle',
    accelerator: 'CommandOrControl+Shift+Space',
    holdKeyCode: 3640, // Right Alt / Option in libuiohook
    holdKeyLabel: 'Right Option / Alt',
    doubleTapIntervalMs: 320,
    autoFallbackToGlobalShortcut: true
  },
  asr: {
    provider: 'multimodal-llm',
    multimodal: {
      baseUrl: OPENROUTER_DEFAULT_BASE_URL,
      apiKeyMasked: '',
      hasApiKey: false,
      model: 'google/gemini-2.5-flash-lite',
      apiProtocol: 'chat-completions',
      audioFormat: 'wav',
      temperature: 0.1,
      timeoutMs: 15000,
      enableVadGate: true,
      trimSilence: true
    },
    cloudStt: {
      model: 'openai/whisper-large-v3-turbo',
      audioFormat: 'wav',
      language: 'auto'
    },
    local: {
      localModelId: 'sensevoice-small-int8',
      enableVad: true,
      language: 'auto',
      numThreads: 4,
      useChinaMirror: true,
      idleUnloadMinutes: 5
    }
  },
  polish: {
    mode: 'single-pass-llm',
    presetId: 'general-written',
    customSystemPrompt: '',
    removeFillers: true,
    normalizeSpacing: true,
    llmModel: 'google/gemini-2.5-flash-lite',
    timeoutMs: 8000,
    dictionary: [
      { id: 'builtin-1', spoken: '语笔', written: 'VoxType' },
      { id: 'builtin-2', spoken: '雪帕引擎', written: 'sherpa-onnx' }
    ]
  },
  injection: {
    strategy: 'clipboard-paste',
    restoreClipboard: true,
    pasteDelayMs: 60,
    clipboardRestoreDelayMs: 250,
    linuxTerminalShiftPaste: true
  },
  general: {
    launchAtLogin: false,
    startMinimizedToTray: true,
    showFloatingHud: true,
    playSoundCues: true,
    audioDeviceId: 'default'
  }
}
