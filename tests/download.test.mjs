import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { downloadAll } from '../src/utils/download.ts';

function makeConvertedItem(id, name) {
  const blob = new Blob([`image-${id}`], { type: 'image/png' });
  return {
    id,
    file: new File([blob], name, { type: 'image/png' }),
    name,
    size: blob.size,
    type: 'image/png',
    originalWidth: 10,
    originalHeight: 10,
    originalUrl: '',
    previewUrl: '',
    processedBlob: blob,
    status: 'converted',
    isAnimated: false,
    settings: {
      mode: 'standard',
      brightness: 0,
      contrast: 0,
      exposure: 0,
      quality: 0.92,
      outputFormat: 'original',
    },
  };
}

function spyDownloads() {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalDocument = globalThis.document;
  let calls = 0;

  URL.createObjectURL = () => {
    calls += 1;
    return `blob:mock-${calls}`;
  };
  URL.revokeObjectURL = () => {};
  globalThis.document = {
    createElement() {
      return {
        href: '',
        download: '',
        click() {},
        remove() {},
      };
    },
    body: {
      appendChild() {},
    },
  };

  return {
    get calls() {
      return calls;
    },
    restore() {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      globalThis.document = originalDocument;
    },
  };
}

describe('downloadAll abort handling', () => {
  it('skips download immediately when the signal is already aborted', async () => {
    const spy = spyDownloads();
    try {
      const controller = new AbortController();
      controller.abort();
      await downloadAll([makeConvertedItem('1', 'photo.png')], controller.signal);
      assert.equal(spy.calls, 0);
    } finally {
      spy.restore();
    }
  });

  it('does not trigger a download if aborted while generating a ZIP', async () => {
    const spy = spyDownloads();
    try {
      const controller = new AbortController();
      const pending = downloadAll(
        [makeConvertedItem('1', 'a.png'), makeConvertedItem('2', 'b.png')],
        controller.signal
      );
      controller.abort();
      await pending;
      assert.equal(spy.calls, 0);
    } finally {
      spy.restore();
    }
  });
});
