import JSZip from 'jszip';
import type { ImageFileItem } from '../types';
import { extensionFor, resolveOutputFormat } from './grayscale';

function outputName(sourceName: string, blob: Blob, sequence = 1): string {
  const format = resolveOutputFormat('original', blob.type);
  const base = sourceName.replace(/\.[^./\\]+$/, '');
  const suffix = sequence === 1 ? '' : `-${sequence}`;
  return `${base}.bw${suffix}.${extensionFor(format)}`;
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
export async function downloadAll(items: ImageFileItem[]): Promise<void> {
  const ready = items.filter((item) => item.status === 'converted' && item.processedBlob);
  if (ready.length === 0) return;
  if (ready.length === 1) {
    downloadItem(ready[0]);
    return;
  }

  const zip = new JSZip();
  const used = new Set<string>();
  for (const item of ready) {
    const blob = item.processedBlob;
    if (!blob) continue;
    let name = outputName(item.name, blob);
    let n = 2;
    while (used.has(name)) {
      name = outputName(item.name, blob, n);
      n += 1;
    }
    used.add(name);
    zip.file(name, blob);
  }

  const zipped = await zip.generateAsync({ type: 'blob' });
  saveBlob(zipped, 'exist-bw.zip');
}
