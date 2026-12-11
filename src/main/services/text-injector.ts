import { execFile } from 'child_process'
import { promisify } from 'util'
import { clipboard } from 'electron'
import type { InjectionConfig } from '@shared/types'

const execFileAsync = promisify(execFile)

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const TERMINAL_WINDOW_REGEX =
  /terminal|konsole|alacritty|kitty|wezterm|warp|foot|tilix|xterm|urxvt|gnome-terminal/i

export class TextInjectorService {
  private async captureSnapshot(): Promise<Electron.ClipboardItem[] | null> {
    try {
      const items = await clipboard.read()
      return items.length > 0 ? items : null
    } catch {
      return null
    }
  }

  private async restoreSnapshot(snapshot: Electron.ClipboardItem[] | null): Promise<void> {
    try {
      if (snapshot && snapshot.length > 0) {
        await clipboard.write(snapshot)
      } else {
        clipboard.clear()
      }
    } catch {
      // Best-effort clipboard restoration
    }
  }

  async injectText(
    text: string,
    config: InjectionConfig
  ): Promise<{ inserted: boolean; fallbackCopied: boolean; error?: string }> {
    const content = text.trim()
    if (!content) {
      return { inserted: false, fallbackCopied: false }
    }

    if (config.strategy === 'copy-only') {
      await clipboard.writeText(content)
      return { inserted: false, fallbackCopied: true }
    }

    const snapshot = config.restoreClipboard ? await this.captureSnapshot() : null
    await clipboard.writeText(content)

    try {
      if (config.pasteDelayMs > 0) {
        await sleep(config.pasteDelayMs)
      }
      await this.triggerNativePaste(config)

      if (config.restoreClipboard) {
        await sleep(Math.max(120, config.clipboardRestoreDelayMs))
        await this.restoreSnapshot(snapshot)
      }
      return { inserted: true, fallbackCopied: false }
    } catch (err) {
      // Keep the transcribed text in clipboard so the user can manually Cmd/Ctrl+V
      return {
        inserted: false,
        fallbackCopied: true,
        error: err instanceof Error ? err.message : '自动粘贴失败，文本已保留在剪贴板'
      }
    }
  }

  private async triggerNativePaste(config: InjectionConfig): Promise<void> {
    if (process.platform === 'darwin') {
      await execFileAsync('osascript', [
        '-e',
        'tell application "System Events" to keystroke "v" using command down'
      ])
      return
    }

    if (process.platform === 'win32') {
      await execFileAsync('powershell', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^v')"
      ])
      return
    }

    // Linux: Wayland (wtype) or X11 (xdotool)
    if (process.env.WAYLAND_DISPLAY) {
      await execFileAsync('wtype', ['-M', 'ctrl', '-k', 'v', '-m', 'ctrl'])
      return
    }

    let keyCombo = 'ctrl+v'
    if (config.linuxTerminalShiftPaste) {
      try {
        const { stdout } = await execFileAsync('xdotool', ['getactivewindow', 'getwindowclassname'])
        if (TERMINAL_WINDOW_REGEX.test(stdout.trim())) {
          keyCombo = 'ctrl+shift+v'
        }
      } catch {
        // Default to ctrl+v if window class cannot be queried
      }
    }

    await execFileAsync('xdotool', ['key', '--clearmodifiers', keyCombo])
  }
}
