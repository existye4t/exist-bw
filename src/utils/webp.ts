import type { Adjustments } from '../types';
import { createAnimationEncoder } from './gif';

interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
  delay: number;
  replace: boolean;
  dispose: boolean;
  start: number;
  end: number;
}

function uint24(view: DataView, offset: number): number {
  return view.getUint16(offset, true) | view.getUint8(offset + 2) << 16;
}

// RIFF four-character codes are read in text order; their lengths are little-endian.
function readAnimation(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const frames: Frame[] = [];
  if (view.byteLength < 12) return { frames, width: 0, height: 0, loop: 0, background: 0 };
  const end = Math.min(view.byteLength, 8 + view.getUint32(4, true));
  let width = 0;
  let height = 0;
  let loop = 0;
  let background = 0;

  for (let offset = 12; offset + 8 <= end;) {
    const tag = view.getUint32(offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const next = start + size;
    if (next > end) throw new Error('The WebP image data is incomplete.');
    if (tag === 0x56503858 && size >= 10) { // VP8X
      if (!(view.getUint8(start) & 0x02)) break; // No animation flag.
      width = uint24(view, start + 4) + 1;
      height = uint24(view, start + 7) + 1;
    } else if (tag === 0x414e494d && size >= 6) { // ANIM
      background = view.getUint32(start, true);
      loop = view.getUint16(start + 4, true);
    } else if (tag === 0x414e4d46 && size >= 16) { // ANMF
      const flags = view.getUint8(start + 15);
      frames.push({
        x: uint24(view, start) * 2,
        y: uint24(view, start + 3) * 2,
        width: uint24(view, start + 6) + 1,
        height: uint24(view, start + 9) + 1,
        delay: uint24(view, start + 12),
        replace: Boolean(flags & 2),
        dispose: Boolean(flags & 1),
        start: start + 16,
        end: next,
      });
    }
    offset = next + (size & 1);
  }
  return { width, height, loop, background, frames };
}

export async function analyzeWebp(file: File) {
  const header = new DataView(await file.slice(0, 21).arrayBuffer());
  // A still WebP needs no full-file read. Only extended WebP can animate.
  if (header.byteLength < 21 || header.getUint32(12) !== 0x56503858 || !(header.getUint8(20) & 0x02)) {
    return { frameCount: 0, isAnimated: false };
  }
  const frameCount = readAnimation(await file.arrayBuffer()).frames.length;
  return { frameCount, isAnimated: frameCount > 1 };
}

// Wrap an ANMF payload as a still WebP so the browser can decode its pixels.
function frameBlob(bytes: Uint8Array<ArrayBuffer>, frame: Frame): Blob {
  const chunks = bytes.subarray(frame.start, frame.end);
  const hasAlphaChunk = chunks.length >= 4 && new DataView(chunks.buffer, chunks.byteOffset).getUint32(0) === 0x414c5048;
  const header = new Uint8Array(hasAlphaChunk ? 30 : 12);
  const view = new DataView(header.buffer);
  header.set([82, 73, 70, 70], 0); // RIFF
  view.setUint32(4, header.length + chunks.length - 8, true);
  header.set([87, 69, 66, 80], 8); // WEBP
  if (hasAlphaChunk) {
    header.set([86, 80, 56, 88], 12); // VP8X
    view.setUint32(16, 10, true);
    header[20] = 0x10; // Alpha flag for lossy frames with a separate ALPH chunk.
    // Width starts at byte 24, immediately after the three reserved bytes.
    view.setUint16(24, (frame.width - 1) & 0xffff, true);
    header[26] = (frame.width - 1) >>> 16;
    view.setUint16(27, (frame.height - 1) & 0xffff, true);
    header[29] = (frame.height - 1) >>> 16;
  }
  return new Blob([header, chunks], { type: 'image/webp' });
}

export async function convertAnimatedWebp(buffer: ArrayBuffer, adjustments: Adjustments) {
  const { width, height, loop, background, frames } = readAnimation(buffer);
  if (!width || !height || width > 65535 || height > 65535 || !frames.length) {
    throw new Error('Could not read the WebP animation.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not get a canvas context.');
  const alpha = (background >>> 24) / 255;
  ctx.fillStyle = `rgba(${background >>> 16 & 255}, ${background >>> 8 & 255}, ${background & 255}, ${alpha})`;
  if (alpha > 0) ctx.fillRect(0, 0, width, height);

  const encoder = await createAnimationEncoder(width, height, loop === 0 ? 0 : loop === 1 ? -1 : loop - 1);
  const bytes = new Uint8Array(buffer);
  for (const frame of frames) {
    const { x, y, width: frameWidth, height: frameHeight } = frame;
    if (x + frameWidth > width || y + frameHeight > height) throw new Error('A WebP frame does not fit the canvas.');
    const bitmap = await createImageBitmap(frameBlob(bytes, frame));
    try {
      if (frame.replace) ctx.clearRect(x, y, frameWidth, frameHeight);
      ctx.drawImage(bitmap, x, y);
    } finally {
      bitmap.close();
    }
    encoder.addFrame(ctx.getImageData(0, 0, width, height), adjustments, Math.min(frame.delay, 655350));
    if (frame.dispose) {
      ctx.clearRect(x, y, frameWidth, frameHeight);
      if (alpha > 0) ctx.fillRect(x, y, frameWidth, frameHeight);
    }
  }
  return { blob: encoder.finish(), width, height };
}
