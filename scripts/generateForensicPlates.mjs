import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const IMG_SRC_DIR = path.join(ROOT, '.img');
const OUT_DIR = path.join(ROOT, 'src', 'assets', 'photos');
const CHECKSUM_FILE = path.join(ROOT, 'src', 'data', 'generatedChecksums.ts');

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBytes = Buffer.alloc(4);
  lenBytes.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBytes = Buffer.alloc(4);
  crcBytes.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBytes, typeBytes, data, crcBytes]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None so RGB pixels deflate fast & cleanly
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeLsbPayload(rgba, jsonString) {
  const payloadBytes = Buffer.from(jsonString, 'utf8');
  const totalBytes = 8 + payloadBytes.length;
  const packet = Buffer.alloc(totalBytes);
  packet.write('OV1\0', 0, 'ascii');
  packet.writeUInt32BE(payloadBytes.length, 4);
  payloadBytes.copy(packet, 8);

  const availableBits = Math.floor(rgba.length / 4) * 3;
  if (totalBytes * 8 > availableBits) {
    throw new Error('Image too small for LSB payload');
  }

  let channelIdx = 0;
  for (let b = 0; b < packet.length; b += 1) {
    const byte = packet[b];
    for (let bit = 7; bit >= 0; bit -= 1) {
      const bitVal = (byte >>> bit) & 1;
      const pixelIdx = Math.floor(channelIdx / 3);
      const rgbOffset = channelIdx % 3;
      const idx = pixelIdx * 4 + rgbOffset;
      rgba[idx] = (rgba[idx] & 0xfe) | bitVal;
      channelIdx += 1;
    }
  }
}

const SOURCE_SPECS = [
  {
    id: 'plate-01',
    code: 'PL.01 // VOID-PRISM',
    sourceFile: '1796918808446_556250360830859936_4893423581193211632_564cc10729d827feeae2995719b9bcc7.jpg',
    stego: {
      plate: 'PLATE_01',
      lens: 'OPTICAL PRISM STUDY',
      captureMode: 'OPTIC_DISPERSION',
      author: '404C0d3',
      integrity: 'LSB_SIGNED',
    },
  },
  {
    id: 'plate-02',
    code: 'PL.02 // VIADUCT',
    sourceFile: '1796918849571_556250360830859936_4893423581193211632_42b19c635c5b5f373a6fe246eaa5b649.jpg',
    stego: {
      plate: 'PLATE_02',
      lens: '50MM PRIME // OVERPASS TRANSIT',
      captureMode: 'OPTIC_DAYLIGHT',
      author: '404C0d3',
      integrity: 'LSB_SIGNED',
    },
  },
  {
    id: 'plate-03',
    code: 'PL.03 // CONCRETE',
    sourceFile: '1796918930778_556250360830859936_4893423581193211632_db23e885ea4c50e08a8e642f6dfd0f5f.jpg',
    stego: {
      plate: 'PLATE_03',
      lens: '35MM // MODERNIST GEOMETRY',
      captureMode: 'OPTIC_HIGH_KEY',
      author: '404C0d3',
      integrity: 'LSB_SIGNED',
    },
  },
  {
    id: 'plate-04',
    code: 'PL.04 // HALATION',
    sourceFile: '1796919047444_556250360830859936_4893423581193211632_735120291c2a3d8e5fdc07e3eb485c7d.jpg',
    stego: {
      plate: 'PLATE_04',
      lens: 'ANALOG SILVER HALIDE REBATE',
      captureMode: 'DARKROOM_CONTACT',
      author: '404C0d3',
      integrity: 'LSB_SIGNED',
    },
  },
  {
    id: 'plate-05',
    code: 'PL.05 // HORIZON',
    sourceFile: '1796919047481_556250360830859936_4893423581193211632_1dd670237c50e57e64b4aa4880149a6b.jpg',
    stego: {
      plate: 'PLATE_05',
      lens: 'CANOPY SILHOUETTE // SEA',
      captureMode: 'OPTIC_CONTRAST',
      author: '404C0d3',
      integrity: 'LSB_SIGNED',
    },
  },
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const checksums = {};

  for (const spec of SOURCE_SPECS) {
    const srcPath = path.join(IMG_SRC_DIR, spec.sourceFile);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing source photo: ${srcPath}`);
    }

    const { data, info } = await sharp(srcPath)
      .rotate()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
    const payload = JSON.stringify({
      ...spec.stego,
      code: spec.code,
      dimensions: `${info.width}x${info.height}`,
      protocol: 'OV1',
    });
    encodeLsbPayload(rgba, payload);

    const pngBuffer = encodePngRgba(info.width, info.height, rgba);
    const outPath = path.join(OUT_DIR, `${spec.id}.png`);
    fs.writeFileSync(outPath, pngBuffer);

    const sha256 = crypto.createHash('sha256').update(pngBuffer).digest('hex');
    checksums[spec.id] = {
      filename: `${spec.id}.png`,
      sha256,
      width: info.width,
      height: info.height,
      payloadBytes: Buffer.byteLength(payload, 'utf8'),
    };
    const sizeMb = (pngBuffer.length / (1024 * 1024)).toFixed(2);
    console.log(`Generated ${spec.id}.png (${info.width}x${info.height}, ${sizeMb} MB) sha256=${sha256}`);
  }

  const tsContent = `// Auto-generated by scripts/generateForensicPlates.mjs — do not hand-edit.
export interface PlateChecksumEntry {
  filename: string;
  sha256: string;
  width: number;
  height: number;
  payloadBytes: number;
}

export const GENERATED_PLATE_CHECKSUMS: Record<string, PlateChecksumEntry> = ${JSON.stringify(
    checksums,
    null,
    2
  )};
`;
  fs.writeFileSync(CHECKSUM_FILE, tsContent, 'utf8');
  console.log(`Wrote checksums to ${CHECKSUM_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
