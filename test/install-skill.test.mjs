import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const source = fileURLToPath(new URL('../', import.meta.url));
const files = ['SKILL.md', 'BASE_PROMPT.md', 'RUNNER.md', 'README.md', 'QUALITY.md', 'STUDENT_SCREEN_REVIEW.md', 'review.example.json', 'compare.mjs'];

async function setup(t) {
  const workspace = await realpath(await mkdtemp(join(tmpdir(), 'sian installer ')));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const root = join(workspace, 'repo with spaces');
  const home = join(workspace, 'new user');
  await mkdir(root, { recursive: true });
  for (const file of [...files, 'install-skill.mjs', 'cli.mjs']) await cp(join(source, file), join(root, file));
  const run = (...args) => spawnSync(process.execPath, [join(root, 'install-skill.mjs'), ...args], {
    cwd: workspace,
    env: { ...process.env, HOME: home, USERPROFILE: home },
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
