import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeRgbHistogram,
  decodeLsbPayload,
  encodeLsbPayload,
  extractLsbBitPlane,
  verifyBufferSha256,
} from '@/forensics/pixelAnalyzer';
import { GENERATED_PLATE_CHECKSUMS } from '@/data/generatedChecksums';
import { scrambleText } from '@/motion/hexScramble';

describe('forensic pixelAnalyzer & hexScramble', () => {
  it('computes deterministic RGB and luminance histogram bins', () => {
    // 2 pixels: pure red (255,0,0,255) and pure green (0,255,0,255)
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]);
    const hist = computeRgbHistogram(rgba);

    expect(hist.pixelCount).toBe(2);
    expect(hist.r[255]).toBe(1);
    expect(hist.r[0]).toBe(1);
    expect(hist.g[255]).toBe(1);
    expect(hist.b[0]).toBe(2);
    expect(hist.luma[Math.round(0.2126 * 255)]).toBe(1);
    expect(hist.luma[Math.round(0.7152 * 255)]).toBe(1);
    expect(hist.maxCount).toBe(2);
  });

  it('encodes and decodes OV1\\0 LSB steganography payload including UTF-8 Vietnamese characters', () => {
    const rgba = new Uint8ClampedArray(600 * 4).fill(128);
    const payload = JSON.stringify({
      plate: 'PLATE_TEST',
      note: 'Quang phổ phòng tối Sài Gòn',
      hash: '0xDEADBEEF',
    });

    const stegoRgba = encodeLsbPayload(rgba, payload);
    const decoded = decodeLsbPayload(stegoRgba);

    expect(decoded.ok).toBe(true);
    expect(decoded.magic).toBe('OV1\0');
    expect(decoded.parsed).toEqual({
      plate: 'PLATE_TEST',
      note: 'Quang phổ phòng tối Sài Gòn',
      hash: '0xDEADBEEF',
    });
  });

  it('fails cleanly when buffer lacks OV1\\0 signature or is too small', () => {
    const tiny = new Uint8ClampedArray(16);
    expect(decodeLsbPayload(tiny).ok).toBe(false);

    const zeroPixels = new Uint8ClampedArray(128 * 4);
    expect(decodeLsbPayload(zeroPixels).ok).toBe(false);
    expect(decodeLsbPayload(zeroPixels).error).toContain('OV1');
  });

  it('amplifies LSB bit-plane channels to 0 or 255', () => {
    const rgba = new Uint8ClampedArray([10, 11, 12, 255, 13, 14, 15, 255]);
    const plane = extractLsbBitPlane(rgba);
    expect(Array.from(plane)).toEqual([0, 255, 0, 255, 255, 0, 255, 255]);
  });

  it('verifies real generated plate PNG SHA-256 against manifest using Web Crypto', async () => {
    const meta = GENERATED_PLATE_CHECKSUMS['plate-01'];
    expect(meta).toBeDefined();
    const pngPath = path.resolve(process.cwd(), 'src', 'assets', 'photos', meta.filename);
    const fileBuf = fs.readFileSync(pngPath);
    const result = await verifyBufferSha256(fileBuf, meta.sha256);

    expect(result.verified).toBe(true);
    expect(result.actualHex).toBe(meta.sha256);
  });

  it('completes hexScramble immediately when reducedMotion is true', () => {
    const el = document.createElement('h3');
    el.textContent = 'INITIAL';
    const cancel = scrambleText(el, 'FINAL TITLE', { reducedMotion: true });
    expect(el.textContent).toBe('FINAL TITLE');
    cancel();
  });
});
