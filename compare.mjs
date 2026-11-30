#!/usr/bin/env node
// Mechanical comparison evidence for a design mock (시안) and a real capture.
// Produces side-by-side, overlay and diff images plus a JSON report of difference regions.
// Pixel metrics are supporting evidence only: they are not the fidelity score and never a pass verdict.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
export const NOTE = '픽셀 지표와 차이 영역은 보조 증거다. 일치도 점수나 통과 판정이 아니며, 비교 이미지를 직접 열어 평가해야 한다.';

const sha256 = data => createHash('sha256').update(data).digest('hex');

// ---------- PNG decode ----------

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function unfilter(data, offset, width, height, bitsPerPixel) {
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const bpp = Math.max(1, bitsPerPixel >> 3);
  const out = Buffer.alloc(stride * height);
  let pos = offset;
  for (let y = 0; y < height; y++) {
    const type = data[pos++];
    const row = y * stride, prev = row - stride;
    for (let x = 0; x < stride; x++) {
      const raw = data[pos++];
      const a = x >= bpp ? out[row + x - bpp] : 0;
      const b = y > 0 ? out[prev + x] : 0;
      const c = y > 0 && x >= bpp ? out[prev + x - bpp] : 0;
      let v;
      if (type === 0) v = raw;
      else if (type === 1) v = raw + a;
      else if (type === 2) v = raw + b;
      else if (type === 3) v = raw + ((a + b) >> 1);
      else if (type === 4) v = raw + paeth(a, b, c);
      else throw Error(`PNG 필터 오류: ${type}`);
      out[row + x] = v & 255;
    }
  }
  return { rows: out, stride, next: pos };
}

function sampleReader(rows, stride, bitDepth) {
  return (y, index) => {
    if (bitDepth === 8) return rows[y * stride + index];
    if (bitDepth === 16) return rows[y * stride + index * 2];
    const perByte = 8 / bitDepth;
    const byte = rows[y * stride + Math.floor(index / perByte)];
    const shift = 8 - bitDepth * ((index % perByte) + 1);
    return (byte >> shift) & ((1 << bitDepth) - 1);
  };
}

export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw Error('PNG 파일이 아닙니다.');
  let pos = 8, ihdr, palette, trns;
  const idat = [];
  while (pos < buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const body = buffer.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === 'IHDR') ihdr = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), bitDepth: body[8], colorType: body[9], interlace: body[12] };
    else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') trns = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
  }
  if (!ihdr) throw Error('PNG 헤더가 없습니다.');
  const { width, height, bitDepth, colorType, interlace } = ihdr;
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw Error(`지원하지 않는 PNG 색 형식: ${colorType}`);
  const data = inflateSync(Buffer.concat(idat));
  const pixels = new Uint8Array(width * height * 4);
  const maxValue = (1 << Math.min(bitDepth, 8)) - 1;
  const scale = v => (bitDepth >= 8 ? v : Math.round((v * 255) / maxValue));
  const trnsGray = trns && colorType === 0 ? trns.readUInt16BE(0) : undefined;
  const trnsRgb = trns && colorType === 2 ? [trns.readUInt16BE(0), trns.readUInt16BE(2), trns.readUInt16BE(4)] : undefined;
  const raw16 = (rows, stride, y, index) => rows.readUInt16BE(y * stride + index * 2);

  const passes = interlace
    ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]
    : [[0, 0, 1, 1]];
  let offset = 0;
  for (const [x0, y0, dx, dy] of passes) {
    const pw = Math.ceil((width - x0) / dx), ph = Math.ceil((height - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const { rows, stride, next } = unfilter(data, offset, pw, ph, channels * bitDepth);
    offset = next;
    const read = sampleReader(rows, stride, bitDepth);
    for (let py = 0; py < ph; py++) {
      for (let px = 0; px < pw; px++) {
        const o = ((y0 + py * dy) * width + (x0 + px * dx)) * 4;
        const s = px * channels;
        let r, g, b, a = 255;
        if (colorType === 3) {
          const i = read(py, s);
          r = palette[i * 3]; g = palette[i * 3 + 1]; b = palette[i * 3 + 2];
          if (trns && i < trns.length) a = trns[i];
        } else if (colorType === 0 || colorType === 4) {
          r = g = b = scale(read(py, s));
          if (colorType === 4) a = scale(read(py, s + 1));
          else if (trnsGray !== undefined && (bitDepth === 16 ? raw16(rows, stride, py, s) : read(py, s)) === trnsGray) a = 0;
        } else {
          r = scale(read(py, s)); g = scale(read(py, s + 1)); b = scale(read(py, s + 2));
          if (colorType === 6) a = scale(read(py, s + 3));
          else if (trnsRgb) {
            const v = bitDepth === 16 ? [0, 1, 2].map(k => raw16(rows, stride, py, s + k)) : [read(py, s), read(py, s + 1), read(py, s + 2)];
            if (v.every((c, k) => c === trnsRgb[k])) a = 0;
          }
        }
        pixels[o] = r; pixels[o + 1] = g; pixels[o + 2] = b; pixels[o + 3] = a;
      }
    }
  }
  return { width, height, data: pixels };
}

// ---------- PNG encode ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, crc]);
}

