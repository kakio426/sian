#!/usr/bin/env node
// Readability and fill check for real target viewports.
// A design matched to its mock at one size can still fail on the screens people actually use:
// a fixed-size layout sitting in one corner of a 1920x1080 monitor, or text that is too small to read.
// This checks each capture (and, when given, DOM text metrics from the browser) and says pass or fail with reasons.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadImage } from './compare.mjs';

export const THRESHOLDS = {
  desktop: { minContentWidth: 60, maxSideImbalance: 15, maxEmptyBand: 25, maxSmallText: 10, minBodyMedian: 16, minFont: 12 },
  mobile: { minContentWidth: 85, maxSideImbalance: 10, maxEmptyBand: 20, maxSmallText: 10, minBodyMedian: 15, minFont: 12 },
};
const SMALL_TEXT_PX = 14;

// Run in the page (browser devtools, Codex/Claude browser JS tool) at each target viewport; save the JSON it returns.
export const DOM_SNIPPET = `(() => {
  const sizes = []; const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode, text = t.textContent.replace(/\\s+/g, ''); if (!text) continue;
    const el = t.parentElement, cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || r.width < 2 || r.height < 2) continue;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    if (cs.clip === 'rect(0px, 0px, 0px, 0px)' || (r.width <= 1 && r.height <= 1)) continue;
    sizes.push([parseFloat(cs.fontSize), text.length]);
  }
  const chars = sizes.reduce((a, b) => a + b[1], 0) || 1;
  const sorted = sizes.flatMap(([px, n]) => Array(n).fill(px)).sort((a, b) => a - b);
  return JSON.stringify({ tool: 'sian-fit-dom', width: innerWidth, height: innerHeight,
    bodyMedianPx: sorted[Math.floor(sorted.length / 2)] || 0, minFontPx: sizes.length ? Math.min(...sizes.map(s => s[0])) : 0,
    smallTextPercent: Math.round(100 * sizes.filter(s => s[0] < ${SMALL_TEXT_PX}).reduce((a, b) => a + b[1], 0) / chars),
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    verticalOverflowPx: Math.max(0, document.documentElement.scrollHeight - innerHeight) });
})()`;

const round = v => Math.round(v * 10) / 10;

// Which pixels carry content: anything that differs from the page background sampled along the edges.
function measureFill(img) {
  const { width: W, height: H, data } = img;
  const counts = new Map();
  const sample = (x, y) => {
    const o = (y * W + x) * 4, k = (data[o] >> 3) << 10 | (data[o + 1] >> 3) << 5 | (data[o + 2] >> 3);
    const c = counts.get(k) || [0, 0, 0, 0]; c[0]++; c[1] += data[o]; c[2] += data[o + 1]; c[3] += data[o + 2]; counts.set(k, c);
  };
  for (let x = 0; x < W; x += 2) { sample(x, 0); sample(x, H - 1); }
  for (let y = 0; y < H; y += 2) { sample(0, y); sample(W - 1, y); }
  // Most common edge colour, averaged from its actual pixels (not the bucket), is the page background.
  const [n, r, g, b] = [...counts.values()].sort((x, y) => y[0] - x[0])[0];
  const bg = [r / n, g / n, b / n];
  const isContent = o => Math.max(Math.abs(data[o] - bg[0]), Math.abs(data[o + 1] - bg[1]), Math.abs(data[o + 2] - bg[2])) > 14;
  const cols = new Uint32Array(W), rows = new Uint32Array(H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isContent((y * W + x) * 4)) { cols[x]++; rows[y]++; }
  const colMin = Math.max(2, H * 0.004), rowMin = Math.max(2, W * 0.004);
  let left = 0; while (left < W && cols[left] < colMin) left++;
  let right = W - 1; while (right > left && cols[right] < colMin) right--;
  let top = 0; while (top < H && rows[top] < rowMin) top++;
  let bottom = H - 1; while (bottom > top && rows[bottom] < rowMin) bottom--;
  if (left >= W) return { empty: true, contentWidthPercent: 0, contentHeightPercent: 0, leftGapPercent: 100, rightGapPercent: 0, bottomGapPercent: 100, emptyBandPercent: 100 };
  // Longest run of empty rows anywhere (catches a blank band above a fixed tab bar, not only at the bottom).
  let band = 0, run = 0, bandTop = 0;
  for (let y = 0; y < H; y++) { if (rows[y] < rowMin) { run++; if (run > band) { band = run; bandTop = y - run + 1; } } else run = 0; }
  return {
    contentWidthPercent: round(100 * (right - left + 1) / W),
    contentHeightPercent: round(100 * (bottom - top + 1) / H),
    leftGapPercent: round(100 * left / W), rightGapPercent: round(100 * (W - 1 - right) / W),
    topGapPercent: round(100 * top / H), bottomGapPercent: round(100 * (H - 1 - bottom) / H),
    emptyBandPercent: round(100 * band / H), emptyBandTopPercent: round(100 * bandTop / H),
  };
}

