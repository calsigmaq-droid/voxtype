import { execFile } from 'child_process'
import { promisify } from 'util'
import { shell, systemPreferences } from 'electron'
import type { LocalModelId, PermissionDiagnostics } from '@shared/types'

const execFileAsync = promisify(execFile)

async function commandExists(bin: string): Promise<boolean> {
  try {
    await execFileAsync(process.platform === 'win32' ? 'where' : 'which', [bin])
    return true
  } catch {
    return false
  }
}

export class PermissionService {
  async checkAll(opts: {
    apiKeyConfigured: boolean
    safeStorageAvailable: boolean
    localModelReady: boolean
    activeLocalModelId: LocalModelId
  }): Promise<PermissionDiagnostics> {
    let accessibilityGranted: boolean | 'unknown' = 'unknown'
    let microphoneStatus: PermissionDiagnostics['microphoneStatus'] = 'unknown'
    let pasteToolAvailable = true
    let pasteToolName = 'Native OS'

    if (process.platform === 'darwin') {
      accessibilityGranted = systemPreferences.isTrustedAccessibilityClient(false)
      const mic = systemPreferences.getMediaAccessStatus('microphone')
      if (mic === 'granted' || mic === 'denied' || mic === 'not-determined') {
        microphoneStatus = mic
      }
      pasteToolName = 'macOS System Events (osascript)'
      pasteToolAvailable = accessibilityGranted
    } else if (process.platform === 'win32') {
      accessibilityGranted = true
      microphoneStatus = 'granted'
      pasteToolName = 'Windows SendKeys (PowerShell)'
      pasteToolAvailable = await commandExists('powershell')
    } else {
      accessibilityGranted = true
      microphoneStatus = 'granted'
      if (process.env.WAYLAND_DISPLAY) {
        pasteToolName = 'wtype (Wayland)'
        pasteToolAvailable = await commandExists('wtype')
      } else {
        pasteToolName = 'xdotool (X11)'
        pasteToolAvailable = await commandExists('xdotool')
      }
    }

    return {
      platform: process.platform,
      apiKeyConfigured: opts.apiKeyConfigured,
      safeStorageAvailable: opts.safeStorageAvailable,
      accessibilityGranted,
      microphoneStatus,
      pasteToolAvailable,
      pasteToolName,
      localModelReady: opts.localModelReady,
      activeLocalModelId: opts.activeLocalModelId
    }
  }

  async openSettings(target: 'accessibility' | 'microphone'): Promise<void> {
    if (process.platform === 'darwin') {
      const url =
        target === 'accessibility'
          ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility'
          : 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'
      await shell.openExternal(url)
      return
    }
    if (process.platform === 'win32') {
      const url = target === 'microphone' ? 'ms-settings:privacy-microphone' : 'ms-settings:easeofaccess'
      await shell.openExternal(url)
    }
  }
}
