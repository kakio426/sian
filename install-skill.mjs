#!/usr/bin/env node
// Install the sian skill for Codex (~/.agents/skills) and/or Claude Code (~/.claude/skills).
// Works from a git clone (`node install-skill.mjs`) or straight from GitHub (`npx github:kakio426/sian`).
// npx runs from a throwaway npm cache, so the click-editor runtime is then copied to ~/.sian/runtime.
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const usage = `Usage: npx github:kakio426/sian [options]   (or: node install-skill.mjs [options])

  --target codex|claude|all  where to install the skill (default all)
  --profile PATH             add team/project rules as PROFILE.md
  --runtime DIR              copy the click-editor runtime here (default ~/.sian/runtime when run via npx)`;
const SKILL = 'sian';
const FILES = ['SKILL.md', 'BASE_PROMPT.md', 'RUNNER.md', 'README.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json', 'compare.mjs'];
const GENERATED = ['LOCATION.md', 'PROFILE.md'];
// Everything the click editor and skill need at run time (tests excluded). Mirrors package.json "files".
export const RUNTIME_FILES = [
  'package.json', 'LICENSE', 'README.md', 'AGENTS.md', 'DESIGN.md', 'VERIFICATION.md',
  'SKILL.md', 'BASE_PROMPT.md', 'RUNNER.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json',
  'cli.mjs', 'commands.mjs', 'compare.mjs', 'install-skill.mjs', 'overlay.js', 'quality.mjs', 'server.mjs', 'store.mjs',
  'student-screen-review.mjs', 'examples/PROFILE.example.md',
];

function fail(message) {
  console.error(`${message}\n${usage}`);
  process.exit(1);
}

function parse(argv) {
  const opts = { target: 'all', profile: undefined, runtime: undefined };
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
    else if (arg === '-h' || arg === '--help') {
      console.log(usage);
      process.exit(0);
    } else fail(`Unknown argument: ${arg}`);
  }
  if (!['codex', 'claude', 'all'].includes(opts.target)) fail(`Unknown target: ${opts.target}`);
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

async function installTo(base, root, profile) {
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

  await mkdir(target, { recursive: true });
  for (const file of FILES) await copyFile(join(root, file), join(target, file));
  await writeFile(join(target, 'LOCATION.md'), `# Local runtime\n\nRepository: ${root}\nCLI: ${join(root, 'cli.mjs')}\n`);
  // A new --profile replaces the old one; otherwise an existing profile is kept across updates.
  const nextProfile = profile ?? previous['PROFILE.md'];
  if (nextProfile !== undefined) await writeFile(join(target, 'PROFILE.md'), nextProfile);
  return { target, backup, profile: nextProfile !== undefined };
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

for (const name of targets) {
  const result = await installTo(bases[name], root, profile);
  const run = name === 'codex' ? `$${SKILL}` : `/${SKILL}`;
  console.log(`Installed ${SKILL} for ${name === 'codex' ? 'Codex' : 'Claude Code'}: ${result.target} (run with ${run})`);
  if (result.profile) console.log(`  profile: ${join(result.target, 'PROFILE.md')}`);
  if (result.backup) console.log(`  backed up prior files: ${result.backup}`);
}
console.log(`\n시작: Codex는 $${SKILL}, Claude Code는 /${SKILL} 뒤에 원하는 수정을 적으세요. 예) /${SKILL} 이 화면 개선해줘`);
console.log('업데이트: 같은 설치 명령을 다시 실행하세요. 설치 프로필(PROFILE.md)은 유지됩니다.');