export async function checkFit(capturePath, dom, options = {}) {
  const img = await loadImage(capturePath);
  const kind = options.kind || (img.width < 600 ? 'mobile' : 'desktop');
  const t = { ...THRESHOLDS[kind], ...options.thresholds };
  const fill = measureFill(img);
  const problems = [];
  if (fill.empty) problems.push('화면에 내용이 없습니다.');
  else {
    if (fill.contentWidthPercent < t.minContentWidth) problems.push(`내용이 화면 폭의 ${fill.contentWidthPercent}%만 차지합니다 (기준 ${t.minContentWidth}% 이상).`);
    if (fill.contentWidthPercent < 90 && Math.abs(fill.leftGapPercent - fill.rightGapPercent) > t.maxSideImbalance)
      problems.push(`좌우 여백이 한쪽으로 치우쳤습니다 (왼쪽 ${fill.leftGapPercent}%, 오른쪽 ${fill.rightGapPercent}%). 고정 크기 상자가 화면 한쪽에 놓였는지 확인하세요.`);
    if (fill.emptyBandPercent > t.maxEmptyBand) problems.push(`화면 높이의 ${fill.emptyBandPercent}%가 가로로 통째로 비었습니다 (위에서 ${fill.emptyBandTopPercent}% 지점부터, 기준 ${t.maxEmptyBand}% 이하).`);
  }
  let text;
  if (dom) {
    if (dom.width !== img.width || dom.height !== img.height) problems.push(`DOM 측정 크기(${dom.width}x${dom.height})가 캡처(${img.width}x${img.height})와 다릅니다. 같은 화면 크기에서 다시 재세요.`);
    text = { bodyMedianPx: dom.bodyMedianPx, minFontPx: dom.minFontPx, smallTextPercent: dom.smallTextPercent, horizontalOverflow: dom.horizontalOverflow, verticalOverflowPx: dom.verticalOverflowPx ?? null };
    if (dom.smallTextPercent > t.maxSmallText) problems.push(`${SMALL_TEXT_PX}px 미만 글자가 ${dom.smallTextPercent}%입니다 (기준 ${t.maxSmallText}% 이하).`);
    if (dom.bodyMedianPx < t.minBodyMedian) problems.push(`본문 글자 중간값이 ${dom.bodyMedianPx}px입니다 (기준 ${t.minBodyMedian}px 이상).`);
    if (dom.minFontPx < t.minFont) problems.push(`가장 작은 글자가 ${dom.minFontPx}px입니다 (기준 ${t.minFont}px 이상).`);
    if (dom.horizontalOverflow) problems.push('가로 스크롤이 생깁니다.');
    // Full-screen app screens (quiz, game, dashboard) must fit without scrolling; long pages may scroll.
    if (options.screen && dom.verticalOverflowPx > 0) problems.push(`한 화면 앱인데 내용이 화면 아래로 ${dom.verticalOverflowPx}px 넘쳐 세로 스크롤이 생깁니다.`);
  } else problems.push('글자 크기를 재지 않았습니다. 같은 화면 크기에서 `node fit.mjs --snippet`의 코드를 브라우저에서 실행해 --dom으로 넣으세요.');
  return {
    tool: 'sian-fit', version: 1, kind, width: img.width, height: img.height,
    capture: { path: img.path, sha256: img.sha256 },
    screen: !!options.screen, status: problems.length ? 'fail' : 'pass', problems, fill, text, thresholds: t,
  };
}

const USAGE = `Usage: node fit.mjs CAPTURE.png [--dom DOM.json] [--kind desktop|mobile] [--screen] [--json] [--out REPORT.json]
  --screen   스크롤 없이 한 화면에 들어가야 하는 화면(퀴즈·게임·대시보드): 세로로 넘치면 미달
       node fit.mjs --snippet      브라우저에서 실행할 글자 측정 코드 출력

대상 화면 크기마다 캡처 한 장과 같은 크기에서 잰 DOM 결과를 넣습니다.
종료 코드: 0 통과, 1 기준 미달 또는 오류`;

export async function main(argv = process.argv.slice(2)) {
  if (argv.includes('--snippet')) { console.log(DOM_SNIPPET); return 0; }
  const args = [...argv]; const take = flag => { const i = args.indexOf(flag); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
  if (args.includes('-h') || args.includes('--help')) { console.log(USAGE); return 0; }
  const domPath = take('--dom'), kind = take('--kind'), out = take('--out');
  const json = args.includes('--json'); if (json) args.splice(args.indexOf('--json'), 1);
  const screen = args.includes('--screen'); if (screen) args.splice(args.indexOf('--screen'), 1);
  if (args.length !== 1 || (kind && !['desktop', 'mobile'].includes(kind))) { console.error(USAGE); return 1; }
  try {
    let dom;
    if (domPath) { dom = JSON.parse(await readFile(resolve(domPath), 'utf8')); if (typeof dom === 'string') dom = JSON.parse(dom); }
    const report = await checkFit(resolve(args[0]), dom, { kind, screen });
    if (domPath) report.dom = { path: resolve(domPath), sha256: createHash('sha256').update(await readFile(resolve(domPath))).digest('hex') };
    if (out) await writeFile(resolve(out), JSON.stringify(report, null, 2) + '\n');
    if (json) console.log(JSON.stringify(report, null, 2));
    else {
      console.log(`${basename(args[0])} ${report.width}x${report.height} (${report.kind}): ${report.status === 'pass' ? '통과' : '기준 미달'}`);
      const f = report.fill; console.log(`  내용 폭 ${f.contentWidthPercent}% · 좌 ${f.leftGapPercent}% / 우 ${f.rightGapPercent}% · 가장 큰 빈 띠 ${f.emptyBandPercent}%`);
      if (report.text) console.log(`  본문 중간 ${report.text.bodyMedianPx}px · 최소 ${report.text.minFontPx}px · 14px 미만 ${report.text.smallTextPercent}%`);
      for (const p of report.problems) console.log(`  - ${p}`);
    }
    return report.status === 'pass' ? 0 : 1;
  } catch (error) { console.error(`점검 실패: ${error.message}`); return 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
