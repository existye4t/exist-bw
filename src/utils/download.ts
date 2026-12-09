import JSZip from 'jszip';
import type { ImageFileItem } from '../types';
import { extensionFor, resolveOutputFormat } from './grayscale.ts';

const filenameEncoder = new TextEncoder();

function outputName(sourceName: string, blob: Blob, sequence = 1): string {
  const format = resolveOutputFormat('original', blob.type);
  const base = sourceName.replace(/\.[^./\\]+$/, '')
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, '_')
    .replace(/[. ]+$/, '') || 'image';
  const firstPart = base.split('.', 1)[0].trimEnd();
  // Windows reserves device names even when followed by an extension.
  const devicePrefix = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])$/i.test(firstPart) ? '_' : '';
  const suffix = sequence === 1 ? '' : `-${sequence}`;
  const ending = `.bw${suffix}.${extensionFor(format)}`;
  // Keep room for the format and sequence suffix within common filesystem limits.
  const buffer = new Uint8Array(255 - ending.length - devicePrefix.length);
  const { read } = filenameEncoder.encodeInto(base, buffer);
  const stem = base.slice(0, read).replace(/[. ]+$/, '') || 'image';
  return `${devicePrefix}${stem}${ending}`;
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadItem(item: ImageFileItem): void {
  if (!item.processedBlob) return;
  saveBlob(item.processedBlob, outputName(item.name, item.processedBlob));
}

// One file when there is a single result, one zip when there are several, so a
// batch never triggers a stack of browser download prompts.
export async function downloadAll(items: ImageFileItem[], signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  const ready = items.filter((item) => item.status === 'converted' && item.processedBlob);
  if (ready.length === 0) return;
  if (ready.length === 1) {
    downloadItem(ready[0]);
    return;
  }

  const zip = new JSZip();
  const used = new Set<string>();
  const nextSequence = new Map<string, number>();
  for (const item of ready) {
    const blob = item.processedBlob;
    if (!blob) continue;
    let name = outputName(item.name, blob);
    // These names must still be distinct after extraction onto other filesystems.
    const baseKey = name.normalize('NFC').toLowerCase();
    let key = baseKey;
    let sequence = nextSequence.get(baseKey) ?? 2;
    while (used.has(key)) {
      name = outputName(item.name, blob, sequence++);
      key = name.normalize('NFC').toLowerCase();
    }
    nextSequence.set(baseKey, sequence);
    used.add(key);
    zip.file(name, blob);
  }

  const zipped = await zip.generateAsync({ type: 'blob' });
  if (!signal.aborted) saveBlob(zipped, 'exist-bw.zip');
}
