import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { compareImages, decodePng, encodePng } from '../compare.mjs';
import { Store } from '../store.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const compareCli = join(root, 'compare.mjs');

function image(width, height, rects = [], bg = [255, 255, 255, 255]) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(bg, i);
  for (const [x, y, w, h, color] of rects) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([...color, 255].slice(0, 4), (j * width + i) * 4);
  }
  return { width, height, data };
}

// Minimal PNG writer for test-only colour types, bit depths and filters.
function rawPng({ width, height, colorType, bitDepth, rows, filters, plte, trns }) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
    const typed = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(typed));
    return Buffer.concat([len, typed, sum]);
  };
  const bpp = Math.max(1, ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType] * bitDepth) >> 3);
  const filtered = rows.map((row, y) => {
    const prev = rows[y - 1];
    const type = filters?.[y] ?? 0;
    const out = row.map((v, x) => {
      const a = x >= bpp ? row[x - bpp] : 0, b = prev ? prev[x] : 0, c = prev && x >= bpp ? prev[x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][type];
      return (v - pred) & 255;
    });
    return Buffer.from([type, ...out]);
  });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = bitDepth; ihdr[9] = colorType;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    ...(plte ? [chunk('PLTE', Buffer.from(plte))] : []), ...(trns ? [chunk('tRNS', Buffer.from(trns))] : []),
    chunk('IDAT', deflateSync(Buffer.concat(filtered))), chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sian-compare-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const put = async (name, img) => { const path = join(dir, name); await writeFile(path, encodePng(img)); return path; };
  return { dir, put };
}

test('PNG encode/decode round-trips RGBA pixels', () => {
  const img = image(5, 3, [[1, 1, 2, 1, [10, 200, 30]]], [0, 0, 255, 128]);
  const back = decodePng(encodePng(img));
  assert.equal(back.width, 5);
  assert.equal(back.height, 3);
  assert.deepEqual([...back.data], [...img.data]);
});

test('decodes every row filter, palette+tRNS, low bit depth and 16-bit gray', () => {
  const rgbRows = [[10, 20, 30, 40, 50, 60], [70, 80, 90, 100, 110, 120], [5, 250, 5, 250, 5, 250], [1, 2, 3, 4, 5, 6], [200, 100, 50, 25, 12, 6]];
  const rgb = decodePng(rawPng({ width: 2, height: 5, colorType: 2, bitDepth: 8, rows: rgbRows, filters: [0, 1, 2, 3, 4] }));
  assert.deepEqual([...rgb.data.subarray(0, 8)], [10, 20, 30, 255, 40, 50, 60, 255]);
  assert.deepEqual([...rgb.data.subarray(32, 40)], [200, 100, 50, 255, 25, 12, 6, 255]);

  // 2-bit palette, 4 pixels in one byte: indices 0,1,2,3 -> 0b00011011; index 1 is transparent.
  const pal = decodePng(rawPng({ width: 4, height: 1, colorType: 3, bitDepth: 2, rows: [[0b00011011]], plte: [255, 0, 0, 0, 255, 0, 0, 0, 255, 9, 9, 9], trns: [255, 0] }));
  assert.deepEqual([...pal.data], [255, 0, 0, 255, 0, 255, 0, 0, 0, 0, 255, 255, 9, 9, 9, 255]);

  const gray = decodePng(rawPng({ width: 2, height: 1, colorType: 0, bitDepth: 16, rows: [[0xff, 0x00, 0x80, 0x00]] }));
  assert.deepEqual([...gray.data], [255, 255, 255, 255, 128, 128, 128, 255]);
});

test('identical content at a different resolution has no difference regions', async (t) => {
  const { dir, put } = await workspace(t);
  const ref = await put('ref.png', image(320, 200, [[20, 20, 100, 60, [30, 90, 200]]]));
  const act = await put('act.png', image(640, 400, [[40, 40, 200, 120, [30, 90, 200]]]));
  const report = await compareImages(ref, act, join(dir, 'out'));
  assert.equal(report.status, 'compared');
  assert.equal(report.comparison.width, 320);
  assert.equal(report.metrics.regionCount, 0);
  assert.ok(report.metrics.changedPixelPercent < 0.5, String(report.metrics.changedPixelPercent));
});

test('finds a moved block, reports its place and writes hashed evidence', async (t) => {
  const { dir, put } = await workspace(t);
  const ref = await put('ref.png', image(400, 300, [[40, 40, 80, 80, [200, 40, 40]]]));
  const act = await put('act.png', image(400, 300, [[280, 180, 80, 80, [200, 40, 40]]]));
  const out = join(dir, 'out');
  const report = await compareImages(ref, act, out);
  assert.equal(report.regions.length, 2);
  const [first, second] = [...report.regions].sort((a, b) => a.x - b.x);
  assert.ok(first.x <= 40 && first.x + first.width >= 120 && first.y <= 40, JSON.stringify(first));
  assert.equal(first.location, '상단 왼쪽');
  assert.equal(first.brightness, '실제 화면이 더 밝음');
  assert.ok(second.x <= 280 && second.x + second.width >= 360, JSON.stringify(second));
  assert.equal(second.location, '하단 오른쪽');
  assert.equal(second.brightness, '실제 화면이 더 어두움');
  assert.equal(report.differenceDrafts.length, 2);
  assert.ok(report.differenceDrafts.every(d => d.status === 'open'));
  assert.match(report.note, /보조 증거/);
  for (const key of ['sideBySide', 'overlay', 'diff']) {
    const file = await readFile(report.outputs[key].path);
    assert.equal(decodePng(file).width, key === 'sideBySide' ? 400 * 2 + 16 : 400);
  }
  const saved = JSON.parse(await readFile(join(out, 'report.json'), 'utf8'));
  assert.equal(saved.reference.sha256, report.reference.sha256);
});

