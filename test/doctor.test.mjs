import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, runDoctor } from '../doctor.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

async function sandbox(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'sian-doctor-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const home = join(dir, 'home'), cwd = join(dir, 'project');
  await mkdir(home, { recursive: true });
  await mkdir(cwd, { recursive: true });
  const env = { PATH: '' };
  const install = (...args) => {
    const r = spawnSync(process.execPath, [join(root, 'install-skill.mjs'), ...args], { env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  const doctor = () => runDoctor({ home, cwd, env });
  return { dir, home, cwd, env, install, doctor };
}

const find = (results, pattern) => results.find(r => pattern.test(r.title));

test('nothing installed is a failure with an install hint', async (t) => {
  const s = await sandbox(t);
  const results = await s.doctor();
  const missing = find(results, /어디에도 설치되지 않음/);
  assert.equal(missing.status, 'fail');
  assert.match(missing.fix, /npx github:kakio426\/sian/);
  assert.equal(find(results, /변환 도구 없음/).status, 'warn');
  assert.match(format(results), /결과: 문제 1개/);
});

test('a fresh install for both agents passes and flags missing image MCP for Claude', async (t) => {
  const s = await sandbox(t);
  s.install();
  const results = await s.doctor();
  assert.ok(!results.some(r => r.status === 'fail'), format(results));
  assert.equal(results.filter(r => /^설치됨/.test(r.title) && r.status === 'ok').length, 2);
  assert.equal(find(results, /이미지 생성 MCP를 찾지 못함/).status, 'warn');
  assert.equal(find(results, /편집기를 연결한 적 없음/).status, 'info');
});

test('image MCP candidates come from user, project, plugin and connector lists', async (t) => {
  const s = await sandbox(t);
  s.install('--target', 'claude');
  await writeFile(join(s.home, '.claude.json'), JSON.stringify({ mcpServers: { 'my-flux': {} }, claudeAiMcpEverConnected: ['claude.ai Canva', 'claude.ai Gmail'], projects: { [s.cwd]: { mcpServers: { notes: {} } } } }));
  await writeFile(join(s.cwd, '.mcp.json'), JSON.stringify({ mcpServers: { 'gpt-image-server': {} } }));
  const hit = find(await s.doctor(), /이미지 생성 후보/);
  assert.equal(hit.status, 'ok');
  for (const name of ['my-flux', 'claude.ai Canva', 'gpt-image-server']) assert.ok(hit.title.includes(name), name);
  assert.ok(!hit.title.includes('Gmail'));
});

test('outdated, damaged and relocated installs are reported', async (t) => {
  const s = await sandbox(t);
  s.install('--target', 'codex');
  const skill = join(s.home, '.agents', 'skills', 'sian');
  await writeFile(join(skill, 'SKILL.md'), 'old version');
  assert.equal(find(await s.doctor(), /다른 버전/).status, 'warn');
  await writeFile(join(skill, 'LOCATION.md'), '# Local runtime\n\nRepository: /nowhere/sian\n');
  assert.equal(find(await s.doctor(), /편집기 파일을 찾을 수 없음/).status, 'fail');
  await rm(join(skill, 'compare.mjs'));
  assert.equal(find(await s.doctor(), /설치 파일 일부가 없음/).status, 'fail');
});

test('a running Claude-mode editor reports wait state, pending requests and the preview', async (t) => {
  const s = await sandbox(t);
  s.install('--target', 'claude');
  const socket = createServer(); socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise(r => socket.close(r));
  const state = join(s.dir, 'state');
  const env = { ...s.env, C2C_STATE: state };
  const child = spawn(process.execPath, ['server.mjs', '--agent', 'claude', '--project', s.cwd, '--preview-root', s.cwd, '--url', 'http://127.0.0.1:9/', '--port', String(port), '--state', state], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } });
  await Promise.race([once(child.stdout, 'data'), new Promise((_, reject) => setTimeout(() => reject(Error('server timeout')), 5000).unref())]);

  let results = await runDoctor({ home: s.home, cwd: s.cwd, env });
  assert.equal(find(results, /편집기 서버 실행 중/).status, 'ok');
  assert.equal(find(results, /wait가 꺼져 있음/).status, 'info');
  assert.equal(find(results, /미리보기 화면에 연결할 수 없음/).status, 'warn');

  const creds = JSON.parse(await readFile(join(state, 'credentials.json'), 'utf8'));
  const created = await fetch(`http://127.0.0.1:${port}/api/jobs`, {
    method: 'POST',
    headers: { origin: 'http://127.0.0.1:9', authorization: `Bearer ${creds.browser}`, 'content-type': 'application/json' },
    body: JSON.stringify({ pageUrl: 'http://127.0.0.1:9/', prompt: '', selection: { selector: 'main' } }),
  });
  assert.equal(created.status, 200);
  await new Promise(r => setTimeout(r, 100));
  results = await runDoctor({ home: s.home, cwd: s.cwd, env });
  assert.equal(find(results, /전달되지 않은 요청 1개/).status, 'warn');

  const waiter = spawn(process.execPath, [join(root, 'cli.mjs'), 'wait', '--timeout', '30'], { env: { ...process.env, C2C_STATE: state } });
  t.after(() => waiter.kill());
  await once(waiter, 'exit');
  const waiter2 = spawn(process.execPath, [join(root, 'cli.mjs'), 'wait', '--timeout', '30'], { env: { ...process.env, C2C_STATE: state } });
  t.after(() => { if (waiter2.exitCode === null) waiter2.kill(); });
  await new Promise(r => setTimeout(r, 400));
  results = await runDoctor({ home: s.home, cwd: s.cwd, env });
  assert.equal(find(results, /요청을 기다리는 중/).status, 'ok');
});

test('doctor runs through the npx bin entry with --json and exit codes', async (t) => {
  const s = await sandbox(t);
  const run = (...args) => spawnSync(process.execPath, [join(root, 'install-skill.mjs'), 'doctor', ...args], { cwd: s.cwd, env: { ...process.env, HOME: s.home, USERPROFILE: s.home }, encoding: 'utf8' });
  const bare = run('--json');
  assert.equal(bare.status, 1);
  assert.ok(JSON.parse(bare.stdout).results.some(r => r.status === 'fail'));
  s.install();
  assert.equal(run().status, 0);
  assert.equal(run('--bogus').status, 1);
});

test('an English install is recognised as up to date', async (t) => {
  const s = await sandbox(t);
  s.install('--lang', 'en');
  const results = await s.doctor();
  assert.equal(results.filter(r => /^설치됨/.test(r.title) && r.status === 'ok').length, 2, format(results));
});