export function encodePng({ width, height, data }) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([PNG_SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- loading other formats ----------

function sniff(buffer) {
  if (buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpeg';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return 'unknown';
}

async function convertToPng(path) {
  const dir = await mkdtemp(join(tmpdir(), 'sian-compare-'));
  const out = join(dir, 'converted.png');
  const attempts = [
    process.platform === 'darwin' && ['sips', ['-s', 'format', 'png', path, '--out', out]],
    ['magick', [path, out]],
    // On Windows `convert` is the system's FAT-to-NTFS disk tool, never ImageMagick: do not run it there.
    process.platform !== 'win32' && ['convert', [path, out]],
    ['ffmpeg', ['-loglevel', 'error', '-y', '-i', path, out]],
  ].filter(Boolean);
  try {
    for (const [cmd, args] of attempts) {
      const result = spawnSync(cmd, args, { encoding: 'utf8' });
      if (result.error || result.status !== 0) continue;
      try {
        return await readFile(out);
      } catch {
        continue;
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  throw Error(`${basename(path)}을(를) PNG로 바꿀 도구가 없습니다. PNG로 저장해 다시 실행하거나 sips·ImageMagick·ffmpeg 중 하나를 설치하세요.`);
}

export async function loadImage(path) {
  const original = await readFile(path);
  const format = sniff(original);
  const png = format === 'png' ? original : await convertToPng(path);
  return { ...decodePng(png), sha256: sha256(original), format, path: resolve(path) };
}

// ---------- pixel helpers ----------

function flatten(image, bg) {
  const out = new Uint8Array(image.width * image.height * 4);
  for (let i = 0; i < out.length; i += 4) {
    const a = image.data[i + 3] / 255;
    for (let k = 0; k < 3; k++) out[i + k] = Math.round(image.data[i + k] * a + bg[k] * (1 - a));
    out[i + 3] = 255;
  }
  return { width: image.width, height: image.height, data: out };
}

// Adds the bilinear sample at (x, y) to acc[0..2].
function addBilinear(img, x, y, acc) {
  const x0 = Math.max(0, Math.min(img.width - 1, Math.floor(x))), y0 = Math.max(0, Math.min(img.height - 1, Math.floor(y)));
  const x1 = Math.min(img.width - 1, x0 + 1), y1 = Math.min(img.height - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
  const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
  const d = img.data, o00 = (y0 * img.width + x0) * 4, o10 = (y0 * img.width + x1) * 4, o01 = (y1 * img.width + x0) * 4, o11 = (y1 * img.width + x1) * 4;
  for (let k = 0; k < 3; k++) acc[k] += d[o00 + k] * w00 + d[o10 + k] * w10 + d[o01 + k] * w01 + d[o11 + k] * w11;
}

// Resample into a (width x height) canvas; the source occupies box {x, y, w, h}; the rest is bg.
function resample(img, width, height, box, bg) {
  const out = new Uint8Array(width * height * 4);
  const sx = img.width / box.w, sy = img.height / box.h;
  const n = Math.max(1, Math.min(4, Math.ceil(Math.max(sx, sy))));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (x < box.x || x >= box.x + box.w || y < box.y || y >= box.y + box.h) {
        out[o] = bg[0]; out[o + 1] = bg[1]; out[o + 2] = bg[2]; out[o + 3] = 255;
        continue;
      }
      const acc = [0, 0, 0];
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) addBilinear(img, (x - box.x + (i + 0.5) / n) * sx - 0.5, (y - box.y + (j + 0.5) / n) * sy - 0.5, acc);
      }
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(acc[k] / (n * n));
      out[o + 3] = 255;
    }
  }
  return { width, height, data: out };
}

function canvas(width, height, color) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = color[0]; data[i + 1] = color[1]; data[i + 2] = color[2]; data[i + 3] = 255; }
  return { width, height, data };
}

function blit(dst, src, dx, dy) {
  for (let y = 0; y < src.height; y++) {
    const s = y * src.width * 4;
    dst.data.set(src.data.subarray(s, s + src.width * 4), ((dy + y) * dst.width + dx) * 4);
  }
}

function fillRect(img, x, y, w, h, color) {
  for (let yy = Math.max(0, y); yy < Math.min(img.height, y + h); yy++) {
    for (let xx = Math.max(0, x); xx < Math.min(img.width, x + w); xx++) {
      const o = (yy * img.width + xx) * 4;
      img.data[o] = color[0]; img.data[o + 1] = color[1]; img.data[o + 2] = color[2]; img.data[o + 3] = 255;
    }
  }
}

function strokeRect(img, x, y, w, h, t, color) {
  fillRect(img, x, y, w, t, color);
  fillRect(img, x, y + h - t, w, t, color);
  fillRect(img, x, y, t, h, color);
  fillRect(img, x + w - t, y, t, h, color);
}

// 3x5 bitmap glyphs for region labels.
const GLYPHS = {
  D: ['110', '101', '101', '101', '110'],
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '001', '001', '001'], 8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
};

