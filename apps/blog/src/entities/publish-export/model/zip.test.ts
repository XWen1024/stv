import { describe, expect, it } from 'vitest';
import { createZipArchive, crc32 } from './zip';

describe('zip archive writer', () => {
  it('computes standard IEEE CRC32', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('produces a valid ZIP archive with local headers, central directory, and EOCD', () => {
    const zip = createZipArchive([
      { name: 'hello.txt', data: '你好，世界' },
      { name: 'images/01.bin', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) },
    ]);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // Local file header signature PK\x03\x04
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // EOCD signature PK\x05\x06 at end - 22
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    // Total entries = 2
    expect(view.getUint16(zip.length - 12, true)).toBe(2);
  });
});
