// Web-only no-op stub for native modules that have no web build
// (react-native-agora, react-native-webrtc, react-native-audio-api,
// react-native-incall-manager, llama.rn, onnxruntime-react-native).
//
// metro.config.js resolves those modules here when platform === 'web', so the
// web bundle builds even though the packages are native-only. Every property
// access, call, and `new` returns the same callable/indexable Proxy, so any
// named or default import (createAgoraRtcEngine, RtcSurfaceView, mediaDevices,
// RTCView, InferenceSession, initLlama, AudioContext, ...) reads as a harmless
// no-op instead of crashing at import time. Native builds get the real modules.
const noop = function () {};

let proxy;
const handler = {
  get(_target, prop) {
    if (prop === '__esModule') return true; // play nice with Babel/Metro interop
    if (prop === 'then') return undefined; // not a thenable -> `await` won't hang
    if (prop === Symbol.toPrimitive) return () => '';
    if (prop === Symbol.toStringTag) return 'Module';
    return proxy; // default export, any named export, any nested access
  },
  apply() {
    return proxy;
  },
  construct() {
    return proxy;
  },
};

proxy = new Proxy(noop, handler);

module.exports = proxy;
