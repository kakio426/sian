#!/usr/bin/env node
// Install the sian skill for Codex (~/.agents/skills) and/or Claude Code (~/.claude/skills).
// Works from a git clone (`node install-skill.mjs`) or straight from GitHub (`npx github:kakio426/sian`).
// npx runs from a throwaway npm cache, so the click-editor runtime is then copied to ~/.sian/runtime.
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENERATED_FILES as GENERATED, LANGS, localizedSource, RUNTIME_FILES, SKILL, SKILL_FILES as FILES } from './manifest.mjs';

// `npx github:kakio426/sian doctor` checks an existing install instead of installing.
if (process.argv[2] === 'doctor') {
  const { main } = await import('./doctor.mjs');
  process.exit(await main(process.argv.slice(3)));
}

const usage = `Usage: npx github:kakio426/sian [options]   (or: node install-skill.mjs [options])
       npx github:kakio426/sian doctor [--json]   check the install, tools and editor

  --target codex|claude|all  where to install the skill (default all)
  --profile PATH             add team/project rules as PROFILE.md
  --runtime DIR              copy the click-editor runtime here (default ~/.sian/runtime when run via npx)
  --lang ko|en               language of the skill instructions (default: keep the installed one, else from LANG)`;
function fail(message) {
  console.error(`${message}\n${usage}`);
  process.exit(1);
}

function parse(argv) {
  const opts = { target: 'all', profile: undefined, runtime: undefined, lang: undefined };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('--')) fail(`${arg} needs a value`);
      return next;
    };
    if (arg === '--target') opts.target = value();
    else if (arg.startsWith('--target=')) opts.target = arg.slice('--target='.length);
    else if (arg === '--profile') opts.profile = value();
    else if (arg.startsWith('--profile=')) opts.profile = arg.slice('--profile='.length);
    else if (arg === '--runtime') opts.runtime = value();
    else if (arg.startsWith('--runtime=')) opts.runtime = arg.slice('--runtime='.length);
    else if (arg === '--lang') opts.lang = value();
    else if (arg.startsWith('--lang=')) opts.lang = arg.slice('--lang='.length);
    else if (arg === '-h' || arg === '--help') {
      console.log(usage);
      process.exit(0);
    } else fail(`Unknown argument: ${arg}`);
  }
  if (!['codex', 'claude', 'all'].includes(opts.target)) fail(`Unknown target: ${opts.target}`);
  if (opts.lang !== undefined && !LANGS.includes(opts.lang)) fail(`Unknown language: ${opts.lang}`);
  return opts;
}

