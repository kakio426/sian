#!/usr/bin/env node
// Install the sian skill for Codex (~/.agents/skills) and/or Claude Code (~/.claude/skills).
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const usage = 'Usage: node install-skill.mjs [--target codex|claude|all] [--profile PATH]';
const SKILL = 'sian';
const FILES = ['SKILL.md', 'BASE_PROMPT.md', 'RUNNER.md', 'README.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json', 'compare.mjs'];
const GENERATED = ['LOCATION.md', 'PROFILE.md'];

function fail(message) {
  console.error(`${message}\n${usage}`);
  process.exit(1);
}

function parse(argv) {
  const opts = { target: 'all', profile: undefined };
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

const opts = parse(process.argv.slice(2));
const root = dirname(fileURLToPath(import.meta.url));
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
