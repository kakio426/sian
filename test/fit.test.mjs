import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from '../compare.mjs';
import { checkFit, DOM_SNIPPET } from '../fit.mjs';
import { validateReview, visualChecks, interactionChecks } from '../quality.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function image(width, height, rects, bg = [255, 255, 255]) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...bg, 255], i);
  for (const [x, y, w, h, c] of rects) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([...c, 255], (j * width + i) * 4);
  return encodePng({ width, height, data });
}

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sian-fit-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { dir, put: async (name, buf) => { const p = join(dir, name); await writeFile(p, buf); return p; } };
}

const goodDom = (width, height) => ({ tool: 'sian-fit-dom', width, height, bodyMedianPx: 17, minFontPx: 13, smallTextPercent: 3, horizontalOverflow: false });

test('a fixed-size layout pinned to the top-left of a big monitor fails', async (t) => {
  const { put } = await workspace(t);
  // 1280x720 content block sitting in the corner of a 1920x1080 screen
  const p = await put('pinned.png', image(1920, 1080, [[0, 0, 1240, 720, [240, 240, 250]], [40, 40, 400, 60, [30, 30, 30]], [40, 600, 1100, 80, [60, 60, 60]]]));
  const r = await checkFit(p, goodDom(1920, 1080));
  assert.equal(r.status, 'fail');
  assert.ok(r.problems.some(x => x.includes('치우쳤')), r.problems.join('\n'));
  assert.ok(r.problems.some(x => x.includes('통째로 비었')), r.problems.join('\n'));
});

test('a layout that fills the screen with readable text passes', async (t) => {
  const { put } = await workspace(t);
  const lines = Array.from({ length: 16 }, (_, i) => [160, 160 + i * 55, i % 3 ? 1500 : 700, 24, [40, 40, 40]]);
  const p = await put('full.png', image(1920, 1080, [[0, 0, 1920, 80, [40, 90, 60]], ...lines, [160, 1000, 1600, 50, [90, 90, 90]]], [252, 250, 246]));
  const r = await checkFit(p, goodDom(1920, 1080));
  assert.equal(r.status, 'pass', r.problems.join('\n'));
  assert.ok(r.fill.contentWidthPercent > 90);
});

test('small text, missing DOM metrics and size mismatch are reported', async (t) => {
  const { put } = await workspace(t);
  const p = await put('full.png', image(1366, 768, [[0, 0, 1366, 70, [40, 90, 60]], [60, 100, 1246, 640, [235, 240, 235]]], [255, 255, 255]));
  const small = await checkFit(p, { ...goodDom(1366, 768), bodyMedianPx: 13, smallTextPercent: 40, minFontPx: 11 });
  assert.equal(small.status, 'fail');
  assert.equal(small.problems.length, 3, small.problems.join('\n'));
  assert.equal(small.fill.contentWidthPercent, 100);
  const none = await checkFit(p);
  assert.equal(none.status, 'fail');
  assert.match(none.problems.join(' '), /글자 크기를 재지 않았습니다/);
  const wrong = await checkFit(p, goodDom(1920, 1080));
  assert.match(wrong.problems.join(' '), /DOM 측정 크기/);
});

test('mobile captures use mobile thresholds', async (t) => {
  const { put } = await workspace(t);
  const narrow = await put('narrow.png', image(390, 844, [[60, 0, 270, 844, [230, 240, 230]]]));
  const r = await checkFit(narrow, goodDom(390, 844));
  assert.equal(r.kind, 'mobile');
  assert.equal(r.status, 'fail');
  assert.match(r.problems.join(' '), /화면 폭/);
});

test('CLI prints the browser snippet and exits 1 on failure', async (t) => {
  const { put } = await workspace(t);
  const snippet = spawnSync(process.execPath, [join(root, 'fit.mjs'), '--snippet'], { encoding: 'utf8' });
  assert.equal(snippet.status, 0);
  assert.equal(snippet.stdout.trim(), DOM_SNIPPET.trim());
  const p = await put('pinned.png', image(1920, 1080, [[0, 0, 1000, 500, [30, 30, 30]]]));
  const dom = await put('dom.json', JSON.stringify(goodDom(1920, 1080)));
  const out = join(p, '..', 'fit.json');
  const run = spawnSync(process.execPath, [join(root, 'fit.mjs'), p, '--dom', dom, '--out', out], { encoding: 'utf8' });
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stdout, /기준 미달/);
});

test('review gate requires a passing fit check for every viewport', async () => {
  const base = () => ({
    version: 1, sameSceneAndState: true, sameComparisonSize: true, differences: [],
    assets: [{ path: '/x.png', source: 'fixture', role: 'test' }],
    checks: Object.fromEntries([...visualChecks, ...interactionChecks].map(k => [k, { status: k === 'adjacentTone' ? 'not-applicable' : 'pass', evidence: 'fixture' }])),
    viewports: [1920, 1366].map((w, i) => ({ width: w, height: [1080, 768][i], status: 'pass', evidence: 'fixture',
      fit: { tool: 'sian-fit', width: w, height: [1080, 768][i], status: 'pass', problems: [], text: { bodyMedianPx: 17 } } })),
  });
  assert.doesNotThrow(() => validateReview(base()));
  const missing = base(); delete missing.viewports[0].fit;
  assert.throws(() => validateReview(missing), /fit 점검 결과/);
  const failing = base(); failing.viewports[1].fit.status = 'fail'; failing.viewports[1].fit.problems = ['내용이 한쪽에 몰림'];
  assert.throws(() => validateReview(failing), /미통과/);
  const noText = base(); delete noText.viewports[0].fit.text;
  assert.throws(() => validateReview(noText), /글자 크기 측정/);
  const wrongSize = base(); wrongSize.viewports[0].fit.width = 1280;
  assert.throws(() => validateReview(wrongSize), /같은 크기/);
});

test('--screen mode fails app screens that spill below the fold', async (t) => {
  const { put } = await workspace(t);
  const p = await put('full.png', image(1366, 768, [[0, 0, 1366, 70, [40, 90, 60]], [60, 100, 1246, 668, [235, 240, 235]]]));
  const dom = { ...goodDom(1366, 768), verticalOverflowPx: 17 };
  assert.equal((await checkFit(p, dom)).status, 'pass');
  const r = await checkFit(p, dom, { screen: true });
  assert.equal(r.status, 'fail');
  assert.match(r.problems.join(' '), /17px 넘쳐/);
});

test('a blank band above a pinned tab bar is caught', async (t) => {
  const { put } = await workspace(t);
  // content at the top, 30% empty band, tab bar pinned at the bottom
  const p = await put('tabbar.png', image(390, 844, [[0, 0, 390, 500, [235, 240, 235]], [0, 764, 390, 80, [40, 90, 60]]]));
  const r = await checkFit(p, goodDom(390, 844));
  assert.equal(r.fill.bottomGapPercent, 0);
  assert.ok(r.fill.emptyBandPercent > 25);
  assert.equal(r.status, 'fail');
});
