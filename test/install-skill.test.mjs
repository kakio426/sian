import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const source = fileURLToPath(new URL('../', import.meta.url));
const files = ['SKILL.md', 'BASE_PROMPT.md', 'RUNNER.md', 'README.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json', 'compare.mjs', 'fit.mjs', 'ds.mjs', 'IMAGE_TOOLS.md'];

const enFiles = ['SKILL.en.md', 'BASE_PROMPT.en.md', 'IMAGE_TOOLS.en.md', 'README.en.md'];

async function setup(t, extraEnv = { LANG: 'ko_KR.UTF-8' }) {
  const workspace = await realpath(await mkdtemp(join(tmpdir(), 'sian installer ')));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const root = join(workspace, 'repo with spaces');
  const home = join(workspace, 'new user');
  await mkdir(root, { recursive: true });
  for (const file of [...files, ...enFiles, 'install-skill.mjs', 'manifest.mjs', 'doctor.mjs', 'cli.mjs']) await cp(join(source, file), join(root, file));
  const run = (...args) => spawnSync(process.execPath, [join(root, 'install-skill.mjs'), ...args], {
    cwd: workspace,
    env: { ...process.env, LC_ALL: '', LC_MESSAGES: '', LANGUAGE: '', ...extraEnv, HOME: home, USERPROFILE: home },
    encoding: 'utf8',
  });
  const ok = (...args) => {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return result;
  };
  return {
    workspace, root, run, ok,
    codex: join(home, '.agents', 'skills', 'sian'),
    claude: join(home, '.claude', 'skills', 'sian'),
    codexBackups: join(home, '.agents', 'skill-backups'),
  };
}

test('installs sian for both Codex and Claude Code by default', async (t) => {
  const s = await setup(t);
  const result = s.ok();
  assert.match(result.stdout, /\$sian/);
  assert.match(result.stdout, /\/sian/);
  for (const target of [s.codex, s.claude]) {
    for (const file of files) assert.deepEqual(await readFile(join(target, file)), await readFile(join(s.root, file)));
    const location = await readFile(join(target, 'LOCATION.md'), 'utf8');
    assert.ok(location.includes(`Repository: ${s.root}\n`));
    assert.ok(location.includes(`CLI: ${join(s.root, 'cli.mjs')}\n`));
    assert.ok(!(await readdir(target)).includes('PROFILE.md'));
  }
});

test('--target limits the install and rejects unknown targets', async (t) => {
  const s = await setup(t);
  s.ok('--target', 'claude');
  assert.ok((await readdir(s.claude)).includes('SKILL.md'));
  await assert.rejects(readdir(s.codex));
  assert.notEqual(s.run('--target', 'vscode').status, 0);
  assert.notEqual(s.run('extra').status, 0);
});

test('backs up prior files and keeps an installed profile across updates', async (t) => {
  const s = await setup(t);
  const profile = join(s.workspace, 'team profile.md');
  await writeFile(profile, '# Team rules');
  s.ok('--target=codex', `--profile=${profile}`);
  assert.equal(await readFile(join(s.codex, 'PROFILE.md'), 'utf8'), '# Team rules');

  await writeFile(join(s.codex, 'SKILL.md'), 'Existing local skill');
  s.ok('--target', 'codex');
  const [backup] = await readdir(s.codexBackups);
  assert.equal(await readFile(join(s.codexBackups, backup, 'SKILL.md'), 'utf8'), 'Existing local skill');
  assert.deepEqual(await readFile(join(s.codex, 'SKILL.md')), await readFile(join(s.root, 'SKILL.md')));
  assert.equal(await readFile(join(s.codex, 'PROFILE.md'), 'utf8'), '# Team rules');
});

