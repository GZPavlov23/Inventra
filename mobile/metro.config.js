const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
const mobileSrc = path.resolve(__dirname, 'src')
const webSrc = path.resolve(__dirname, '../apps/web/src')

// The app shares the website's texts, API calls and formatting instead of copying them.
// "@/lib/format" means src/lib/format here if it exists, and otherwise the website's file. So a
// file that can't work on a phone (it needs a browser) is replaced by adding one with its name.
config.watchFolders = [...config.watchFolders, webSrc]

config.resolver.resolveRequest = (context, name, platform) => {
  if (name.startsWith('@/')) {
    const file = name.slice(2)
    try {
      return context.resolveRequest(context, path.join(mobileSrc, file), platform)
    } catch {
      return context.resolveRequest(context, path.join(webSrc, file), platform)
    }
  }
  // Packages are always this app's own, or a shared file would bring the website's second React.
  const fromWeb = context.originModulePath.startsWith(webSrc + path.sep)
  const isPackage = !name.startsWith('.') && !path.isAbsolute(name)
  if (fromWeb && isPackage) {
    return context.resolveRequest({ ...context, originModulePath: path.join(__dirname, 'package.json') }, name, platform)
  }
  return context.resolveRequest(context, name, platform)
}

module.exports = config
