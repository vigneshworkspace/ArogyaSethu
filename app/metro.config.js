// Metro config: extends Expo's defaults so the WEB bundle can resolve a handful
// of native-only modules to a no-op stub. These packages ship no web build and
// are imported at module top-level by a few screens/services, which would
// otherwise break `expo export --platform web` / `expo start --web`.
// Native (ios/android) builds are unaffected — they still get the real modules.
const { getDefaultConfig } = require('@expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

const NATIVE_ONLY = [
  'react-native-agora',
  'react-native-webrtc',
  'react-native-audio-api',
  'react-native-incall-manager',
  'llama.rn',
  'onnxruntime-react-native',
  // No web build — the Explore map uses Leaflet on web (map.web.tsx) instead.
  'react-native-maps',
];

const WEB_STUB = path.resolve(__dirname, 'src/web-stubs/native-noop.js');

// expo-sqlite's web backend imports a `.wasm` asset (wa-sqlite). Register the
// extension so Metro can resolve/bundle it on web.
if (!config.resolver.assetExts.includes('wasm')) {
  config.resolver.assetExts.push('wasm');
}

// 3D model binaries for the Pain Area screen (three.js / react-three-fiber).
// Register glTF binary/text extensions so `require('.../human-body.glb')`
// resolves to a bundled asset URI (expo-asset) on web and native alike.
for (const ext of ['glb', 'gltf']) {
  if (!config.resolver.assetExts.includes(ext)) {
    config.resolver.assetExts.push(ext);
  }
}

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    platform === 'web' &&
    NATIVE_ONLY.some((m) => moduleName === m || moduleName.startsWith(`${m}/`))
  ) {
    return { type: 'sourceFile', filePath: WEB_STUB };
  }
  // Fall back to Metro's default resolver for everything else.
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
