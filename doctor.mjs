#!/usr/bin/env node
// Checks a sian install: Node, installed skills, editor runtime, image tools and a running editor.
// Usage: npx github:kakio426/sian doctor [--json]   or   node doctor.mjs [--json]
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localizedSource, SKILL, SKILL_FILES } from './manifest.mjs';

const source = dirname(fileURLToPath(import.meta.url));
const sha = data => createHash('sha256').update(data).digest('hex');
// Names that suggest an MCP server or plugin can generate images. A heuristic, never proof.
const IMAGE_HINT = /image|imagen|img|dall|flux|gpt-?image|stable|sdxl|diffusion|replicate|fal\b|fal-|midjourney|ideogram|recraft|canva|nano-?banana|gemini/i;
const FIX_INSTALL = 'npx github:kakio426/sian';

async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

async function readJson(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return undefined; }
}

export async function which(cmd, env = process.env) {
  const exts = process.platform === 'win32' ? (env.PATHEXT || '.EXE;.CMD;.BAT').split(';') : [''];
  for (const dir of (env.PATH || '').split(delimiter).filter(Boolean)) {
    for (const ext of exts) {
      const file = join(dir, cmd + ext);
      try { await access(file, constants.X_OK); return file; } catch { /* keep looking */ }
    }
  }
  return undefined;
}

function check(group, status, title, detail = '', fix = '') {
  return { group, status, title, detail, fix };
}

async function checkSkill(name, base, results) {
  const dir = join(base, 'skills', SKILL);
  const label = name === 'codex' ? 'Codex' : 'Claude Code';
  const group = `스킬 (${label})`;
  if (!(await exists(join(dir, 'SKILL.md')))) {
    results.push(check(group, 'info', `${label}에 설치되지 않음`, dir, `${FIX_INSTALL} --target ${name}`));
    return undefined;
  }
  const missing = [];
  for (const file of SKILL_FILES) if (!(await exists(join(dir, file)))) missing.push(file);
  if (missing.length) results.push(check(group, 'fail', '설치 파일 일부가 없음', missing.join(', '), FIX_INSTALL));
  else {
    // Compare with the source for the language this install was made in (older installs have no Language line: Korean).
    const location = await readFile(join(dir, 'LOCATION.md'), 'utf8').catch(() => '');
    const lang = location.match(/^Language: (\w+)$/m)?.[1] || 'ko';
    const same = sha(await readFile(join(dir, 'SKILL.md'))) === sha(await readFile(join(source, localizedSource('SKILL.md', lang))));
    results.push(same
      ? check(group, 'ok', `설치됨 (실행: ${name === 'codex' ? '$' : '/'}${SKILL})`, dir)
      : check(group, 'warn', '설치본이 지금 점검하는 sian과 다른 버전', dir, `업데이트: ${FIX_INSTALL}`));
  }
  const profile = join(dir, 'PROFILE.md');
  if (await exists(profile)) {
    const heading = (await readFile(profile, 'utf8')).split('\n').find(line => line.trim()) || 'PROFILE.md';
    results.push(check(group, 'info', `설치 프로필 사용 중: ${heading.replace(/^#+\s*/, '')}`, profile));
  }
  let runtime;
  try {
    runtime = (await readFile(join(dir, 'LOCATION.md'), 'utf8')).match(/^Repository: (.+)$/m)?.[1];
  } catch { /* reported below */ }
  if (!runtime) results.push(check(group, 'fail', '편집기 위치(LOCATION.md)가 없음', dir, FIX_INSTALL));
  else if (!(await exists(join(runtime, 'server.mjs'))) || !(await exists(join(runtime, 'cli.mjs')))) {
    results.push(check(group, 'fail', '클릭 편집기 파일을 찾을 수 없음', runtime, `다시 설치: ${FIX_INSTALL}`));
  } else return runtime;
  return undefined;
}

function mcpNames(config) {
  return config && typeof config.mcpServers === 'object' ? Object.keys(config.mcpServers) : [];
}

