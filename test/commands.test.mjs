import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {callbackPrefix, shellQuote, winQuote} from '../commands.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('callback preserves custom state paths with spaces, quotes and shell syntax', {skip: process.platform === 'win32' && 'POSIX shell only'}, () => {
  const state = "/tmp/owner's state/$literal";
  const result = execFileSync('/bin/sh', ['-c', `C2C_STATE=${shellQuote(state)} node -e 'process.stdout.write(process.env.C2C_STATE)'`], {encoding: 'utf8'});
  assert.equal(result, state);
  assert.ok(callbackPrefix(state, '/tmp/my tool/cli.mjs', 'darwin').endsWith("node '/tmp/my tool/cli.mjs'"));
});

test('on Windows the callback passes --state in double quotes, which PowerShell, cmd and Git Bash all accept', () => {
  const prefix = callbackPrefix('C:\\Users\\Kim Ha\\state', 'C:\\Program Files\\sian\\cli.mjs', 'win32');
  assert.equal(prefix, 'node "C:\\Program Files\\sian\\cli.mjs" --state "C:\\Users\\Kim Ha\\state"');
  assert.ok(!prefix.includes('C2C_STATE='));
  assert.equal(winQuote('a"b'), '"a\\"b"');
});

test('cli.mjs reads its state folder from --state as well as C2C_STATE', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sian state '));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await writeFile(join(dir, 'config.json'), JSON.stringify({port: 9, agent: 'codex'}));
  await writeFile(join(dir, 'credentials.json'), JSON.stringify({browser: 'b', admin: 'a'}));
  // `wait` refuses codex mode after reading config.json: proves the folder was found without C2C_STATE.
  const env = {...process.env}; delete env.C2C_STATE;
  const r = spawnSync(process.execPath, [join(root, 'cli.mjs'), '--state', dir, 'wait', '--timeout', '1'], {encoding: 'utf8', env});
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /--agent claude/);
  assert.ok(JSON.parse(await readFile(join(dir, 'config.json'), 'utf8')).port === 9);
});
