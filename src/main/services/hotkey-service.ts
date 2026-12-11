import { globalShortcut } from 'electron'
import type { HotkeyConfig } from '@shared/types'

export type HotkeyBackend = 'uiohook' | 'globalShortcut' | 'disabled'

export interface HotkeyCallbacks {
  onStart: () => void
  onStop: () => void
  onToggle: () => void
  onCancel?: () => void
}

interface UiohookKeyEvent {
  keycode: number
}

interface UiohookLike {
  uIOhook: {
    on: (event: 'keydown' | 'keyup', listener: (e: UiohookKeyEvent) => void) => void
    removeAllListeners: (event?: string) => void
    start: () => void
    stop: () => void
  }
}

const ESCAPE_KEYCODE = 1

export class HotkeyService {
  private backend: HotkeyBackend = 'disabled'
  private uiohook: UiohookLike | null = null
  private currentAccelerator: string | null = null
  private isHolding = false
  private lastTapAt = 0

  getBackend(): HotkeyBackend {
    return this.backend
  }

  start(config: HotkeyConfig, callbacks: HotkeyCallbacks): HotkeyBackend {
    this.stop()

    if (config.triggerMode !== 'toggle') {
      const loaded = this.tryStartUiohook(config, callbacks)
      if (loaded) {
        this.backend = 'uiohook'
        return this.backend
      }
      if (!config.autoFallbackToGlobalShortcut) {
        this.backend = 'disabled'
        return this.backend
      }
    }

    const ok = this.registerGlobalShortcut(config.accelerator, callbacks.onToggle)
    this.backend = ok ? 'globalShortcut' : 'disabled'
    return this.backend
  }

  stop(): void {
    if (this.currentAccelerator) {
      try {
        globalShortcut.unregister(this.currentAccelerator)
      } catch {
        // Ignore if app is shutting down
      }
      this.currentAccelerator = null
    }

    if (this.uiohook) {
      try {
        this.uiohook.uIOhook.removeAllListeners('keydown')
        this.uiohook.uIOhook.removeAllListeners('keyup')
        this.uiohook.uIOhook.stop()
      } catch {
        // Ignore cleanup errors
      }
      this.uiohook = null
    }

    this.isHolding = false
    this.backend = 'disabled'
  }

  private tryStartUiohook(config: HotkeyConfig, callbacks: HotkeyCallbacks): boolean {
    try {
      // Dynamic require keeps startup resilient when native prebuild is unavailable on an arch
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('uiohook-napi') as UiohookLike
      const { uIOhook } = mod

      uIOhook.on('keydown', (event: UiohookKeyEvent) => {
        if (event.keycode === ESCAPE_KEYCODE) {
          this.isHolding = false
          callbacks.onCancel?.()
          return
        }

        if (event.keycode !== config.holdKeyCode) return

        if (config.triggerMode === 'push-to-talk') {
          if (!this.isHolding) {
            this.isHolding = true
            callbacks.onStart()
          }
          return
        }

        if (config.triggerMode === 'double-tap') {
          const now = Date.now()
          if (now - this.lastTapAt <= config.doubleTapIntervalMs) {
            this.lastTapAt = 0
            callbacks.onToggle()
          } else {
            this.lastTapAt = now
          }
        }
      })

      uIOhook.on('keyup', (event: UiohookKeyEvent) => {
        if (config.triggerMode === 'push-to-talk' && event.keycode === config.holdKeyCode) {
          if (this.isHolding) {
            this.isHolding = false
            callbacks.onStop()
          }
        }
      })

      uIOhook.start()
      this.uiohook = mod
      return true
    } catch {
      return false
    }
  }

  private registerGlobalShortcut(accelerator: string, onToggle: () => void): boolean {
    if (!accelerator) return false
    try {
      const registered = globalShortcut.register(accelerator, () => {
        onToggle()
      })
      if (registered) {
        this.currentAccelerator = accelerator
      }
      return registered
    } catch {
      return false
    }
  }
}