test('transparent pixels are compared over the background colour', async (t) => {
  const { dir, put } = await workspace(t);
  const ref = await put('ref.png', image(50, 50, [], [0, 0, 0, 0]));
  const act = await put('act.png', image(50, 50));
  const report = await compareImages(ref, act, join(dir, 'out'));
  assert.equal(report.metrics.changedPixelPercent, 0);
});

test('aspect mismatch stops without stretching unless contain is chosen', async (t) => {
  const { dir, put } = await workspace(t);
  const ref = await put('ref.png', image(400, 300));
  const act = await put('act.png', image(400, 200));
  const strict = await compareImages(ref, act, join(dir, 'strict'));
  assert.equal(strict.status, 'aspect-mismatch');
  assert.deepEqual(Object.keys(strict.outputs), ['sideBySide']);
  const contain = await compareImages(ref, act, join(dir, 'contain'), { fit: 'contain' });
  assert.equal(contain.status, 'compared');
  assert.ok(contain.comparison.letterbox.w < 400);
  assert.equal(contain.comparison.letterbox.h, 200);
});

test('CLI exit codes: 0 compared, 2 aspect mismatch, 1 bad input', async (t) => {
  const { dir, put } = await workspace(t);
  const a = await put('a.png', image(40, 30));
  const b = await put('b.png', image(80, 60));
  const wide = await put('wide.png', image(80, 30));
  const run = (...args) => spawnSync(process.execPath, [compareCli, ...args], { encoding: 'utf8' });
  const ok = run(a, b, '--out', join(dir, 'ok'));
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /차이 영역 0개/);
  const json = run(a, b, '--out', join(dir, 'json'), '--json');
  assert.equal(JSON.parse(json.stdout).tool, 'sian-compare');
  assert.equal(run(a, wide, '--out', join(dir, 'wide')).status, 2);
  assert.equal(run(a).status, 1);
  assert.equal(run(a, b, '--fit', 'stretch').status, 1);
  assert.equal(run(a, join(dir, 'missing.png')).status, 1);
});

test('editor CLI compare registers after, comparison, overlay and diff', async (t) => {
  const { dir, put } = await workspace(t);
  const project = join(dir, 'project'), state = join(dir, 'state');
  await mkdir(project);
  const concept = await put('concept.png', image(200, 120, [[10, 10, 50, 50, [0, 0, 0]]]));
  const after = await put('after.png', image(200, 120, [[120, 50, 50, 50, [0, 0, 0]]]));
  const socket = createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise(r => socket.close(r));
  const store = await new Store(state, { project, previewRoot: project, url: 'http://127.0.0.1:18771/' }).init();
  const job = await store.create({ pageUrl: 'http://127.0.0.1:18771/', prompt: 'fixture', selection: { selector: 'main' } });
  job.stage = 'generating'; job.generationPrompt = 'test';
  await store.image(job, 'concept', concept);
  const css = join(project, 'screen.css'); await writeFile(css, 'main{}');
  await store.phase(job, 'preview'); await store.snapshot(job, [css]); await store.phase(job, 'implementing'); await store.phase(job, 'checking');
  const child = spawn(process.execPath, ['server.mjs', '--project', project, '--preview-root', project, '--url', 'http://127.0.0.1:18771/', '--thread', 'test-unused', '--port', String(port), '--state', state], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { child.kill(); await once(child, 'exit').catch(() => {}); });
  await Promise.race([once(child.stdout, 'data'), new Promise((_, reject) => setTimeout(() => reject(Error('server timeout')), 5000).unref())]);
  const result = spawnSync(process.execPath, [join(root, 'cli.mjs'), 'compare', job.id, after], { encoding: 'utf8', env: { ...process.env, C2C_STATE: state } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /차이 영역 [1-9]/);
  const got = spawnSync(process.execPath, [join(root, 'cli.mjs'), 'get', job.id], { encoding: 'utf8', env: { ...process.env, C2C_STATE: state } });
  const artifacts = JSON.parse(got.stdout).artifacts;
  for (const kind of ['after', 'comparison', 'overlay', 'diff']) assert.ok(artifacts[kind], kind);
});

test('one-pixel shifts are tolerated by default and caught with --shift 0', async (t) => {
  const { dir, put } = await workspace(t);
  const stripes = offset => image(200, 100, Array.from({ length: 10 }, (_, i) => [10 + i * 18 + offset, 20, 6, 60, [0, 0, 0]]));
  const ref = await put('ref.png', stripes(0));
  const act = await put('act.png', stripes(1));
  const tolerant = await compareImages(ref, act, join(dir, 'tolerant'));
  assert.equal(tolerant.metrics.regionCount, 0);
  const strict = await compareImages(ref, act, join(dir, 'strict'), { shift: 0 });
  assert.ok(strict.metrics.regionCount > 0);
});