test('the public skill is named sian and carries no private product names', async () => {
  const skill = await readFile(join(source, 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: sian\n/);
  for (const mode of ['장면 이미지형', '분리 자산형', 'UI 중심형', 'PROFILE.md']) assert.ok(skill.includes(mode), mode);
  for (const file of files) {
    const text = await readFile(join(source, file), 'utf8');
    assert.ok(!/[가-힣]\uBAAC/.test(text), `${file} mentions a private product`);
  }
});

const { RUNTIME_FILES: runtimeFiles } = await import('../manifest.mjs');

async function copyPackage(dir) {
  for (const file of runtimeFiles) {
    await mkdir(join(dir, file, '..'), { recursive: true });
    await cp(join(source, file), join(dir, file));
  }
}

test('runtime file list matches what npm packs', () => {
  // npm is npm.cmd on Windows, which needs a shell to start.
  const result = spawnSync('npm', ['pack', '--dry-run', '--json'], { cwd: source, encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(result.status, 0, result.stderr);
  const packed = JSON.parse(result.stdout)[0].files.map(f => f.path).sort();
  assert.deepEqual(packed, [...runtimeFiles].sort());
});

test('running from an npx cache copies the runtime to ~/.sian/runtime and keeps editor state', async (t) => {
  const workspace = await realpath(await mkdtemp(join(tmpdir(), 'sian npx ')));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const home = join(workspace, 'home');
  const cached = join(workspace, '.npm', '_npx', 'abc123', 'node_modules', 'sian');
  await copyPackage(cached);
  const runtime = join(home, '.sian', 'runtime');
  await mkdir(join(runtime, '.local'), { recursive: true });
  await writeFile(join(runtime, '.local', 'jobs.json'), '[]');

  const result = spawnSync(process.execPath, [join(cached, 'install-skill.mjs'), '--target', 'claude'], {
    cwd: workspace, env: { ...process.env, HOME: home, USERPROFILE: home, npm_config_cache: '' }, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Copied click-editor runtime/);
  for (const file of runtimeFiles) assert.deepEqual(await readFile(join(runtime, file)), await readFile(join(cached, file)), file);
  assert.equal(await readFile(join(runtime, '.local', 'jobs.json'), 'utf8'), '[]');
  const location = await readFile(join(home, '.claude', 'skills', 'sian', 'LOCATION.md'), 'utf8');
  assert.ok(location.includes(`Repository: ${runtime}\n`));
  const help = spawnSync(process.execPath, [join(runtime, 'compare.mjs'), '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
});

test('a git clone install points at the clone unless --runtime is given', async (t) => {
  const s = await setup(t);
  s.ok('--target', 'codex');
  assert.ok((await readFile(join(s.codex, 'LOCATION.md'), 'utf8')).includes(`Repository: ${s.root}\n`));
  await copyPackage(s.root);
  const runtime = join(s.workspace, 'custom runtime');
  s.ok('--target', 'codex', '--runtime', runtime);
  assert.ok((await readFile(join(s.codex, 'LOCATION.md'), 'utf8')).includes(`Repository: ${runtime}\n`));
  assert.ok((await readdir(runtime)).includes('server.mjs'));
});

test('Claude Code plugin and marketplace manifests stay in step with the package', async () => {
  const pkg = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
  const plugin = JSON.parse(await readFile(join(source, '.claude-plugin', 'plugin.json'), 'utf8'));
  const market = JSON.parse(await readFile(join(source, '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.equal(plugin.name, 'sian');
  assert.equal(plugin.version, pkg.version, 'bump .claude-plugin/plugin.json version with package.json');
  assert.deepEqual(market.plugins.map(p => [p.name, p.source]), [['sian', './']]);
  const skill = await readFile(join(source, 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: sian\n/);
  await readFile(join(source, plugin.icon));
});

test('--lang en installs the English instructions and later updates keep that language', async (t) => {
  const s = await setup(t);
  s.ok('--lang', 'en');
  for (const target of [s.codex, s.claude]) {
    assert.deepEqual(await readFile(join(target, 'SKILL.md')), await readFile(join(s.root, 'SKILL.en.md')));
    assert.deepEqual(await readFile(join(target, 'BASE_PROMPT.md')), await readFile(join(s.root, 'BASE_PROMPT.en.md')));
    assert.deepEqual(await readFile(join(target, 'IMAGE_TOOLS.md')), await readFile(join(s.root, 'IMAGE_TOOLS.en.md')));
    assert.deepEqual(await readFile(join(target, 'RUNNER.md')), await readFile(join(s.root, 'RUNNER.md')));
    assert.match(await readFile(join(target, 'LOCATION.md'), 'utf8'), /^Language: en$/m);
  }
  const again = s.ok('--target', 'claude');
  assert.match(again.stdout, /instructions: en/);
  assert.deepEqual(await readFile(join(s.claude, 'SKILL.md')), await readFile(join(s.root, 'SKILL.en.md')));
  assert.notEqual(s.run('--lang', 'fr').status, 0);
});

test('language defaults: Korean locale gives ko, others give en, old installs stay Korean', async (t) => {
  const ko = await setup(t, { LANG: 'ko_KR.UTF-8' });
  ko.ok('--target', 'codex');
  assert.match(await readFile(join(ko.codex, 'LOCATION.md'), 'utf8'), /^Language: ko$/m);
  const en = await setup(t, { LANG: 'en_US.UTF-8' });
  en.ok('--target', 'codex');
  assert.match(await readFile(join(en.codex, 'LOCATION.md'), 'utf8'), /^Language: en$/m);
  // an install made before languages existed has no Language line: keep Korean even on an English locale
  await writeFile(join(en.codex, 'LOCATION.md'), '# Local runtime\n\nRepository: /old\nCLI: /old/cli.mjs\n');
  en.ok('--target', 'codex');
  assert.match(await readFile(join(en.codex, 'LOCATION.md'), 'utf8'), /^Language: ko$/m);
  assert.deepEqual(await readFile(join(en.codex, 'SKILL.md')), await readFile(join(en.root, 'SKILL.md')));
});

test('English instructions keep the structure and commands of the Korean ones', async () => {
  for (const [ko, en] of [['SKILL.md', 'SKILL.en.md'], ['BASE_PROMPT.md', 'BASE_PROMPT.en.md'], ['IMAGE_TOOLS.md', 'IMAGE_TOOLS.en.md']]) {
    const [k, e] = await Promise.all([readFile(join(source, ko), 'utf8'), readFile(join(source, en), 'utf8')]);
    const headings = text => text.split('\n').filter(l => /^#{1,3} /.test(l)).map(l => l.match(/^#+/)[0]);
    assert.deepEqual(headings(e), headings(k), `${en} heading structure`);
    const code = text => new Set([...text.matchAll(/`([^`\n]+)`/g)].map(m => m[1]).filter(x => /^[\x00-\x7F]+$/.test(x)));
    const missing = [...code(k)].filter(x => !code(e).has(x));
    assert.deepEqual(missing, [], `${en} lost commands or names`);
  }
  assert.match(await readFile(join(source, 'SKILL.en.md'), 'utf8'), /^---\nname: sian\n/);
});

test('the plugin ships the English skill folder and it is up to date', async () => {
  const { stalePluginFiles } = await import('../tools/build-plugin-skill.mjs');
  assert.deepEqual(await stalePluginFiles(), [], 'run: node tools/build-plugin-skill.mjs');
  const plugin = JSON.parse(await readFile(join(source, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.deepEqual(plugin.skills, ['./skills/sian']);
});
