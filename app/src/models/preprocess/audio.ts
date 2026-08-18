// Cough audio preprocessing (job-5 Task 8): decode to 16 kHz mono Float32 PCM and
// split into fixed-length windows for the HeAR encoder.
//
// D5 — ON-DEVICE ONLY: audio never leaves this function. `react-native-audio-api`
// is a native module that is web-stubbed / not installed in this environment, so it
// is loaded DEFENSIVELY via require (no static module dependency): if it is absent,
// decode throws AudioDecodeError and the cough adapter stays on its stub — the demo
// remains fully renderable without any real model.

/** Thrown when a recording can't be decoded, so the screen shows a retry hint. */
export class AudioDecodeError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = 'AudioDecodeError';
    if (options?.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

const SAMPLE_RATE = 16000;

interface DecodedAudioBuffer {
  numberOfChannels: number;
  length: number;
  getChannelData(channel: number): Float32Array;
}

interface AudioApiModule {
  AudioContext: new (options: { sampleRate: number }) => {
    decodeAudioDataSource(uri: string): Promise<DecodedAudioBuffer>;
  };
}

/** Load the native audio decoder if present; null when web-stubbed/removed. */
function loadAudioApi(): AudioApiModule | null {
  try {
    // require (not import) so a missing module is a runtime null, not a build error.
    return require('react-native-audio-api') as AudioApiModule;
  } catch {
    return null;
  }
}

/** Decode any supported source at `uri` to mono 16 kHz Float32 PCM in [-1, 1]. */
export async function decodeTo16kMonoPcm(
  uri: string,
  sampleRate: number = SAMPLE_RATE,
): Promise<Float32Array> {
  const api = loadAudioApi();
  if (!api || typeof api.AudioContext !== 'function') {
    throw new AudioDecodeError('Audio decoding is unavailable on this platform');
  }
  try {
    const ctx = new api.AudioContext({ sampleRate });
    const buffer = await ctx.decodeAudioDataSource(uri);
    const channels = buffer.numberOfChannels ?? 1;
    if (channels <= 1) return buffer.getChannelData(0);
    // Average all channels into mono.
    const length = buffer.length;
    const mono = new Float32Array(length);
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) mono[i] += data[i] / channels;
    }
    return mono;
  } catch (err) {
    if (err instanceof AudioDecodeError) throw err;
    throw new AudioDecodeError('Could not decode recording', { cause: err });
  }
}

/**
 * Split PCM into non-overlapping windows of `windowSeconds` (job-5 Task 8 step 2):
 * a trailing partial window is zero-padded when ≥50% full, else dropped; input
 * shorter than one window yields a single zero-padded window.
 */
export function windowize(
  pcm: Float32Array,
  windowSeconds = 2,
  sampleRate: number = SAMPLE_RATE,
): Float32Array[] {
  const win = Math.max(1, Math.round(windowSeconds * sampleRate));
  if (pcm.length <= win) {
    const only = new Float32Array(win);
    only.set(pcm.subarray(0, Math.min(pcm.length, win)));
    return [only];
  }
  const windows: Float32Array[] = [];
  let offset = 0;
  while (offset < pcm.length) {
    const remaining = pcm.length - offset;
    if (remaining >= win) {
      windows.push(pcm.slice(offset, offset + win));
      offset += win;
    } else {
      // Partial tail: pad if at least half a window remains, else drop it.
      if (remaining * 2 >= win) {
        const padded = new Float32Array(win);
        padded.set(pcm.subarray(offset));
        windows.push(padded);
      }
      break;
    }
  }
  return windows;
}