function label(img, text, x, y, size, fg, bg) {
  const w = text.length * 4 * size + size, h = 7 * size;
  const lx = Math.max(0, Math.min(img.width - w, x)), ly = Math.max(0, Math.min(img.height - h, y));
  fillRect(img, lx, ly, w, h, bg);
  [...text].forEach((ch, i) => {
    GLYPHS[ch]?.forEach((row, r) => [...row].forEach((bit, c) => {
      if (bit === '1') fillRect(img, lx + size + (i * 4 + c) * size, ly + size + r * size, size, size, fg);
    }));
  });
}

// ---------- comparison ----------

function locationName(cx, cy) {
  const v = cy < 1 / 3 ? '상단' : cy < 2 / 3 ? '중단' : '하단';
  const h = cx < 1 / 3 ? '왼쪽' : cx < 2 / 3 ? '가운데' : '오른쪽';
  return `${v} ${h}`;
}

const luminance = (d, o) => 0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2];
const round = (v, digits = 2) => Number(v.toFixed(digits));

function findRegions(ref, act, diffMask, width, height, opts) {
  const cell = Math.max(4, Math.round(Math.max(width, height) / 160));
  const gw = Math.ceil(width / cell), gh = Math.ceil(height / cell);
  const flagged = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      let count = 0, total = 0;
      for (let y = gy * cell; y < Math.min(height, (gy + 1) * cell); y++) {
        for (let x = gx * cell; x < Math.min(width, (gx + 1) * cell); x++) { total++; count += diffMask[y * width + x]; }
      }
      if (count / total >= opts.cellFraction) flagged[gy * gw + gx] = 1;
    }
  }
  // Group flagged cells that touch after a one-cell dilation, so nearby fragments form one region.
  const seen = new Int32Array(gw * gh).fill(-1);
  const boxes = [];
  for (let start = 0; start < flagged.length; start++) {
    if (!flagged[start] || seen[start] >= 0) continue;
    const id = boxes.length;
    const box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
    const stack = [start];
    seen[start] = id;
    while (stack.length) {
      const c = stack.pop();
      const cx = c % gw, cy = Math.floor(c / gw);
      box.x0 = Math.min(box.x0, cx); box.y0 = Math.min(box.y0, cy); box.x1 = Math.max(box.x1, cx); box.y1 = Math.max(box.y1, cy);
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const n = ny * gw + nx;
          if (flagged[n] && seen[n] < 0) { seen[n] = id; stack.push(n); }
        }
      }
    }
    boxes.push(box);
  }

  const area = width * height;
  const regions = boxes.map(b => {
    const x = b.x0 * cell, y = b.y0 * cell;
    const w = Math.min(width, (b.x1 + 1) * cell) - x, h = Math.min(height, (b.y1 + 1) * cell) - y;
    let diffCount = 0, refLum = 0, actLum = 0;
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        const i = yy * width + xx;
        diffCount += diffMask[i];
        refLum += luminance(ref.data, i * 4);
        actLum += luminance(act.data, i * 4);
      }
    }
    const n = w * h;
    const lumDelta = (actLum - refLum) / n;
    return {
      x, y, width: w, height: h,
      percent: { x: round((x / width) * 100, 1), y: round((y / height) * 100, 1), width: round((w / width) * 100, 1), height: round((h / height) * 100, 1) },
      areaPercent: round((n / area) * 100),
      changedPixelPercent: round((diffCount / n) * 100, 1),
      location: locationName((x + w / 2) / width, (y + h / 2) / height),
      brightness: Math.abs(lumDelta) < 8 ? '비슷함' : lumDelta > 0 ? '실제 화면이 더 밝음' : '실제 화면이 더 어두움',
    };
  }).filter(r => r.areaPercent >= opts.minRegionPercent);
  regions.sort((a, b) => b.areaPercent * b.changedPixelPercent - a.areaPercent * a.changedPixelPercent);
  const kept = regions.slice(0, opts.maxRegions).map((r, i) => ({ id: `D${i + 1}`, ...r }));
  return { regions: kept, omitted: regions.length - kept.length, cell };
}

