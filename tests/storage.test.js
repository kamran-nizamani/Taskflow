import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTasks, storeTasks } from '../src/storage.js';

const task = { id: 1, title: 'Review', priority: 'Medium', category: 'Study', done: false };

test('only a missing storage key loads examples; an empty saved list stays empty', () => {
  assert.deepEqual(loadTasks(() => null, [task]), { tasks: [task], locked: false, error: '' });
  assert.deepEqual(loadTasks(() => '[]', [task]), { tasks: [], locked: false, error: '' });
  assert.deepEqual(loadTasks(() => JSON.stringify([task]), []), { tasks: [task], locked: false, error: '' });
});

test('invalid or inaccessible storage is locked and never overwritten', () => {
  for (const raw of ['{broken', 'null', '{}', '[null]', '[{}]', JSON.stringify([task, { ...task, id: '1' }])]) {
    const loaded = loadTasks(() => raw, [task]);
    assert.equal(loaded.locked, true);
    assert.deepEqual(loaded.tasks, []);
    assert.match(loaded.error, /left untouched/);
    assert.equal(storeTasks(loaded, [task], () => assert.fail('must not write')), loaded);
  }
  assert.equal(loadTasks(() => { throw new Error('denied'); }, [task]).locked, true);
});

test('failed writes preserve last confirmed tasks; a later successful write clears the error', () => {
  const current = loadTasks(() => JSON.stringify([task]), []);
  const candidate = [{ ...task, done: true }];
  const failed = storeTasks(current, candidate, () => { throw new Error('quota'); });
  assert.deepEqual(failed.tasks, [task]);
  assert.match(failed.error, /Could not save tasks/);
  assert.equal(current.error, '');
  let persisted;
  const saved = storeTasks(failed, candidate, raw => { persisted = raw; });
  assert.equal(saved.error, '');
  assert.deepEqual(saved.tasks, candidate);
  assert.deepEqual(JSON.parse(persisted), candidate);
});
