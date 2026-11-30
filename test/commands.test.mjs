import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {callbackPrefix,shellQuote} from '../commands.mjs';
test('callback preserves custom state paths with spaces, quotes and shell syntax',()=>{
  const state="/tmp/owner's state/$literal";
  const result=execFileSync('/bin/sh',['-c',`C2C_STATE=${shellQuote(state)} node -e 'process.stdout.write(process.env.C2C_STATE)'`],{encoding:'utf8'});
  assert.equal(result,state);
  assert.ok(callbackPrefix(state,"/tmp/my tool/cli.mjs").endsWith("node '/tmp/my tool/cli.mjs'"));
});
