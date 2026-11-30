import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brief, check, scan, sheet, toHex } from '../ds.mjs';
import { validateReview, visualChecks, interactionChecks } from '../quality.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

async function project(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sian-ds-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const put = async (rel, text) => { await mkdir(join(dir, rel, '..'), { recursive: true }); await writeFile(join(dir, rel), text); return join(dir, rel); };
  await put('package.json', JSON.stringify({ dependencies: { '@radix-ui/react-slot': '1', 'class-variance-authority': '1' }, devDependencies: { tailwindcss: '3' } }));
  await put('src/styles/tokens.css', `:root {
  --brand: #2F6B45;            /* primary */
  --primary: var(--brand);
  --background: 0 0% 100%;     /* shadcn style */
  --foreground: 222.2 47.4% 11.2%;
  --radius: 0.75rem;
  --font-sans: "Pretendard", system-ui, sans-serif;
  --space-4: 16px;
  --shadow-card: 0 2px 8px rgba(0,0,0,.1);
  --text-lg: 1.125rem;
}`);
  await put('tailwind.config.js', `module.exports = { theme: { extend: { colors: { accent: '#E8B98F' }, fontFamily: { display: ['"Iowan Old Style"', 'serif'] } } } }`);
  await put('design/tokens.json', JSON.stringify({ color: { warning: { $value: '#f59e0b', $type: 'color' } } }));
  await put('public/index.html', '<style>:root{--page-ink:#1c1f1a}</style><div></div>');
  await put('dist/assets/index-C4NsfRoQ.css', ':root{--junk:#123456}');
  await put('node_modules/lib/x.css', ':root{--junk2:#654321}');
  await put('src/components/ui/button.tsx', 'export const Button = () => null;');
  return { dir, put };
}

test('colour literals normalise to #rrggbb', () => {
  assert.equal(toHex('#ABC'), '#aabbcc');
  assert.equal(toHex('#2f6b45cc'), '#2f6b45');
  assert.equal(toHex('rgba(47, 107, 69, .5)'), '#2f6b45');
  assert.equal(toHex('hsl(0, 0%, 100%)'), '#ffffff');
  assert.equal(toHex('0 0% 100%'), '#ffffff');
  assert.equal(toHex('oklch(70% 0.1 150)'), null);
});

