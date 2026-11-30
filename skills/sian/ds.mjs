#!/usr/bin/env node
// Design system support for sian, dependency-free.
//   scan  PROJECT [--out ds.json] [--brief brief.md] [--sheet sheet.html]
//         find tokens (CSS custom properties, Tailwind config, token JSON) and the component library
//   sheet DS.json --out sheet.html      render the tokens as a style sheet page (capture it as a reference image)
//   check DS.json FILE...               flag hard-coded colours that are not design-system tokens
import { spawnSync } from 'node:child_process';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', 'coverage', '.local', 'vendor', '.turbo', '.cache', 'storybook-static']);
const STYLE_EXT = new Set(['.css', '.scss', '.sass', '.less', '.pcss']);
const CODE_EXT = new Set(['.css', '.scss', '.sass', '.less', '.pcss', '.html', '.js', '.jsx', '.ts', '.tsx', '.vue', '.svelte', '.astro', '.mjs']);
const MAX_FILES = 4000;
const LIBRARIES = {
  '@mui/material': 'MUI', antd: 'Ant Design', '@chakra-ui/react': 'Chakra UI', '@mantine/core': 'Mantine',
  'react-bootstrap': 'React Bootstrap', bootstrap: 'Bootstrap', vuetify: 'Vuetify', 'element-plus': 'Element Plus',
  '@radix-ui/react-slot': 'Radix (shadcn/ui 계열)', 'class-variance-authority': 'class-variance-authority (shadcn/ui 계열)',
  tailwindcss: 'Tailwind CSS', daisyui: 'daisyUI', '@headlessui/react': 'Headless UI', 'styled-components': 'styled-components', '@emotion/react': 'Emotion',
};

// Paths in ds.json and the brief always use '/', so the same project gives the same output on Windows and elsewhere.
const posixRel = (from, to) => relative(from, to).split('\\').join('/');

// ---------- colour helpers ----------

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const hex2 = n => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(v => hex2(v * 255)).join('');
}
// Normalise a colour literal to #rrggbb (alpha dropped). Returns null for values we cannot read (oklch, named colours).
export function toHex(value) {
  const v = String(value).trim().toLowerCase();
  let m = v.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    const h = m[1];
    if (h.length === 3 || h.length === 4) return '#' + [...h.slice(0, 3)].map(c => c + c).join('');
    if (h.length === 6 || h.length === 8) return '#' + h.slice(0, 6);
    return null;
  }
  m = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  if (m) return '#' + [m[1], m[2], m[3]].map(x => hex2(+x)).join('');
  m = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/);
  if (m) return hslToHex(+m[1], +m[2], +m[3]);
  m = v.match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%(?:\s*\/\s*[\d.%]+)?$/); // shadcn-style bare "222.2 47.4% 11.2%"
  if (m) return hslToHex(+m[1], +m[2], +m[3]);
  if (v === 'white') return '#ffffff';
  if (v === 'black') return '#000000';
  return null;
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const distance = (a, b) => { const [x, y] = [rgb(a), rgb(b)]; return Math.round(Math.sqrt(x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0))); };
const isColorValue = v => toHex(v) !== null || /^(oklch|oklab|lab|lch|color)\(/i.test(v.trim());

// ---------- scanning ----------

// Only files that can hold tokens or code count toward the limit, so asset-heavy projects (images, audio) are still covered.
// Built or minified bundles (index-C4NsfRoQ.css, app.min.css) repeat other files' values; skip them.
const BUILT = /\.min\.(css|js)$|[-.][A-Za-z0-9_]{8,}\.(css|js)$/;
const RELEVANT = name => !BUILT.test(name) && (CODE_EXT.has(extname(name)) || /\.json$/i.test(name) || /^tailwind\.config\./.test(name));
async function walk(dir, files = [], relevant = RELEVANT) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return files; }
  for (const e of entries) {
    if (files.length >= MAX_FILES) break;
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) await walk(join(dir, e.name), files, relevant); }
    else if (e.isFile() && relevant(e.name)) files.push(join(dir, e.name));
  }
  return files;
}