export const DEFAULTS = {
  threshold: 40, shift: 1, cellFraction: 0.12, minRegionPercent: 0.05, maxRegions: 12,
  maxWidth: 1600, aspectTolerance: 0.01, fit: 'strict', opacity: 0.5, background: [255, 255, 255],
};

export async function compareImages(referencePath, actualPath, outDir, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const [refRaw, actRaw] = await Promise.all([loadImage(referencePath), loadImage(actualPath)]);
  const ref = flatten(refRaw, opts.background), act = flatten(actRaw, opts.background);
  const refAspect = ref.width / ref.height, actAspect = act.width / act.height;
  const aspectDelta = Math.abs(refAspect - actAspect) / actAspect;
  await mkdir(outDir, { recursive: true });

  const describe = img => ({ path: img.path, sha256: img.sha256, format: img.format, width: img.width, height: img.height });
  const outputs = {};
  const save = async (key, file, img) => {
    const png = encodePng(img);
    const path = join(outDir, file);
    await writeFile(path, png);
    outputs[key] = { path, sha256: sha256(png), width: img.width, height: img.height };
  };
  const gap = 16, gapColor = [128, 128, 128];

  const report = {
    version: 1, tool: 'sian-compare', note: NOTE,
    reference: describe(refRaw), actual: describe(actRaw),
    comparison: { aspectDelta: round(aspectDelta * 100, 2), aspectTolerancePercent: round(opts.aspectTolerance * 100, 2), fit: opts.fit, threshold: opts.threshold, shift: opts.shift },
  };

  if (aspectDelta > opts.aspectTolerance && opts.fit !== 'contain') {
    // Show both at the same height without stretching, then stop: the mock must be resolved first.
    const h = Math.min(ref.height, act.height, 900);
    const rw = Math.round(h * refAspect), aw = Math.round(h * actAspect);
    const sheet = canvas(rw + gap + aw, h, gapColor);
    blit(sheet, resample(ref, rw, h, { x: 0, y: 0, w: rw, h }, opts.background), 0, 0);
    blit(sheet, resample(act, aw, h, { x: 0, y: 0, w: aw, h }, opts.background), rw + gap, 0);
    await save('sideBySide', 'side-by-side.png', sheet);
    report.status = 'aspect-mismatch';
    report.message = `시안(${ref.width}x${ref.height})과 실제 화면(${act.width}x${act.height})의 비율이 ${report.comparison.aspectDelta}% 다르다. 늘이거나 자르지 말고 같은 비율의 시안·캡처를 준비하거나, 여백을 인정하고 --fit contain으로 비교한다.`;
    report.outputs = outputs;
    await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    return report;
  }

  const width = Math.min(act.width, ref.width, opts.maxWidth);
  const height = Math.round(width / actAspect);
  let refBox = { x: 0, y: 0, w: width, h: height };
  if (opts.fit === 'contain' && aspectDelta > opts.aspectTolerance) {
    const scale = Math.min(width / ref.width, height / ref.height);
    const w = Math.round(ref.width * scale), h = Math.round(ref.height * scale);
    refBox = { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), w, h };
    report.comparison.letterbox = { ...refBox, note: '시안을 늘이지 않고 여백을 넣어 맞췄다. 여백 영역의 차이는 비율 차이에서 나온다.' };
  }
  const R = resample(ref, width, height, refBox, opts.background);
  const A = resample(act, width, height, { x: 0, y: 0, w: width, h: height }, opts.background);
  report.comparison.width = width;
  report.comparison.height = height;

  // A pixel counts as changed only if no pixel within `shift` px in the other image is close,
  // checked both ways, so anti-aliasing, JPEG noise and sub-pixel rescaling do not light up every edge.
  const px = (a, ao, b, bo) => Math.max(Math.abs(a[ao] - b[bo]), Math.abs(a[ao + 1] - b[bo + 1]), Math.abs(a[ao + 2] - b[bo + 2]));
  const nearest = (a, b, x, y) => {
    let best = 255;
    const ao = (y * width + x) * 4;
    for (let dy = -opts.shift; dy <= opts.shift && best > 0; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= height) continue;
      for (let dx = -opts.shift; dx <= opts.shift; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= width) continue;
        const d = px(a, ao, b, (yy * width + xx) * 4);
        if (d < best) best = d;
      }
    }
    return best;
  };
  const diffMask = new Uint8Array(width * height);
  let changed = 0, sumDiff = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      sumDiff += px(R.data, i * 4, A.data, i * 4);
      if (px(R.data, i * 4, A.data, i * 4) <= opts.threshold) continue;
      if (Math.max(nearest(R.data, A.data, x, y), nearest(A.data, R.data, x, y)) > opts.threshold) { diffMask[i] = 1; changed++; }
    }
  }
  const { regions, omitted, cell } = findRegions(R, A, diffMask, width, height, opts);

  const sheet = canvas(width * 2 + gap, height, gapColor);
  blit(sheet, R, 0, 0);
  blit(sheet, A, width + gap, 0);
  await save('sideBySide', 'side-by-side.png', sheet);

  const overlay = canvas(width, height, [0, 0, 0]);
  for (let i = 0; i < overlay.data.length; i += 4) {
    for (let k = 0; k < 3; k++) overlay.data[i + k] = Math.round(R.data[i + k] * (1 - opts.opacity) + A.data[i + k] * opts.opacity);
  }
  await save('overlay', 'overlay.png', overlay);

  const diff = canvas(width, height, [0, 0, 0]);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const g = Math.round(200 + luminance(A.data, o) * (55 / 255));
    if (diffMask[i]) { diff.data[o] = 230; diff.data[o + 1] = 40; diff.data[o + 2] = 40; }
    else { diff.data[o] = g; diff.data[o + 1] = g; diff.data[o + 2] = g; }
  }
  const t = Math.max(2, Math.round(width / 400)), size = Math.max(2, Math.round(width / 300));
  for (const r of regions) {
    strokeRect(diff, r.x, r.y, r.width, r.height, t, [180, 0, 200]);
    label(diff, r.id, r.x, r.y - 7 * size - 2 < 0 ? r.y + t : r.y - 7 * size - 2, size, [255, 255, 255], [180, 0, 200]);
  }
  await save('diff', 'diff.png', diff);

  Object.assign(report, {
    status: 'compared',
    metrics: {
      changedPixelPercent: round((changed / (width * height)) * 100),
      meanChannelDiff: round(sumDiff / (width * height), 1),
      regionCount: regions.length, omittedRegions: omitted, gridCell: cell,
    },
    regions, outputs,
    // Ready-made difference entries for review.json; status stays open until a fix is re-checked.
    differenceDrafts: regions.map(r => ({
      description: `${r.id} ${r.location} (x ${r.percent.x}%, y ${r.percent.y}%, ${r.percent.width}%×${r.percent.height}%): 시안과 다름. 무엇이 다른지 비교 이미지에서 확인해 적는다.`,
      status: 'open', resolution: '',
    })),
  });
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