test('scan finds CSS variables, aliases, Tailwind, token JSON, style blocks and the component library', async (t) => {
  const { dir } = await project(t);
  const ds = await scan(dir);
  const color = name => ds.tokens.colors.find(c => c.name === name)?.hex;
  assert.equal(color('brand'), '#2f6b45');
  assert.equal(color('primary'), '#2f6b45', 'var() alias resolved');
  assert.equal(color('background'), '#ffffff');
  assert.equal(color('tw-accent'), '#e8b98f');
  assert.equal(color('color-warning'), '#f59e0b');
  assert.equal(color('page-ink'), '#1c1f1a');
  assert.equal(color('junk'), undefined, 'built bundles are skipped');
  assert.equal(color('junk2'), undefined, 'node_modules is skipped');
  assert.ok(ds.tokens.fonts.some(f => f.name === 'font-sans'));
  assert.ok(ds.tokens.fonts.some(f => f.name === 'font-display'));
  assert.ok(ds.tokens.radii.some(r => r.name === 'radius'));
  assert.ok(ds.tokens.shadows.some(r => r.name === 'shadow-card'));
  assert.ok(ds.tokens.fontSizes.some(r => r.name === 'text-lg'));
  assert.ok(ds.libraries.includes('Tailwind CSS'));
  assert.deepEqual(ds.components, ['src/components/ui/button.tsx']);
  assert.equal(ds.found, true);
  assert.equal(ds.mixed, false);
  const b = brief(ds);
  assert.match(b, /brand: #2f6b45/);
  assert.match(b, /Tailwind CSS/);
  const html = sheet(ds);
  assert.match(html, /#2f6b45/);
  assert.match(html, /Pretendard/);
});

test('check flags off-token colours only, with the nearest token', async (t) => {
  const { dir, put } = await project(t);
  const ds = await scan(dir);
  const file = await put('src/app/page.tsx', `export default () => (<div>
  <h1 style={{ color: '#2f6b45' }}>Order #1042</h1>
  <p style={{ color: 'rgba(47,107,69,.6)' }}>ok: token with alpha</p>
  <button className="bg-[#2f6b46]">near miss</button>
  <span style={{ background: '#ff00aa', borderColor: "#fff" }}>off</span>
</div>);`);
  const report = await check(ds, [file]);
  assert.equal(report.status, 'fail');
  assert.deepEqual(report.findings.map(f => f.literal), ['#2f6b46', '#ff00aa']);
  assert.equal(report.findings[0].nearest.token, 'brand');
  assert.equal(report.findings[0].nearest.distance, 1);
  const allowed = await check(ds, [file], { allow: ['#2f6b46', '#ff00aa', '#fff'] });
  assert.equal(allowed.status, 'pass');
});

test('CLI scan writes outputs, warns about mixed sources, and check exits 1 on off-token colours', async (t) => {
  const { dir, put } = await project(t);
  const out = join(dir, 'ds.json');
  const scanRun = spawnSync(process.execPath, [join(root, 'ds.mjs'), 'scan', dir, '--out', out, '--brief', join(dir, 'b.md'), '--sheet', join(dir, 's.html')], { encoding: 'utf8' });
  assert.equal(scanRun.status, 0, scanRun.stderr);
  assert.match(scanRun.stdout, /디자인 시스템을 찾았습니다/);
  const bad = await put('src/bad.css', '.x { color: #ff00aa; }');
  const good = await put('src/good.css', '.y { color: var(--brand); background: #2f6b45; }');
  assert.equal(spawnSync(process.execPath, [join(root, 'ds.mjs'), 'check', out, good], { encoding: 'utf8' }).status, 0);
  const failRun = spawnSync(process.execPath, [join(root, 'ds.mjs'), 'check', out, bad], { encoding: 'utf8' });
  assert.equal(failRun.status, 1);
  assert.match(failRun.stdout, /토큰 밖 색상 1개/);
  // many apps with many colours in one repository: the scan says to narrow the scope
  for (let a = 0; a < 8; a++) await put(`apps/app${a}/style.css`, `:root{${Array.from({ length: 12 }, (_, i) => `--c${a}-${i}:#${(a * 16 + i).toString(16).padStart(2, '0')}3344;`).join('')}}`);
  const mixed = spawnSync(process.execPath, [join(root, 'ds.mjs'), 'scan', dir], { encoding: 'utf8' });
  assert.match(mixed.stdout, /섞인 것 같습니다/);
});

test('review gate checks designSystem when present', () => {
  const base = {
    version: 1, sameSceneAndState: true, sameComparisonSize: true, differences: [],
    assets: [{ path: '/x.png', source: 'fixture', role: 'test' }],
    checks: Object.fromEntries([...visualChecks, ...interactionChecks].map(k => [k, { status: k === 'adjacentTone' ? 'not-applicable' : 'pass', evidence: 'fixture' }])),
    viewports: [1920, 1366].map((w, i) => ({ width: w, height: [1080, 768][i], status: 'pass', evidence: 'fixture',
      fit: { tool: 'sian-fit', width: w, height: [1080, 768][i], status: 'pass', problems: [], text: { bodyMedianPx: 17 } } })),
  };
  assert.doesNotThrow(() => validateReview(base));
  assert.doesNotThrow(() => validateReview({ ...base, designSystem: { tool: 'sian-ds-check', status: 'pass', findings: [] } }));
  assert.throws(() => validateReview({ ...base, designSystem: { tool: 'sian-ds-check', status: 'fail', findings: [{}, {}] } }), /토큰 밖 색상 2개/);
  assert.throws(() => validateReview({ ...base, designSystem: '설명만 있음' }), /ds.mjs check/);
});

test('--changed only checks lines added since the last commit, and new files wholly', async (t) => {
  const { dir, put } = await project(t);
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' } });
  const legacy = await put('src/legacy.css', '.old { color: #abcdef; }\n.keep { color: #2f6b45; }\n');
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'base');
  const ds = await scan(dir);
  await writeFile(legacy, '.old { color: #abcdef; }\n.keep { color: #2f6b45; }\n.new { color: #ff00aa; }\n.ok { color: #2f6b45; }\n');
  const fresh = await put('src/fresh.css', '.f { color: #00ff00; }\n');
  const whole = await check(ds, [legacy]);
  assert.deepEqual(whole.findings.map(f => f.literal), ['#abcdef', '#ff00aa']);
  const changed = await check(ds, [legacy, fresh], { changed: true });
  assert.deepEqual(changed.findings.map(f => `${f.line}:${f.literal}`), ['3:#ff00aa', '1:#00ff00']);
  assert.equal(changed.skippedLines > 0, true);
  assert.match(changed.scope, /changed since HEAD/);
});

test('scan lists component classes from a components stylesheet and the sheet picks prefixed token names', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sian-ds-classes-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'src', 'styles'), { recursive: true });
  await writeFile(join(dir, 'src', 'styles', 'tokens.css'), ':root{--color-paper:#f6f1e7;--color-ink:#2b2118;--color-brand:#b4491f;--font-body:Georgia,serif}');
  await writeFile(join(dir, 'src', 'styles', 'components.css'), '/* .ignored */ .btn{} .btn:hover{} .btn-quiet{} .card, .badge-ok > .x{} .table th{}');
  const ds = await scan(dir);
  assert.deepEqual(ds.componentClasses, [{ file: 'src/styles/components.css', classes: ['btn', 'btn-quiet', 'card', 'badge-ok', 'x', 'table'] }]);
  assert.match(brief(ds), /컴포넌트 클래스 .*\.btn \.btn-quiet \.card/);
  assert.equal(ds.found, true);
  const html = sheet(ds);
  assert.match(html, /background:#f6f1e7/, 'color-paper becomes the page background');
  assert.match(html, /color:#2b2118/, 'color-ink becomes the text colour');
});
