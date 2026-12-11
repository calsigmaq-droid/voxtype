const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const os = require('os')

const SHERPA_VERSION = '2.0.4'

const ARCH_MAP = {
  0: 'ia32',
  1: 'x64',
  2: 'armv7l',
  3: 'arm64',
  4: 'universal'
}

const PLATFORM_MAP = {
  mac: 'darwin',
  darwin: 'darwin',
  windows: 'win',
  win32: 'win',
  linux: 'linux'
}

function adHocSignMacApp(appPath, projectDir) {
  if (process.platform !== 'darwin') {
    return
  }

  // If an official Apple Developer signing identity is configured, let electron-builder sign it.
  if (process.env.CSC_LINK || process.env.CSC_NAME) {
    console.log('[afterPack] Official Apple signing identity detected; deferring to electron-builder.')
    return
  }

  const entitlementsPath = path.join(projectDir, 'resources', 'entitlements.mac.plist')
  const args = ['--force', '--deep', '--sign', '-']
  if (fs.existsSync(entitlementsPath)) {
    args.push('--entitlements', entitlementsPath)
  }
  args.push(appPath)

  console.log(`[afterPack] Running native macOS ad-hoc code signing on ${appPath} ...`)
  execFileSync('codesign', args, { stdio: 'inherit' })
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath], {
    stdio: 'inherit'
  })
  console.log('[afterPack] macOS ad-hoc code signature verified successfully.')
}

module.exports = async function afterPack(context) {
  const platformKey = PLATFORM_MAP[context.electronPlatformName] || context.electronPlatformName
  const archKey = typeof context.arch === 'number' ? ARCH_MAP[context.arch] : String(context.arch)

  if (!platformKey || !archKey || archKey === 'universal') {
    return
  }

  const targetPkg = `sherpa-onnx-${platformKey}-${archKey}`
  let resourcesDir = path.join(context.appOutDir, 'resources')
  let macAppPath = null

  if (platformKey === 'darwin') {
    const appName = `${context.packager.appInfo.productFilename}.app`
    macAppPath = path.join(context.appOutDir, appName)
    resourcesDir = path.join(macAppPath, 'Contents', 'Resources')
  }

  const unpackedNodeModules = path.join(resourcesDir, 'app.asar.unpacked', 'node_modules')
  if (fs.existsSync(unpackedNodeModules)) {
    // Remove mismatched sherpa-onnx platform binaries from host machine
    for (const entry of fs.readdirSync(unpackedNodeModules)) {
      if (entry.startsWith('sherpa-onnx-') && entry !== 'sherpa-onnx-node' && entry !== targetPkg) {
        fs.rmSync(path.join(unpackedNodeModules, entry), { recursive: true, force: true })
      }
    }

    const targetDir = path.join(unpackedNodeModules, targetPkg)
    if (fs.existsSync(targetDir)) {
      console.log(`[afterPack] ${targetPkg} already bundled`)
    } else {
      const cacheDir = path.join(os.tmpdir(), 'voxtype-sherpa-cache')
      fs.mkdirSync(cacheDir, { recursive: true })
      const tgzPath = path.join(cacheDir, `${targetPkg}-${SHERPA_VERSION}.tgz`)
      const url = `https://registry.npmjs.org/${targetPkg}/-/${targetPkg}-${SHERPA_VERSION}.tgz`

      if (!fs.existsSync(tgzPath)) {
        console.log(`[afterPack] Downloading ${url} ...`)
        execFileSync('curl', ['-fsSL', '-o', tgzPath, url], { stdio: 'inherit' })
      }

      fs.mkdirSync(targetDir, { recursive: true })
      execFileSync('tar', ['-xzf', tgzPath, '--strip-components=1', '-C', targetDir], {
        stdio: 'inherit'
      })
      console.log(`[afterPack] Bundled native offline ASR runtime: ${targetPkg}@${SHERPA_VERSION}`)
    }
  }

  // Always sign macOS bundle AFTER native addons/libraries are in place, right before DMG creation
  if (macAppPath && fs.existsSync(macAppPath)) {
    adHocSignMacApp(macAppPath, context.packager.projectDir)
  }
}
