// Animated GIF: decode every frame (gifuct-js), composite them the way a viewer
// would, convert each to grayscale, and re-encode (gifenc) keeping timing and loop.

import type { Adjustments } from '../types';
import type { ParsedGif } from 'gifuct-js';
import { toGrayscale } from './grayscale';

// GIF has binary transparency. Reserve index zero and use the other 255 for gray.
const grayRamp = [[0, 0, 0], ...Array.from({ length: 255 }, (_, i) => {
  const gray = Math.round((i * 255) / 254);
  return [gray, gray, gray];
})];

function indexGrayscale(data: Uint8ClampedArray, index: Uint8Array): void {
  for (let pixel = 0; pixel < index.length; pixel++) {
    const offset = pixel * 4;
    index[pixel] = data[offset + 3] < 128
      ? 0
      : 1 + Math.round((data[offset] * 254) / 255);
  }
}

export async function encodeStillGif(image: ImageData): Promise<Blob> {
  const { GIFEncoder } = await import('gifenc');
  const index = new Uint8Array(image.width * image.height);
  indexGrayscale(image.data, index);
  const encode = GIFEncoder();
  encode.writeFrame(index, image.width, image.height, {
    palette: grayRamp,
    transparent: true,
    repeat: -1,
  });
  encode.finish();
  return new Blob([encode.bytes().buffer as ArrayBuffer], { type: 'image/gif' });
}

export async function createAnimationEncoder(width: number, height: number, repeat: number) {
  const { GIFEncoder } = await import('gifenc');
  const encoder = GIFEncoder();
  let indices: Uint8Array | undefined;
  let first = true;
  return {
    addFrame(image: ImageData, adjustments: Adjustments, delay: number) {
      indices ??= new Uint8Array(image.data.length / 4);
      toGrayscale(image, adjustments);
      indexGrayscale(image.data, indices);
      encoder.writeFrame(indices, width, height, {
        palette: first ? grayRamp : undefined,
        delay,
        // Each frame is already composed at full size.
        dispose: 2,
        transparent: true,
        repeat: first ? repeat : undefined,
      });
      first = false;
    },
    finish() {
      encoder.finish();
      return new Blob([encoder.bytes().buffer as ArrayBuffer], { type: 'image/gif' });
    },
  };
}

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

  const gif = gifuct.parseGIF(buffer);
  const sourceFrames = gif.frames.filter((frame) => 'image' in frame);
  if (!sourceFrames.length) throw new Error('No frames could be decoded from this GIF.');

  const width = gif.lsd.width;
  const height = gif.lsd.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const patchCanvas = document.createElement('canvas');
  const patchCtx = patchCanvas.getContext('2d');
  if (!ctx || !patchCtx) throw new Error('Could not get a canvas context.');

  const encode = await createAnimationEncoder(width, height, readLoopCount(gif));

  for (let f = 0; f < sourceFrames.length; f++) {
    const sourceFrame = sourceFrames[f];
    const frame = gifuct.decompressFrame(sourceFrame, gif.gct, true);
    const { width: fw, height: fh, left, top } = frame.dims;

    const restoreWidth = Math.min(fw, width - left);
    const restoreHeight = Math.min(fh, height - top);
    const previous = frame.disposalType === 3 && restoreWidth > 0 && restoreHeight > 0
      ? ctx.getImageData(left, top, restoreWidth, restoreHeight)
      : null;
    if (patchCanvas.width !== fw) patchCanvas.width = fw;
    if (patchCanvas.height !== fh) patchCanvas.height = fh;
    patchCtx.putImageData(new ImageData(new Uint8ClampedArray(frame.patch), fw, fh), 0, 0);
    // Draw over the previous frame so transparent patch pixels leave it visible.
    ctx.drawImage(patchCanvas, left, top);

    encode.addFrame(ctx.getImageData(0, 0, width, height), adjustments, (sourceFrame.gce?.delay ?? 0) * 10);

    if (frame.disposalType === 2) ctx.clearRect(left, top, fw, fh);
    else if (previous) ctx.putImageData(previous, left, top);

    onProgress?.(f + 1, sourceFrames.length);
  }

  return encode.finish();
}
