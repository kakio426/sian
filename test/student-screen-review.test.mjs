import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewStudentScreens, SCREEN_CHECKS} from '../student-screen-review.mjs';

const sha = 'a'.repeat(64);
const target = {screen: 'listen-and-compare', state: 'initial', viewport: '1000x600'};
const good = () => ({
  version: 1, sourceSha256: sha, targets: [target],
  screens: [{...target, reference: 'synthetic test fixture', matchScope: 'episode-state',
    sameSceneAndState: true, sameComparisonSize: true, majorDifferences: 0,
    referenceSha256: sha, actualSha256: sha, comparisonSha256: sha, overlaySha256: sha,
    checks: Object.fromEntries(SCREEN_CHECKS.map(id => [id, {status: 'pass', observation: 'test observation'}])),
  }],
});

test('references, captures, and observations must cover each changed screen and the current source', () => {
  const record = good();
  assert.equal(reviewStudentScreens(record, {sourceSha256: sha}).status, 'pass');
  assert.equal(reviewStudentScreens(record, {sourceSha256: 'b'.repeat(64)}).status, 'pending');
  assert.equal(reviewStudentScreens(record, {targets: [{...target, state: 'after'}]}).status, 'pending');
  record.screens[0].matchScope = 'layout-only';
  assert.equal(reviewStudentScreens(record).status, 'pending');
  record.screens[0].checks.assets.status = 'fail';
  assert.equal(reviewStudentScreens(record).status, 'fail');
});

test('required work cannot be skipped, while inapplicable interaction types need a reason', () => {
  const record = good();
  record.screens[0].checks.continuity = {status: 'not-applicable', observation: 'tap only'};
  assert.equal(reviewStudentScreens(record).status, 'pass');
  record.screens[0].checks.composition.status = 'not-applicable';
  assert.equal(reviewStudentScreens(record).status, 'pending');
  record.screens[0].majorDifferences = 1;
  assert.equal(reviewStudentScreens(record).status, 'fail');
});
