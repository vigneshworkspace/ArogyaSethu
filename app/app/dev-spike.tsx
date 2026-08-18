// Stage-1 native-module spike / permanent canary (Task 12, §19).
//
// Confirms llama.rn + onnxruntime-react-native + react-native-webrtc +
// react-native-agora all load in ONE dev-client build. Each row runs a cheap
// construct-only check (no permissions requested) so it passes on a bare
// emulator. Requires a dev-client build — under Expo Go the native modules are
// absent and every row FAILs; a banner calls that out.
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';

import { initLlama } from 'llama.rn';
import { InferenceSession } from 'onnxruntime-react-native';
import { RTCPeerConnection } from 'react-native-webrtc';
import { createAgoraRtcEngine } from 'react-native-agora';

interface Row {
  name: string;
  version: string;
  pass: boolean;
  detail: string;
}

// Best-effort version lookup for the native-dev-client diagnostic. Aliasing
// `require` to a local binding keeps Metro's static analyzer from rejecting the
// dynamic path at web-bundle time (a bare `require(<template>)` is an "invalid
// require call"); returns 'unknown' if the package.json cannot be read.
function pkgVersion(name: string): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const dynRequire = require as (id: string) => { version?: string };
    return dynRequire(`${name}/package.json`).version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function check(name: string, fn: () => void): Row {
  try {
    fn();
    return { name, version: pkgVersion(name), pass: true, detail: 'loaded' };
  } catch (e) {
    return { name, version: pkgVersion(name), pass: false, detail: String(e) };
  }
}

export default function DevSpike() {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[]>([]);
  const isExpoGo = Constants.appOwnership === 'expo';

  useEffect(() => {
    const results: Row[] = [
      check('llama.rn', () => {
        if (typeof initLlama !== 'function') throw new Error('initLlama missing');
      }),
      check('onnxruntime-react-native', () => {
        if (typeof InferenceSession?.create !== 'function') {
          throw new Error('InferenceSession.create missing');
        }
      }),
      check('react-native-webrtc', () => {
        const pc = new RTCPeerConnection({});
        pc.close();
      }),
      check('react-native-agora', () => {
        const engine = createAgoraRtcEngine();
        try {
          if (!engine) throw new Error('createAgoraRtcEngine returned falsy');
        } finally {
          // The engine holds native resources for the life of the process
          // otherwise. Swallow separately: a failing cleanup must not flip this
          // row to "module did not load", which is what `check` would report.
          try {
            engine?.release();
          } catch {
            /* nothing to release if creation already failed */
          }
        }
      }),
    ];
    setRows(results);
  }, []);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.inner, { paddingTop: insets.top + 20 }]}
    >
      <Text style={styles.title}>Native module spike</Text>
      {isExpoGo && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            Dev-client build required — native modules are absent under Expo Go.
          </Text>
        </View>
      )}
      {rows.map((r) => (
        <View key={r.name} style={styles.row}>
          <View style={styles.rowMain}>
            <Text style={styles.rowName}>{r.name}</Text>
            <Text style={styles.rowVersion}>v{r.version}</Text>
          </View>
          <Text style={[styles.badge, r.pass ? styles.pass : styles.fail]}>
            {r.pass ? `PASS v${r.version}` : `FAIL: ${r.detail}`}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F3FC' },
  inner: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  title: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 24, color: '#051B54', marginBottom: 8 },
  banner: { backgroundColor: '#FDECEC', borderRadius: 12, padding: 12 },
  bannerText: { color: '#B4232A', fontSize: 13, fontWeight: '600' },
  row: { backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 8 },
  rowMain: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowName: { fontSize: 15, fontWeight: '700', color: '#051B54' },
  rowVersion: { fontSize: 12, color: '#9AA0B4' },
  badge: { fontSize: 12, fontWeight: '700' },
  pass: { color: '#1E7B3C' },
  fail: { color: '#B4232A' },
});
