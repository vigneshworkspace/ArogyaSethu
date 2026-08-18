// X-ray image preprocessing (job-5 Task 7): resize + normalize to a CHW-ordered
// Float32 tensor for the Swin adapter.
//
// D5 — ON-DEVICE ONLY: the image URI/bytes never leave this function; nothing
// network-related is imported here. This code is complete but only invoked when a
// real `xray-swin` artifact is loaded — the demo path uses the stub adapter, so no
// image is ever decoded without a real model present.

import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decode as decodeJpeg } from 'jpeg-js';
import { toByteArray } from 'base64-js';

/** Thrown when an image can't be read/decoded, so the screen shows a retry hint. */
export class PreprocessError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = 'PreprocessError';
    if (options?.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

/**
 * Resize `uri` to `size`×`size`, decode to RGBA, and return a CHW-ordered
 * Float32Array of length `3 * size * size`, normalized per channel with
 * `(pixel/255 - mean[c]) / std[c]`.
 */
export async function preprocessImage(
  uri: string,
  size: number,
  mean: readonly number[],
  std: readonly number[],
): Promise<Float32Array> {
  let base64: string | undefined;
  try {
    const result = await manipulateAsync(uri, [{ resize: { width: size, height: size } }], {
      compress: 1,
      format: SaveFormat.JPEG,
      base64: true,
    });
    base64 = result.base64 ?? undefined;
  } catch (err) {
    throw new PreprocessError('Could not read image', { cause: err });
  }
  if (!base64) throw new PreprocessError('Image manipulator returned no data');

  let rgba: Uint8Array;
  let width: number;
  let height: number;
  try {
    const decoded = decodeJpeg(toByteArray(base64), { useTArray: true, formatAsRGBA: true });
    rgba = decoded.data;
    width = decoded.width;
    height = decoded.height;
  } catch (err) {
    throw new PreprocessError('Could not decode image', { cause: err });
  }

  const out = new Float32Array(3 * size * size);
  const plane = size * size;
  // CHW (channel-major) layout. Nearest-neighbour guard in case the decoder
  // returns a slightly different resolution than requested.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sx = width === size ? x : Math.min(width - 1, Math.floor((x * width) / size));
      const sy = height === size ? y : Math.min(height - 1, Math.floor((y * height) / size));
      const src = (sy * width + sx) * 4;
      const dst = y * size + x;
      for (let c = 0; c < 3; c++) {
        const v = rgba[src + c] / 255;
        out[c * plane + dst] = (v - (mean[c] ?? 0)) / (std[c] ?? 1);
      }
    }
  }
  return out;
}