function classify(name, value) {
  const n = name.toLowerCase(), v = value.trim();
  if (/shadow/.test(n)) return 'shadows';
  if (/radius|rounded/.test(n)) return 'radii';
  if (/font-?family|^font(-sans|-serif|-mono|-heading|-body|-display)?$|typeface/.test(n) || /^["']?[\w\s-]+["']?\s*,.*(sans|serif|mono|system-ui)/i.test(v)) return 'fonts';
  if (/(font-?size|^text-(xs|sm|base|md|lg|xl|\dxl))/.test(n)) return 'fontSizes';
  if (/space|spacing|gap|gutter/.test(n)) return 'spacing';
  if (isColorValue(v)) return 'colors';
  return null;
}

function cssTokens(text, file, out) {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/(^|[;{\s])--([\w-]+)\s*:\s*([^;{}]+)/g)) {
    const name = m[2], value = m[3].trim();
    if (!value || out.raw.has(name)) continue;
    out.raw.set(name, { value, file });
  }
}

function tailwindTokens(text, file, out) {
  for (const m of text.matchAll(/['"]?([\w-]+)['"]?\s*:\s*['"](#[0-9a-fA-F]{3,8})['"]/g)) {
    const name = 'tw-' + m[1];
    if (!out.raw.has(name)) out.raw.set(name, { value: m[2], file });
  }
  const fam = text.match(/fontFamily\s*:\s*\{([\s\S]*?)\}/);
  if (fam) for (const m of fam[1].matchAll(/['"]?([\w-]+)['"]?\s*:\s*\[([^\]]+)\]/g)) {
    const name = 'font-' + m[1];
    if (!out.raw.has(name)) out.raw.set(name, { value: m[2].replace(/\s+/g, ' ').trim(), file });
  }
}

function jsonTokens(node, path, file, out) {
  if (!node || typeof node !== 'object') return;
  const value = node.$value ?? node.value;
  if (value !== undefined && typeof value !== 'object') {
    const name = path.join('-');
    if (!out.raw.has(name)) out.raw.set(name, { value: String(value), file, type: node.$type ?? node.type });
    return;
  }
  for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) jsonTokens(v, [...path, k], file, out);
}

function resolveAlias(value, raw, depth = 0) {
  const m = value.match(/^var\(\s*--([\w-]+)\s*(?:,\s*([^)]+))?\)$/);
  if (!m || depth > 8) return value;
  const target = raw.get(m[1]);
  return target ? resolveAlias(target.value, raw, depth + 1) : (m[2]?.trim() ?? value);
}

export async function scan(project) {
  const root = resolve(project);
  const files = await walk(root);
  const out = { raw: new Map() };
  const sources = new Set();
  let pkg;
  for (const file of files) {
    const name = basename(file), ext = extname(file);
    try {
      if (STYLE_EXT.has(ext)) {
        const text = await readFile(file, 'utf8'); const before = out.raw.size; cssTokens(text, file, out); if (out.raw.size > before) sources.add(file);
      } else if (['.html', '.vue', '.svelte', '.astro'].includes(ext)) {
        // <style> blocks in pages and single-file components
        const text = await readFile(file, 'utf8'); const before = out.raw.size;
        for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) cssTokens(m[1], file, out);
        if (out.raw.size > before) sources.add(file);
      } else if (/^tailwind\.config\.(c|m)?(j|t)s$/.test(name)) {
        const text = await readFile(file, 'utf8'); const before = out.raw.size; tailwindTokens(text, file, out); if (out.raw.size > before) sources.add(file);
      } else if (/(^|\.)(design-)?tokens\.json$/i.test(name) || /\.tokens\.json$/i.test(name)) {
        const before = out.raw.size; jsonTokens(JSON.parse(await readFile(file, 'utf8')), [], file, out); if (out.raw.size > before) sources.add(file);
      } else if (name === 'package.json' && !pkg && file === join(root, 'package.json')) pkg = JSON.parse(await readFile(file, 'utf8'));
    } catch { /* unreadable or invalid file: skip */ }
  }
  // Plain-CSS design systems keep their components as classes (.btn, .card) in a components/ui stylesheet.
  const componentClasses = [];
  for (const file of files) {
    if (!/(^|[-_.])(components?|ui)\.(css|scss|sass|less|pcss)$/i.test(basename(file))) continue;
    try {
      const css = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
      const names = new Set();
      for (const m of css.matchAll(/(?:^|[}\s,>+~])\.([A-Za-z][\w-]*)(?=[\s{,:.[>+~])/g)) names.add(m[1]);
      if (names.size) componentClasses.push({ file: posixRel(root, file), classes: [...names].slice(0, 80) });
    } catch { /* skip */ }
  }
  const tokens = { colors: [], fonts: [], radii: [], spacing: [], shadows: [], fontSizes: [] };
  for (const [name, { value, file, type }] of out.raw) {
    const resolved = resolveAlias(value, out.raw);
    const kind = type === 'color' ? 'colors' : type === 'fontFamily' ? 'fonts' : classify(name, resolved);
    if (!kind) continue;
    const entry = { name, value: resolved, source: posixRel(root, file) };
    if (kind === 'colors') entry.hex = toHex(resolved);
    tokens[kind].push(entry);
  }
  // Tokens per source file: a repository with many apps mixes several systems, so the agent should narrow the scope.
  const perSource = {};
  for (const kind of Object.keys(tokens)) for (const t of tokens[kind]) perSource[t.source] = (perSource[t.source] || 0) + 1;
  const sourceCounts = Object.entries(perSource).sort((a, b) => b[1] - a[1]).map(([file, count]) => ({ file, count }));
  const mixed = sourceCounts.length > 6 && tokens.colors.length > 80;
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const libraries = Object.entries(LIBRARIES).filter(([dep]) => deps[dep]).map(([, label]) => label);
  const componentDirs = ['components/ui', 'src/components/ui', 'src/components', 'components', 'app/components', 'src/lib/components'];
  const components = [];
  for (const dir of componentDirs) {
    const full = join(root, dir);
    try { if (!(await stat(full)).isDirectory()) continue; } catch { continue; }
    for (const f of await readdir(full)) if (/\.(jsx|tsx|vue|svelte|astro)$/.test(f)) components.push(`${dir}/${f}`);
    if (components.length) break;
  }
  return {
    tool: 'sian-ds', version: 1, project: root,
    sources: [...sources].map(f => posixRel(root, f)), sourceCounts, mixed,
    libraries, components: components.slice(0, 60), componentClasses, tokens,
    found: tokens.colors.length + tokens.fonts.length > 0 || libraries.length > 0 || componentClasses.length > 0,
  };
}

// ---------- brief and style sheet ----------

export function brief(ds) {
  const t = ds.tokens, lines = ['## 디자인 시스템 (sian ds.mjs로 읽은 값)', ''];
  if (ds.mixed) lines.push(`주의: 토큰이 ${ds.sourceCounts.length}개 파일에서 나왔습니다(색 ${t.colors.length}개). 여러 앱이나 화면의 스타일이 섞였을 수 있으니, 대상 화면의 폴더로 범위를 좁혀 다시 scan하세요. 토큰이 많은 파일: ${ds.sourceCounts.slice(0, 5).map(s => `${s.file}(${s.count})`).join(', ')}`, '');
  const colors = t.colors.filter(c => c.hex).slice(0, 24);
  if (colors.length) lines.push('색상 토큰 (이 색만 쓴다):', ...colors.map(c => `- ${c.name}: ${c.hex}`), '');
  if (t.fonts.length) lines.push('글꼴:', ...t.fonts.slice(0, 6).map(f => `- ${f.name}: ${f.value}`), '');
  if (t.radii.length) lines.push('모서리:', ...t.radii.slice(0, 8).map(r => `- ${r.name}: ${r.value}`), '');
  if (t.fontSizes.length) lines.push('글자 크기 단계:', ...t.fontSizes.slice(0, 10).map(r => `- ${r.name}: ${r.value}`), '');
  if (ds.libraries.length) lines.push(`컴포넌트 라이브러리: ${ds.libraries.join(', ')}`);
  for (const c of ds.componentClasses || []) lines.push(`컴포넌트 클래스 (${c.file}, 페이지마다 다시 스타일하지 말고 이 클래스를 쓴다): ${c.classes.map(x => '.' + x).join(' ')}`);
  if (ds.components.length) lines.push(`기존 컴포넌트: ${ds.components.slice(0, 30).map(c => basename(c).replace(/\.\w+$/, '')).join(', ')}`);
  if (!ds.found) lines.push('토큰이나 컴포넌트 라이브러리를 찾지 못했습니다.');
  return lines.join('\n') + '\n';
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function sheet(ds) {
  const t = ds.tokens;
  const colors = t.colors.filter(c => c.hex);
  // Token names often carry a prefix (color-ink, clr-paper); match on the part after it.
  const bare = c => c.name.replace(/^(color|colour|clr|c)-/, '');
  const pick = re => colors.find(c => re.test(bare(c)))?.hex;
  const primary = pick(/primary|brand|accent/) || colors[0]?.hex || '#333333';
  const fg = pick(/^(foreground|text|ink|fg)$|text-primary|on-surface/) || '#1f2328';
  const bg = pick(/^(background|bg|page|paper|canvas)$/) || pick(/^surface$/) || '#ffffff';
  const font = t.fonts[0]?.value || 'system-ui, sans-serif';
  const radius = t.radii[0]?.value || '8px';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Design system sheet</title><style>
body{margin:0;padding:40px;background:${esc(bg)};color:${esc(fg)};font-family:${esc(font)}}
h1{font-size:28px;margin:0 0 24px} h2{font-size:16px;margin:28px 0 12px;opacity:.7;font-weight:600}
.sw{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.c{border:1px solid #0001;border-radius:${esc(radius)};overflow:hidden;font-size:13px;background:#fff;color:#222}.c i{display:block;height:64px}.c span{display:block;padding:6px 8px}
.type p{margin:6px 0}.btn{display:inline-block;padding:10px 18px;border-radius:${esc(radius)};background:${esc(primary)};color:#fff;font-weight:600;margin-right:10px}
.btn2{display:inline-block;padding:10px 18px;border-radius:${esc(radius)};border:1px solid ${esc(primary)};color:${esc(primary)};font-weight:600}
input{font:inherit;padding:10px 12px;border:1px solid #0003;border-radius:${esc(radius)};margin-left:10px}
.r{display:inline-block;width:64px;height:40px;background:${esc(primary)};margin-right:12px;vertical-align:middle}
</style></head><body><h1>Design system</h1>
<h2>Colors</h2><div class="sw">${colors.slice(0, 32).map(c => `<div class="c"><i style="background:${esc(c.hex)}"></i><span>${esc(c.name)}<br>${esc(c.hex)}</span></div>`).join('')}</div>
<h2>Type</h2><div class="type">${(t.fonts.length ? t.fonts : [{ name: 'body', value: font }]).slice(0, 4).map(f => `<p style="font-family:${esc(f.value)};font-size:22px">${esc(f.name)} — 가나다 Aa 0123</p>`).join('')}
${t.fontSizes.slice(0, 8).map(s => `<p style="font-size:${esc(s.value)}">${esc(s.name)} ${esc(s.value)}</p>`).join('')}</div>
<h2>Radius</h2><div>${(t.radii.length ? t.radii : [{ name: 'radius', value: radius }]).slice(0, 6).map(r => `<span class="r" style="border-radius:${esc(r.value)}" title="${esc(r.name)}"></span>`).join('')}</div>
<h2>Controls</h2><div><span class="btn">Primary</span><span class="btn2">Secondary</span><input value="Input"></div>
${ds.libraries.length ? `<h2>Library</h2><p>${esc(ds.libraries.join(', '))}</p>` : ''}
</body></html>
`;
}

// ---------- off-token colour check ----------

const LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;
const DEFAULT_ALLOWED = new Set(['#ffffff', '#000000']);

// Lines added or changed since `ref` (git). Untracked files count as wholly new. null = not in a git work tree.
export function changedLines(file, ref = 'HEAD') {
  const cwd = dirname(file);
  const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd, encoding: 'utf8' });
  if (inside.status !== 0) return null;
  const untracked = spawnSync('git', ['ls-files', '--others', '--exclude-standard', '--', file], { cwd, encoding: 'utf8' });
  if (untracked.stdout.trim()) return 'all';
  const diff = spawnSync('git', ['diff', '--unified=0', '--no-color', ref, '--', file], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (diff.status !== 0) throw Error(`git diff ${ref} 실패: ${diff.stderr.trim()}`);
  const lines = new Set();
  for (const m of diff.stdout.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = +m[1], count = m[2] === undefined ? 1 : +m[2];
    for (let i = 0; i < count; i++) lines.add(start + i);
  }
  return lines;
}

export async function check(ds, files, options = {}) {
  const allowed = new Map();
  for (const c of ds.tokens.colors) if (c.hex && !allowed.has(c.hex)) allowed.set(c.hex, c.name); // first name wins over aliases
  for (const h of options.allow ?? DEFAULT_ALLOWED) allowed.set(toHex(h), allowed.get(toHex(h)) ?? '(허용 목록)');
  const findings = [];
  let skipped = 0;
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    const only = options.changed ? changedLines(file, options.since) : 'all';
    if (only === null) throw Error(`--changed는 git 저장소 안에서만 쓸 수 있습니다: ${file}`);
    text.split('\n').forEach((line, i) => {
      if (only !== 'all' && !only.has(i + 1)) { skipped++; return; } // untouched legacy line
      if (/^\s*--[\w-]+\s*:/.test(line)) return; // token definitions are the design system itself
      for (const m of line.matchAll(LITERAL)) {
        if (m[0].startsWith('#')) {
          // Only read #hex where a colour value goes (after : ( , [ = or a quote), not text like "Order #1042" or ids.
          const after = line[m.index + m[0].length];
          if (after && /[\w-]/.test(after)) continue;
          const before = line.slice(0, m.index).trimEnd().slice(-1);
          if (!/[:(,[='"`]/.test(before)) continue;
        }
        const hex = toHex(m[0]);
        if (!hex || allowed.has(hex)) continue;
        const nearest = [...allowed.keys()].map(h => [h, distance(h, hex)]).sort((a, b) => a[1] - b[1])[0];
        findings.push({ file, line: i + 1, literal: m[0], hex, nearest: nearest ? { token: allowed.get(nearest[0]), hex: nearest[0], distance: nearest[1] } : null });
      }
    });
  }
  return { tool: 'sian-ds-check', version: 1, status: findings.length ? 'fail' : 'pass', scope: options.changed ? `changed since ${options.since || 'HEAD'}` : 'whole files', tokenColors: allowed.size, files: files.length, skippedLines: skipped, findings };
}

async function collectFiles(paths) {
  const files = [];
  for (const p of paths) {
    const full = resolve(p);
    if ((await stat(full)).isDirectory()) for (const f of await walk(full)) { if (CODE_EXT.has(extname(f))) files.push(f); }
    else files.push(full);
  }
  return files;
}

// ---------- CLI ----------

const USAGE = `Usage:
  node ds.mjs scan PROJECT [--out ds.json] [--brief brief.md] [--sheet sheet.html]
  node ds.mjs sheet DS.json --out sheet.html
  node ds.mjs check DS.json FILE_OR_DIR... [--changed | --since REF] [--allow "#fff,#000"] [--json]

scan   프로젝트에서 디자인 토큰(CSS 변수, Tailwind 설정, 토큰 JSON)과 컴포넌트 라이브러리를 찾습니다.
sheet  토큰을 스타일 시트 페이지로 만듭니다. 캡처해서 시안 생성에 참고 이미지로 넣습니다.
check  구현한 파일에서 디자인 시스템 토큰이 아닌 색상 값을 찾습니다. --changed는 git 기준으로 이번에 바꾼 줄만 봅니다
       (--since REF로 기준 변경, 새 파일은 전체). 종료 코드 1은 토큰 밖 색상 있음.`;

export async function main(argv = process.argv.slice(2)) {
  const args = [...argv];
  const take = flag => { const i = args.indexOf(flag); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
  const json = args.includes('--json'); if (json) args.splice(args.indexOf('--json'), 1);
  const [cmd, ...rest] = args;
  try {
    if (cmd === 'scan' && rest.length >= 1) {
      const out = take('--out'), briefPath = take('--brief'), sheetPath = take('--sheet');
      const ds = await scan(args[1]);
      if (out) await writeFile(resolve(out), JSON.stringify(ds, null, 2) + '\n');
      if (briefPath) await writeFile(resolve(briefPath), brief(ds));
      if (sheetPath) await writeFile(resolve(sheetPath), sheet(ds));
      if (json) console.log(JSON.stringify(ds, null, 2));
      else {
        const t = ds.tokens;
        console.log(`${ds.found ? '디자인 시스템을 찾았습니다' : '디자인 토큰을 찾지 못했습니다'}: 색 ${t.colors.length}, 글꼴 ${t.fonts.length}, 모서리 ${t.radii.length}, 글자 크기 ${t.fontSizes.length}, 간격 ${t.spacing.length}`);
        if (ds.libraries.length) console.log(`라이브러리: ${ds.libraries.join(', ')}`);
        for (const c of ds.componentClasses || []) console.log(`컴포넌트 클래스 ${c.classes.length}개 (${c.file}): ${c.classes.slice(0, 8).map(x => '.' + x).join(' ')}${c.classes.length > 8 ? ' …' : ''}`);
        if (ds.components.length) console.log(`컴포넌트 ${ds.components.length}개 (${ds.components[0].split('/').slice(0, -1).join('/')})`);
        if (ds.sourceCounts.length) console.log(`출처(토큰 수): ${ds.sourceCounts.slice(0, 6).map(s => `${s.file} ${s.count}`).join(', ')}${ds.sourceCounts.length > 6 ? ` 외 ${ds.sourceCounts.length - 6}개` : ''}`);
        if (ds.mixed) console.log('주의: 여러 앱·화면의 스타일이 섞인 것 같습니다. 대상 화면의 폴더를 지정해 범위를 좁히세요.');
      }
      return 0;
    }
    if (cmd === 'sheet' && rest.length >= 1) {
      const out = take('--out'); if (!out) throw Error('--out sheet.html이 필요합니다.');
      await writeFile(resolve(out), sheet(JSON.parse(await readFile(resolve(args[1]), 'utf8'))));
      console.log(resolve(out)); return 0;
    }
    if (cmd === 'check' && rest.length >= 2) {
      const allow = take('--allow'), since = take('--since');
      const changed = args.includes('--changed') || since !== undefined; if (args.includes('--changed')) args.splice(args.indexOf('--changed'), 1);
      const ds = JSON.parse(await readFile(resolve(args[1]), 'utf8'));
      const report = await check(ds, await collectFiles(args.slice(2)), { ...(allow ? { allow: allow.split(',').map(s => s.trim()) } : {}), changed, since });
      if (json) console.log(JSON.stringify(report, null, 2));
      else {
        console.log(report.status === 'pass' ? `통과: 토큰 밖 색상 없음 (파일 ${report.files}개, 토큰 색 ${report.tokenColors}개)` : `토큰 밖 색상 ${report.findings.length}개:`);
        for (const f of report.findings) console.log(`  ${relative(process.cwd(), f.file)}:${f.line}  ${f.literal}${f.nearest ? `  → 가까운 토큰 ${f.nearest.token} (${f.nearest.hex}, 거리 ${f.nearest.distance})` : ''}`);
      }
      return report.status === 'pass' ? 0 : 1;
    }
    console.error(USAGE); return 1;
  } catch (error) { console.error(`실패: ${error.message}`); return 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
