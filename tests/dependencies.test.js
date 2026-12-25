import assert from 'node:assert/strict';
import test from 'node:test';
import { hasDependencyCycle } from '../src/dependencies.js';

const tasks = [
  { id: 1, dependsOn: '' },
  { id: 2, dependsOn: '1' },
  { id: 3, dependsOn: '2' },
  { id: 4, dependsOn: '' },
];

test('rejects direct, two-task and longer cycles across numeric/string IDs', () => {
  assert.equal(hasDependencyCycle(tasks, 1, '1'), true);
  assert.equal(hasDependencyCycle(tasks, '1', 2), true);
  assert.equal(hasDependencyCycle(tasks, 1, '3'), true);
});

test('allows existing acyclic dependency, unrelated task, clearing or missing legacy target', () => {
  assert.equal(hasDependencyCycle(tasks, 3, '2'), false);
  assert.equal(hasDependencyCycle(tasks, 1, '4'), false);
  assert.equal(hasDependencyCycle(tasks, 1, ''), false);
  assert.equal(hasDependencyCycle(tasks, 1, 'deleted'), false);
});

test('a new task cannot attach to an existing cycle; edits can break it', () => {
  const cyclic = [{ id: 1, dependsOn: '2' }, { id: 2, dependsOn: '1' }];
  const original = JSON.stringify(cyclic);
  assert.equal(hasDependencyCycle(cyclic, null, '1'), true);
  assert.equal(hasDependencyCycle(cyclic, 1, ''), false);
  assert.equal(hasDependencyCycle(cyclic, 2, '1'), true);
  assert.equal(JSON.stringify(cyclic), original);
});

test('checks a long chain iteratively without recursion or mutating storage', () => {
  const long = Array.from({ length: 15000 }, (_, i) => ({id:i+1,dependsOn:i ? String(i) : ''}));
  assert.equal(hasDependencyCycle(long, 1, '15000'), true);
  assert.equal(hasDependencyCycle(long, null, '15000'), false);
});