async function readOptional(path) {
  try {
    return await readFile(path);
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

// Keep the language of an existing install; otherwise follow the system locale (Korean locale -> ko, anything else -> en).
function pickLang(requested, previousLocation) {
  if (requested) return requested;
  if (previousLocation !== undefined) {
    const kept = previousLocation.toString().match(/^Language: (\w+)$/m)?.[1];
    // Installs made before languages existed were Korean.
    return LANGS.includes(kept) ? kept : 'ko';
  }
  let locale = process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || process.env.LANGUAGE || '';
  if (!locale && process.platform === 'darwin') {
    // GUI-launched shells on macOS often have no LANG; the system language list is the next best signal.
    const r = spawnSync('defaults', ['read', '-g', 'AppleLanguages'], { encoding: 'utf8' });
    locale = (r.stdout || '').match(/[a-z]{2}(?:-[A-Za-z]+)?/)?.[0] || '';
  }
  return /^ko/i.test(locale) ? 'ko' : 'en';
}

async function installTo(base, root, profile, requestedLang) {
  const target = join(base, 'skills', SKILL);
  const backupRoot = join(base, 'skill-backups');
  const previous = {};
  for (const file of [...FILES, ...GENERATED]) {
    const content = await readOptional(join(target, file));
    if (content !== undefined) previous[file] = content;
  }
  let backup;
  if (Object.keys(previous).length) {
    await mkdir(backupRoot, { recursive: true });
    backup = await mkdtemp(join(backupRoot, `${SKILL}-`));
    for (const [file, content] of Object.entries(previous)) await writeFile(join(backup, file), content);
  }

  const lang = pickLang(requestedLang, previous['LOCATION.md']);
  await mkdir(target, { recursive: true });
  for (const file of FILES) await copyFile(join(root, localizedSource(file, lang)), join(target, file));
  await writeFile(join(target, 'LOCATION.md'), `# Local runtime\n\nRepository: ${root}\nCLI: ${join(root, 'cli.mjs')}\nLanguage: ${lang}\n`);
  // A new --profile replaces the old one; otherwise an existing profile is kept across updates.
  const nextProfile = profile ?? previous['PROFILE.md'];
  if (nextProfile !== undefined) await writeFile(join(target, 'PROFILE.md'), nextProfile);
  return { target, backup, profile: nextProfile !== undefined, lang };
}

// True when this file runs from npm's npx cache, which npm may delete at any time.
function isEphemeral(dir) {
  const cache = process.env.npm_config_cache;
  return dir.split(sep).includes('_npx') || Boolean(cache && dir.startsWith(resolve(cache) + sep));
}

// Copy the runtime next to its editor state (.local is never touched), so LOCATION.md stays valid.
async function copyRuntime(from, to) {
  for (const file of RUNTIME_FILES) {
    await mkdir(dirname(join(to, file)), { recursive: true });
    await copyFile(join(from, file), join(to, file));
  }
  const pkg = JSON.parse(await readFile(join(from, 'package.json'), 'utf8'));
  await writeFile(join(to, '.sian-runtime.json'), JSON.stringify({ version: pkg.version, installedAt: new Date().toISOString() }, null, 2) + '\n');
}

const opts = parse(process.argv.slice(2));
const source = dirname(fileURLToPath(import.meta.url));
const runtimeDir = opts.runtime ? resolve(opts.runtime) : isEphemeral(source) ? join(homedir(), '.sian', 'runtime') : undefined;
if (runtimeDir && runtimeDir !== source) {
  await copyRuntime(source, runtimeDir);
  console.log(`Copied click-editor runtime: ${runtimeDir}`);
}
const root = runtimeDir ?? source;
const profile = opts.profile === undefined ? undefined : await readFile(resolve(opts.profile));
const bases = { codex: join(homedir(), '.agents'), claude: join(homedir(), '.claude') };
const targets = opts.target === 'all' ? ['codex', 'claude'] : [opts.target];

const langs = new Set();
for (const name of targets) {
  const result = await installTo(bases[name], root, profile, opts.lang);
  const run = name === 'codex' ? `$${SKILL}` : `/${SKILL}`;
  console.log(`Installed ${SKILL} for ${name === 'codex' ? 'Codex' : 'Claude Code'}: ${result.target} (run with ${run}, instructions: ${result.lang})`);
  langs.add(result.lang);
  if (result.profile) console.log(`  profile: ${join(result.target, 'PROFILE.md')}`);
  if (result.backup) console.log(`  backed up prior files: ${result.backup}`);
}
console.log(langs.has('ko') && langs.size === 1
  ? `\n시작: Codex는 $${SKILL}, Claude Code는 /${SKILL} 뒤에 원하는 수정을 적으세요. 예) /${SKILL} 이 화면 개선해줘`
  : `\nStart: type $${SKILL} in Codex or /${SKILL} in Claude Code, then what you want. e.g. /${SKILL} improve this screen`);
console.log('업데이트: 같은 설치 명령을 다시 실행하세요. 설치 프로필(PROFILE.md)은 유지됩니다.');
console.log(`점검: 이미지 생성 도구·편집기 상태는 ${runtimeDir || isEphemeral(source) ? 'npx github:kakio426/sian doctor' : `node ${join(root, 'install-skill.mjs')} doctor`}로 확인합니다.`);