async function checkImageTools(installed, home, cwd, results) {
  const group = '이미지 생성';
  if (installed.has('codex')) results.push(check(group, 'info', 'Codex는 기본 이미지 생성 기능을 사용', '시안 생성 때 Codex의 이미지 생성 도구가 켜져 있어야 함'));
  if (!installed.has('claude')) return;
  const user = await readJson(join(home, '.claude.json'));
  const project = await readJson(join(cwd, '.mcp.json'));
  const settings = await readJson(join(home, '.claude', 'settings.json'));
  const plugins = await readJson(join(home, '.claude', 'plugins', 'installed_plugins.json'));
  const connectors = Array.isArray(user?.claudeAiMcpEverConnected) ? user.claudeAiMcpEverConnected : [];
  const names = new Set([
    ...mcpNames(user), ...mcpNames(user?.projects?.[cwd]), ...mcpNames(project),
    ...Object.keys(settings?.enabledPlugins || {}), ...Object.keys(plugins?.plugins || {}), ...connectors,
  ]);
  const hits = [...names].filter(n => IMAGE_HINT.test(n));
  if (hits.some(n => /canva/i.test(n))) results.push(check(group, 'info', 'Canva는 원본 크기를 바로 주지 않음',
    'Canva 이미지 생성은 약 200px 썸네일만 돌려줍니다. 스킬은 IMAGE_TOOLS.md의 절차(디자인에 넣었다가 PNG로 내보내기)로 원본을 받습니다. 그때 만든 디자인은 Canva 계정에 남습니다.'));
  results.push(hits.length
    ? check(group, 'ok', `Claude Code 이미지 생성 후보: ${hits.join(', ')}`, '이름으로 추정한 결과이므로 실제로 이미지를 만들 수 있는지 한 번 확인하세요.')
    : check(group, 'warn', 'Claude Code에서 이미지 생성 MCP를 찾지 못함',
      'Claude Code에는 기본 이미지 생성이 없어서, 도구가 없으면 sian은 시작할 때 멈춥니다. 방금 연결한 커넥터는 Claude Code를 한 번 실행한 뒤에 보일 수 있습니다.',
      'claude.ai 설정 → 커넥터에서 Canva를 연결하세요(예시 제작에 쓴 도구). 다른 이미지 생성 MCP(claude mcp add …)도 됩니다.'));
}

async function checkTools(results, env) {
  const node = Number(process.versions.node.split('.')[0]);
  results.push(node >= 20
    ? check('환경', 'ok', `Node ${process.versions.node}`)
    : check('환경', 'fail', `Node ${process.versions.node}: 20 이상 필요`, '', 'https://nodejs.org 에서 최신 LTS 설치'));
  const agents = [];
  for (const cmd of ['codex', 'claude']) if (await which(cmd, env)) agents.push(cmd);
  results.push(agents.length
    ? check('환경', 'ok', `에이전트 명령 찾음: ${agents.join(', ')}`)
    : check('환경', 'info', 'codex·claude 명령이 PATH에 없음', '데스크톱 앱만 쓰면 괜찮습니다. Codex 클릭 편집기는 codex 명령이 필요합니다.'));
  const converters = [];
  // `convert` on Windows is a disk tool, not ImageMagick; sips exists only on macOS.
  const candidates = process.platform === 'win32' ? ['magick', 'ffmpeg'] : process.platform === 'darwin' ? ['sips', 'magick', 'convert', 'ffmpeg'] : ['magick', 'convert', 'ffmpeg'];
  for (const cmd of candidates) if (await which(cmd, env)) converters.push(cmd);
  results.push(converters.length
    ? check('비교 스크립트', 'ok', `PNG 외 형식 변환 가능 (${converters.join(', ')})`)
    : check('비교 스크립트', 'warn', 'JPEG·WebP 변환 도구 없음: PNG만 비교 가능', '', 'ImageMagick 또는 ffmpeg 설치, 또는 캡처를 PNG로 저장'));
  return agents;
}

