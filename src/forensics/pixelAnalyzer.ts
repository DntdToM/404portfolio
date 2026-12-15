export const LSB_MAGIC = 'OV1\0';
const MAGIC_BYTES = [0x4f, 0x56, 0x31, 0x00] as const;

export interface RgbHistogram {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
  maxCount: number;
  pixelCount: number;
}

export interface LsbDecodeResult {
  ok: boolean;
  magic: string;
  byteLength: number;
  rawJson: string;
  parsed: Record<string, unknown> | null;
  error?: string;
}

export interface Sha256VerificationResult {
  verified: boolean;
  actualHex: string;
  expectedHex: string;
}

export function computeRgbHistogram(rgbaData: Uint8ClampedArray | Uint8Array): RgbHistogram {
  const r = new Array<number>(256).fill(0);
  const g = new Array<number>(256).fill(0);
  const b = new Array<number>(256).fill(0);
  const luma = new Array<number>(256).fill(0);

  let maxCount = 0;
  let pixelCount = 0;

  for (let i = 0; i + 3 < rgbaData.length; i += 4) {
    const rv = rgbaData[i] ?? 0;
    const gv = rgbaData[i + 1] ?? 0;
    const bv = rgbaData[i + 2] ?? 0;
    const lv = Math.min(255, Math.max(0, Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv)));

    r[rv] += 1;
    g[gv] += 1;
    b[bv] += 1;
    luma[lv] += 1;

    if (r[rv] > maxCount) maxCount = r[rv];
    if (g[gv] > maxCount) maxCount = g[gv];
    if (b[bv] > maxCount) maxCount = b[bv];
    if (luma[lv] > maxCount) maxCount = luma[lv];
    pixelCount += 1;
  }

  return { r, g, b, luma, maxCount, pixelCount };
}

export function encodeLsbPayload(
  rgbaData: Uint8ClampedArray | Uint8Array,
  jsonString: string
): Uint8ClampedArray {
  const encoder = new TextEncoder();
  const payloadBytes = encoder.encode(jsonString);
  const totalBytes = 8 + payloadBytes.length;
  const requiredBits = totalBytes * 8;
  const availableChannels = Math.floor(rgbaData.length / 4) * 3;

  if (requiredBits > availableChannels) {
    throw new Error(
      `LSB capacity exceeded: need ${requiredBits} bits, have ${availableChannels} RGB channel bits.`
    );
  }

  const out = new Uint8ClampedArray(rgbaData);
  const packet = new Uint8Array(totalBytes);

  packet[0] = MAGIC_BYTES[0];
  packet[1] = MAGIC_BYTES[1];
  packet[2] = MAGIC_BYTES[2];
  packet[3] = MAGIC_BYTES[3];

  const len = payloadBytes.length;
  packet[4] = (len >>> 24) & 0xff;
  packet[5] = (len >>> 16) & 0xff;
  packet[6] = (len >>> 8) & 0xff;
  packet[7] = len & 0xff;
  packet.set(payloadBytes, 8);

  let channelIdx = 0;
  for (let byteIdx = 0; byteIdx < packet.length; byteIdx += 1) {
    const byte = packet[byteIdx] ?? 0;
    for (let bit = 7; bit >= 0; bit -= 1) {
      const bitVal = (byte >>> bit) & 1;
      const pixelIdx = Math.floor(channelIdx / 3);
      const rgbOffset = channelIdx % 3;
      const rgbaIdx = pixelIdx * 4 + rgbOffset;
      out[rgbaIdx] = ((out[rgbaIdx] ?? 0) & 0xfe) | bitVal;
      channelIdx += 1;
    }
  }

  return out;
}

function readLsbBytes(
  rgbaData: Uint8ClampedArray | Uint8Array,
  startByte: number,
  byteCount: number
): Uint8Array {
  const bytes = new Uint8Array(byteCount);
  let channelIdx = startByte * 8;

  for (let i = 0; i < byteCount; i += 1) {
    let val = 0;
    for (let bit = 7; bit >= 0; bit -= 1) {
      const pixelIdx = Math.floor(channelIdx / 3);
      const rgbOffset = channelIdx % 3;
      const rgbaIdx = pixelIdx * 4 + rgbOffset;
      const lsb = (rgbaData[rgbaIdx] ?? 0) & 1;
      val = (val << 1) | lsb;
      channelIdx += 1;
    }
    bytes[i] = val;
  }
  return bytes;
}

export function decodeLsbPayload(rgbaData: Uint8ClampedArray | Uint8Array): LsbDecodeResult {
  const availableBits = Math.floor(rgbaData.length / 4) * 3;
  if (availableBits < 64) {
    return {
      ok: false,
      magic: '',
      byteLength: 0,
      rawJson: '',
      parsed: null,
      error: 'Buffer too small for OV1 header',
    };
  }

  const header = readLsbBytes(rgbaData, 0, 8);
  const magic = String.fromCharCode(header[0] ?? 0, header[1] ?? 0, header[2] ?? 0, header[3] ?? 0);

  if (
    header[0] !== MAGIC_BYTES[0] ||
    header[1] !== MAGIC_BYTES[1] ||
    header[2] !== MAGIC_BYTES[2] ||
    header[3] !== MAGIC_BYTES[3]
  ) {
    return {
      ok: false,
      magic,
      byteLength: 0,
      rawJson: '',
      parsed: null,
      error: 'Missing OV1\\0 magic signature',
    };
  }

  const byteLength =
    (((header[4] ?? 0) << 24) >>> 0) +
    ((header[5] ?? 0) << 16) +
    ((header[6] ?? 0) << 8) +
    (header[7] ?? 0);

  if (byteLength === 0 || (8 + byteLength) * 8 > availableBits) {
    return {
      ok: false,
      magic,
      byteLength,
      rawJson: '',
      parsed: null,
      error: `Invalid payload length: ${byteLength}`,
    };
  }

  const payloadBytes = readLsbBytes(rgbaData, 8, byteLength);
  const rawJson = new TextDecoder().decode(payloadBytes);

  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    return {
      ok: true,
      magic,
      byteLength,
      rawJson,
      parsed,
    };
  } catch {
    return {
      ok: false,
      magic,
      byteLength,
      rawJson,
      parsed: null,
      error: 'Corrupted JSON payload in LSB stream',
    };
  }
}

export function extractLsbBitPlane(
  rgbaData: Uint8ClampedArray | Uint8Array,
  outRgba?: Uint8ClampedArray
): Uint8ClampedArray {
  const out = outRgba && outRgba.length === rgbaData.length ? outRgba : new Uint8ClampedArray(rgbaData.length);
  for (let i = 0; i + 3 < rgbaData.length; i += 4) {
    out[i] = ((rgbaData[i] ?? 0) & 1) * 255;
    out[i + 1] = ((rgbaData[i + 1] ?? 0) & 1) * 255;
    out[i + 2] = ((rgbaData[i + 2] ?? 0) & 1) * 255;
    out[i + 3] = 255;
  }
  return out;
}

export async function verifyBufferSha256(
  buffer: ArrayBuffer | Uint8Array,
  expectedHex: string
): Promise<Sha256VerificationResult> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto API is unavailable in this environment.');
  }

  const input = buffer instanceof Uint8Array ? new Uint8Array(buffer) : new Uint8Array(buffer);
  const digestBuffer = await subtle.digest('SHA-256', input);
  const digestBytes = new Uint8Array(digestBuffer);
  const actualHex = Array.from(digestBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const normalizedExpected = expectedHex.trim().toLowerCase();
  return {
    verified: actualHex === normalizedExpected,
    actualHex,
    expectedHex: normalizedExpected,
  };
}