// ---------- CLI ----------

const USAGE = `Usage: node compare.mjs REFERENCE ACTUAL [options]

  REFERENCE  기준 시안 이미지 (PNG 권장, JPEG/WebP는 시스템 도구로 변환)
  ACTUAL     같은 장면·상태·크기의 실제 화면 캡처

Options
  --out DIR              결과 폴더 (기본: ACTUAL 옆 compare-<이름>)
  --fit strict|contain   비율이 다를 때 strict는 중단, contain은 시안에 여백을 넣어 비교 (기본 strict)
  --threshold N          픽셀 차이로 볼 채널 차이 0-255 (기본 ${DEFAULTS.threshold})
  --shift N              이 거리(px) 안에서 맞는 픽셀이 있으면 차이로 보지 않음 (기본 ${DEFAULTS.shift}, 0이면 끔)
  --max-width N          비교 해상도 최대 폭 (기본 ${DEFAULTS.maxWidth})
  --max-regions N        보고할 최대 차이 영역 수 (기본 ${DEFAULTS.maxRegions})
  --json                 요약 대신 report.json 내용을 출력

종료 코드: 0 비교 완료, 2 비율 불일치로 중단, 1 오류`;

function parseArgs(argv) {
  const positional = [], opts = {};
  let out, json = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const [flag, inline] = arg.startsWith('--') && arg.includes('=') ? arg.split(/=(.*)/s) : [arg, undefined];
    const value = () => inline ?? argv[++i];
    const number = name => {
      const v = Number(value());
      if (!Number.isFinite(v) || v < 0) throw Error(`${name}에는 0 이상의 숫자가 필요합니다.`);
      return v;
    };
    if (flag === '-h' || flag === '--help') return { help: true };
    else if (flag === '--out') out = value();
    else if (flag === '--fit') {
      opts.fit = value();
      if (!['strict', 'contain'].includes(opts.fit)) throw Error('--fit은 strict 또는 contain입니다.');
    } else if (flag === '--threshold') opts.threshold = number('--threshold');
    else if (flag === '--shift') opts.shift = Math.min(4, Math.round(number('--shift')));
    else if (flag === '--max-width') opts.maxWidth = Math.max(16, Math.round(number('--max-width')));
    else if (flag === '--max-regions') opts.maxRegions = Math.round(number('--max-regions'));
    else if (flag === '--json') json = true;
    else if (flag.startsWith('--')) throw Error(`알 수 없는 옵션: ${flag}`);
    else positional.push(arg);
  }
  if (positional.length !== 2) throw Error('REFERENCE와 ACTUAL 이미지 두 개가 필요합니다.');
  return { reference: positional[0], actual: positional[1], out, json, opts };
}

