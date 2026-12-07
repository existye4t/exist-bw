// Animated GIF: decode every frame (gifuct-js), composite them the way a viewer
// would, convert each to grayscale, and re-encode (gifenc) keeping timing and loop.

import type { Adjustments } from '../types';
import type { ParsedGif } from 'gifuct-js';
import { toGrayscale } from './grayscale';

export async function analyzeGif(buffer: ArrayBuffer): Promise<{ frameCount: number; isAnimated: boolean }> {
  try {
    const gifuct = await import('gifuct-js');
    const gif = gifuct.parseGIF(buffer);
    const frameCount = gif.frames.filter((frame) => 'image' in frame).length;
    return { frameCount, isAnimated: frameCount > 1 };
  } catch {
    return { frameCount: 0, isAnimated: false };
  }
}

function readLoopCount(gif: ParsedGif): number {
  for (const frame of gif.frames) {
    if (!('application' in frame)) continue;
    const { id, blocks } = frame.application;
    if ((id === 'NETSCAPE2.0' || id === 'ANIMEXTS1.0') && blocks.length >= 3 && blocks[0] === 1) {
      return blocks[1] | (blocks[2] << 8);
    }
  }
  return -1;
}

export async function convertAnimatedGif(
  buffer: ArrayBuffer,
  adjustments: Adjustments,
  onProgress?: (done: number, total: number) => void
): Promise<Blob> {
  const gifuct = await import('gifuct-js');
  const { GIFEncoder } = await import('gifenc');

  const gif = gifuct.parseGIF(buffer);
  const frames = gifuct.decompressFrames(gif, true);
  if (!frames.length) throw new Error('No frames could be decoded from this GIF.');
  const sourceFrames = gif.frames.filter((frame) => 'image' in frame);

  const width = gif.lsd.width;
  const height = gif.lsd.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const patchCanvas = document.createElement('canvas');
  const patchCtx = patchCanvas.getContext('2d');
  if (!ctx || !patchCtx) throw new Error('Could not get a canvas context.');

  // Reserve index zero for transparency and share one gray palette across frames.
  const grayRamp: [number, number, number][] = [[0, 0, 0]];
  for (let i = 0; i < 255; i++) {
    const gray = Math.round((i * 255) / 254);
    grayRamp.push([gray, gray, gray]);
  }

  const encode = GIFEncoder();
  const index = new Uint8Array(width * height);

  for (let f = 0; f < frames.length; f++) {
    const frame = frames[f];
    const { width: fw, height: fh, left, top } = frame.dims;

    const previous = frame.disposalType === 3 ? ctx.getImageData(0, 0, width, height) : null;
    if (patchCanvas.width !== fw) patchCanvas.width = fw;
    if (patchCanvas.height !== fh) patchCanvas.height = fh;
    patchCtx.putImageData(new ImageData(new Uint8ClampedArray(frame.patch), fw, fh), 0, 0);
    // Draw over the previous frame so transparent patch pixels leave it visible.
    ctx.drawImage(patchCanvas, left, top);

    const composed = ctx.getImageData(0, 0, width, height);
    toGrayscale(composed, adjustments);
    for (let pixel = 0; pixel < index.length; pixel++) {
      const offset = pixel * 4;
      index[pixel] = composed.data[offset + 3] === 0
        ? 0
        : 1 + Math.round((composed.data[offset] * 254) / 255);
    }

    encode.writeFrame(index, width, height, {
      palette: f === 0 ? grayRamp : undefined,
      delay: (sourceFrames[f].gce?.delay ?? 0) * 10,
      // Each output frame is already composed at full size.
      dispose: 2,
      transparent: true,
      repeat: f === 0 ? readLoopCount(gif) : undefined,
    });

    if (frame.disposalType === 2) ctx.clearRect(left, top, fw, fh);
    else if (previous) ctx.putImageData(previous, 0, 0);

    onProgress?.(f + 1, frames.length);
  }

  encode.finish();
  return new Blob([encode.bytes().buffer as ArrayBuffer], { type: 'image/gif' });
}
