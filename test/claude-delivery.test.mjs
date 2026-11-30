import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pageOrigin = 'http://127.0.0.1:18771';

async function freePort() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise(r => socket.close(r));
  return port;
}

async function startServer(t, extra = []) {
  const dir = await mkdtemp(join(tmpdir(), 'sian-claude-'));
  const project = join(dir, 'project'), state = join(dir, 'state');
  await mkdir(project);
  const port = await freePort();
  const child = spawn(process.execPath, ['server.mjs', '--project', project, '--preview-root', project, '--url', `${pageOrigin}/`, '--port', String(port), '--state', state, ...extra], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => {
    if (child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    await rm(dir, { recursive: true, force: true });
  });
  return { dir, state, port, child };
}

async function ready(child) {
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => { throw Error('server exited'); }),
    new Promise((_, reject) => setTimeout(() => reject(Error('server timeout')), 5000).unref()),
  ]);
}

function cli(state, ...args) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [join(root, 'cli.mjs'), ...args], { env: { ...process.env, C2C_STATE: state } });
    let stdout = '', stderr = '';
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('exit', code => resolve({ code, stdout, stderr }));
  });
}

test('codex mode still requires a thread; claude mode does not', async (t) => {
  const codex = await startServer(t);
  const [code] = await once(codex.child, 'exit');
  assert.notEqual(code, 0);
  const claude = await startServer(t, ['--agent', 'claude']);
  await ready(claude.child);
});

test('claude mode hands a browser request to a waiting cli and hides it from the page', async (t) => {
  const { state, port, child } = await startServer(t, ['--agent', 'claude']);
  await ready(child);
  const creds = JSON.parse(await readFile(join(state, 'credentials.json'), 'utf8'));
  const api = (path, init = {}) => fetch(`http://127.0.0.1:${port}${path}`, {
    ...init,
    headers: { origin: pageOrigin, authorization: `Bearer ${creds.browser}`, 'content-type': 'application/json', ...init.headers },
  });

  // Start waiting before any request exists, then submit from the "browser".
  const waiting = cli(state, 'wait', '--timeout', '20');
  await new Promise(r => setTimeout(r, 300));
  const created = await api('/api/jobs', { method: 'POST', body: JSON.stringify({ pageUrl: `${pageOrigin}/`, prompt: '제목을 더 크게', selection: { selector: 'h1', text: '제목' } }) });
  assert.equal(created.status, 200, await created.clone().text());
  const job = await created.json();

  const result = await waiting;
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.stdout.includes(job.id));
  assert.match(result.stdout, /RUNNER\.md/);
  assert.match(result.stdout, /wait`를 백그라운드로 다시 실행/);

  const stateResponse = await (await api('/api/state')).json();
  assert.equal(stateResponse.agentName, 'Claude Code');
  const pageJob = stateResponse.jobs.find(j => j.id === job.id);
  assert.equal(pageJob.pendingDelivery, undefined);
  assert.ok(pageJob.dispatchedAt);
  assert.match(pageJob.label, /Claude Code/);

  // Delivered once: a second wait times out instead of getting the same job again.
  const again = await cli(state, 'wait', '--timeout', '1');
  assert.equal(again.code, 3);
});

test('a request cancelled before pickup is never delivered', async (t) => {
  const { state, port, child } = await startServer(t, ['--agent', 'claude']);
  await ready(child);
  const creds = JSON.parse(await readFile(join(state, 'credentials.json'), 'utf8'));
  const api = (path, body) => fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST', body: JSON.stringify(body),
    headers: { origin: pageOrigin, authorization: `Bearer ${creds.browser}`, 'content-type': 'application/json' },
  });
  const job = await (await api('/api/jobs', { pageUrl: `${pageOrigin}/`, prompt: '', selection: { selector: 'main' } })).json();
  assert.equal((await api(`/api/jobs/${job.id}/cancel`, {})).status, 200);
  const result = await cli(state, 'wait', '--timeout', '1');
  assert.equal(result.code, 3);
});

test('wait refuses to run against a codex-mode editor', async (t) => {
  const { state, child } = await startServer(t, ['--thread', 'unused']);
  await ready(child);
  const result = spawnSync(process.execPath, [join(root, 'cli.mjs'), 'wait', '--timeout', '1'], { env: { ...process.env, C2C_STATE: state }, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--agent claude/);
});

test('inject works without a preview folder and prints a same-origin snippet and bookmarklet', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sian-inject-'));
  const project = join(dir, 'project'), state = join(dir, 'state');
  await mkdir(project);
  const port = await freePort();
  const child = spawn(process.execPath, ['server.mjs', '--agent', 'claude', '--project', project, '--url', `${pageOrigin}/app/`, '--port', String(port), '--state', state], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } await rm(dir, { recursive: true, force: true }); });
  await ready(child);
  const creds = JSON.parse(await readFile(join(state, 'credentials.json'), 'utf8'));
  const result = await cli(state, 'inject', '--json');
  assert.equal(result.code, 0, result.stderr);
  const out = JSON.parse(result.stdout);
  assert.equal(out.url, `${pageOrigin}/app/`);
  assert.ok(out.snippet.includes(`http://127.0.0.1:${port}/overlay.js#${creds.browser}`));
  assert.ok(out.snippet.includes('concept-loop-editor'), 'guards against attaching twice');
  assert.ok(!out.snippet.includes(creds.admin), 'never exposes the admin token');
  assert.ok(out.bookmarklet.startsWith('javascript:'));
  assert.equal(decodeURIComponent(out.bookmarklet.slice('javascript:'.length)), out.snippet);
  const overlay = await fetch(`http://127.0.0.1:${port}/overlay.js`);
  assert.equal(overlay.status, 200);
});