export function summarize(report) {
  const lines = [];
  if (report.status === 'aspect-mismatch') {
    lines.push(`비율 불일치: ${report.message}`);
  } else {
    const m = report.metrics;
    lines.push(`비교 크기 ${report.comparison.width}x${report.comparison.height}, 바뀐 픽셀 ${m.changedPixelPercent}%, 차이 영역 ${m.regionCount}개${m.omittedRegions ? ` (+${m.omittedRegions}개 생략)` : ''}`);
    for (const r of report.regions) {
      lines.push(`  ${r.id} ${r.location}  x ${r.percent.x}% y ${r.percent.y}%  ${r.percent.width}%×${r.percent.height}%  (${r.x},${r.y} ${r.width}x${r.height}px)  ${r.brightness}`);
    }
  }
  for (const [key, o] of Object.entries(report.outputs)) lines.push(`${key}: ${o.path}`);
  lines.push(NOTE);
  return lines.join('\n');
}

export async function main(argv = process.argv.slice(2)) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    return 1;
  }
  if (parsed.help) {
    console.log(USAGE);
    return 0;
  }
  const actual = resolve(parsed.actual);
  const out = resolve(parsed.out ?? join(dirname(actual), `compare-${basename(actual, extname(actual))}`));
  try {
    const report = await compareImages(resolve(parsed.reference), actual, out, parsed.opts);
    console.log(parsed.json ? JSON.stringify(report, null, 2) : `${summarize(report)}\nreport: ${join(out, 'report.json')}`);
    return report.status === 'aspect-mismatch' ? 2 : 0;
  } catch (error) {
    console.error(`비교 실패: ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