async function checkEditor(runtimes, env, results) {
  const group = '클릭 편집기';
  const states = [...new Set([env.C2C_STATE, ...runtimes.map(r => join(r, '.local'))].filter(Boolean).map(p => resolve(p)))];
  let found = false;
  for (const state of states) {
    const config = await readJson(join(state, 'config.json'));
    const creds = await readJson(join(state, 'credentials.json'));
    if (!config?.port || !creds?.admin) continue;
    found = true;
    const origin = `http://127.0.0.1:${config.port}`;
    let health;
    try {
      const response = await fetch(`${origin}/admin/health`, { headers: { authorization: `Bearer ${creds.admin}` }, signal: AbortSignal.timeout(1500) });
      health = response.ok ? await response.json() : { error: (await response.json().catch(() => ({}))).error || response.status };
    } catch {
      results.push(check(group, 'info', `편집기 서버 꺼짐 (${origin})`, `대상: ${config.url || '-'}`, '필요할 때 sian에게 "클릭 편집기 연결해줘"라고 하세요.'));
      continue;
    }
    if (health.error) {
      results.push(check(group, 'warn', `편집기 서버가 응답했지만 점검을 지원하지 않음 (${origin})`, String(health.error), '최신 sian으로 서버를 다시 시작하세요.'));
      continue;
    }
    results.push(check(group, 'ok', `편집기 서버 실행 중 (${origin}, ${health.agentName})`, `대상: ${health.url}`));
    if (health.agent === 'claude') {
      if (health.waiting > 0) results.push(check(group, 'ok', 'Claude Code가 요청을 기다리는 중 (wait 실행 중)'));
      else results.push(check(group, health.pending ? 'warn' : 'info',
        health.pending ? `전달되지 않은 요청 ${health.pending}개가 쌓여 있음` : 'Claude Code의 wait가 꺼져 있음',
        '브라우저 요청을 받으려면 Claude Code에서 wait가 실행 중이어야 합니다.',
        'Claude Code에 "편집기 요청 확인해줘"라고 하세요.'));
    }
    try {
      const page = await fetch(health.url, { signal: AbortSignal.timeout(1500) });
      results.push(page.ok
        ? check(group, 'ok', '미리보기 화면 응답함', health.url)
        : check(group, 'warn', `미리보기 화면 응답 ${page.status}`, health.url, '미리보기 서버를 확인하세요.'));
    } catch {
      results.push(check(group, 'warn', '미리보기 화면에 연결할 수 없음', health.url, '미리보기(개발) 서버를 실행하세요.'));
    }
  }
  if (!found) results.push(check(group, 'info', '아직 편집기를 연결한 적 없음', '', '필요할 때 sian에게 "클릭 편집기 연결해줘"라고 하세요.'));
}

export async function runDoctor({ home = homedir(), cwd = process.cwd(), env = process.env } = {}) {
  const results = [];
  await checkTools(results, env);
  const installed = new Set();
  const runtimes = [];
  for (const [name, base] of [['codex', join(home, '.agents')], ['claude', join(home, '.claude')]]) {
    if (await exists(join(base, 'skills', SKILL, 'SKILL.md'))) installed.add(name);
    const runtime = await checkSkill(name, base, results);
    if (runtime) runtimes.push(runtime);
  }
  if (!installed.size) results.push(check('스킬', 'fail', 'sian이 어디에도 설치되지 않음', '', FIX_INSTALL));
  await checkImageTools(installed, home, cwd, results);
  await checkEditor([...new Set(runtimes)], env, results);
  return results;
}

const ICON = { ok: '✓', info: '·', warn: '!', fail: '✗' };

export function format(results) {
  const lines = [];
  let group;
  for (const r of results) {
    if (r.group !== group) { group = r.group; lines.push(`\n${group}`); }
    lines.push(`  ${ICON[r.status]} ${r.title}`);
    if (r.detail) lines.push(`      ${r.detail}`);
    if (r.fix && r.status !== 'ok') lines.push(`      → ${r.fix}`);
  }
  const count = s => results.filter(r => r.status === s).length;
  lines.push(`\n결과: 문제 ${count('fail')}개, 주의 ${count('warn')}개`);
  return lines.join('\n').trimStart();
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.includes('-h') || argv.includes('--help')) {
    console.log('Usage: npx github:kakio426/sian doctor [--json]\n\n설치된 스킬, 편집기 위치, 이미지 도구, 실행 중인 편집기를 점검합니다.\n종료 코드: 0 문제 없음(주의는 있을 수 있음), 1 문제 있음');
    return 0;
  }
  const unknown = argv.filter(a => a !== '--json');
  if (unknown.length) {
    console.error(`알 수 없는 옵션: ${unknown.join(' ')}`);
    return 1;
  }
  const results = await runDoctor();
  console.log(argv.includes('--json') ? JSON.stringify({ results }, null, 2) : format(results));
  return results.some(r => r.status === 'fail') ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
