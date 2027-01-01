import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTasks, storeTasks } from '../src/storage.js';

const task = { id: 1, title: 'Review', priority: 'Medium', category: 'Study', done: false };

test('only a missing storage key loads examples; an empty saved list stays empty', () => {
  assert.deepEqual(loadTasks(() => null, [task]), { tasks: [task], raw: null, locked: false, error: '' });
  assert.deepEqual(loadTasks(() => '[]', [task]), { tasks: [], raw: '[]', locked: false, error: '' });
  assert.deepEqual(loadTasks(() => JSON.stringify([task]), []), { tasks: [task], raw: JSON.stringify([task]), locked: false, error: '' });
});

test('invalid or inaccessible storage is locked and never overwritten', () => {
  for (const raw of ['{broken', 'null', '{}', '[null]', '[{}]', JSON.stringify([task, { ...task, id: '1' }])]) {
    const loaded = loadTasks(() => raw, [task]);
    assert.equal(loaded.locked, true);
    assert.deepEqual(loaded.tasks, []);
    assert.match(loaded.error, /left untouched/);
    assert.equal(storeTasks(loaded, [task], () => assert.fail('must not read'), () => assert.fail('must not write')), loaded);
  }
  assert.equal(loadTasks(() => { throw new Error('denied'); }, [task]).locked, true);
});

test('failed writes preserve last confirmed tasks; a later successful write clears the error', () => {
  const current = loadTasks(() => JSON.stringify([task]), []);
  const candidate = [{ ...task, done: true }];
  const failed = storeTasks(current, candidate, () => current.raw, () => { throw new Error('quota'); });
  assert.deepEqual(failed.tasks, [task]);
  assert.match(failed.error, /Could not save tasks/);
  assert.equal(current.error, '');
  let persisted;
  const saved = storeTasks(failed, candidate, () => current.raw, raw => { persisted = raw; });
  assert.equal(saved.error, '');
  assert.deepEqual(saved.tasks, candidate);
  assert.deepEqual(JSON.parse(persisted), candidate);
});

test('stale snapshots, removal and first writes from separate tabs never overwrite newer bytes', () => {
  const original = JSON.stringify([task]);
  const changed = JSON.stringify([{ ...task, done: true }]);
  for (const [initial, latest] of [[original, changed], [original, null], [null, changed], ['[]', original]]) {
    const current = loadTasks(() => initial, [task]);
    const blocked = storeTasks(current, [task], () => latest, () => assert.fail('must not overwrite'));
    assert.equal(blocked.locked, true);
    assert.match(blocked.error, /Saved tasks changed/);
    assert.equal(blocked.tasks, current.tasks);
    assert.equal(blocked.raw, initial);
    assert.equal(storeTasks(blocked, [], () => initial, () => assert.fail('must remain locked')), blocked);
  }
});

test('successful same-tab writes advance the snapshot and read failures never write', () => {
  let raw = '[]';
  const read = () => raw;
  const write = value => { raw = value; };
  const current = loadTasks(read, []);
  const first = storeTasks(current, [task], read, write);
  assert.equal(first.raw, raw);
  const denied = storeTasks(first, [], () => { throw new Error('denied'); }, () => assert.fail('must not write'));
  assert.equal(denied.tasks, first.tasks);
  assert.equal(raw, first.raw);
  assert.match(denied.error, /Could not save tasks/);
  const second = storeTasks(denied, [], read, write);
  assert.equal(second.raw, '[]');
  assert.deepEqual(second.tasks, []);
  assert.equal(second.error, '');
});

test('ambiguous legacy checklist identities are locked instead of allowing a multi-item edit', async t => {
  const subtask = id => ({ id, title: 'Checklist item', done: false });
  for (const subtasks of [
    [subtask(1), subtask(1)],
    [subtask(1), subtask('1')],
    [subtask('')],
    [subtask(Number.MAX_SAFE_INTEGER + 1)],
    [subtask(1.5)],
  ]) {
    await t.test(JSON.stringify(subtasks.map(sub => sub.id)), () => {
      const raw = JSON.stringify([{ ...task, subtasks }]);
      const loaded = loadTasks(() => raw, [task]);
      assert.equal(loaded.locked, true, raw);
      assert.deepEqual(loaded.tasks, []);
      assert.match(loaded.error, /left untouched/);
      assert.equal(storeTasks(loaded, [], () => assert.fail('must not read'), () => assert.fail('must not write')), loaded);
    });
  }
  const valid = [
    { ...task, subtasks: [subtask(0), subtask('x'), { ...subtask(2), done: true }] },
    { ...task, id: 2, subtasks: [subtask(0), subtask('1')] },
  ];
  const raw = JSON.stringify(valid);
  assert.deepEqual(loadTasks(() => raw, []), { tasks: valid, raw, locked: false, error: '' });
});

test('malformed prerequisite and successor IDs lock legacy storage without rewriting it', async t => {
  const cases = [
    ...[[0], [], { toString: null }, true, 1.5, Number.MAX_SAFE_INTEGER + 1].map(dependsOn => ({ dependsOn })),
    ...[false, '', [2], {}, 1.5, Number.MAX_SAFE_INTEGER + 1].map(nextOccurrenceId => ({ nextOccurrenceId })),
  ];
  for (const metadata of cases) {
    await t.test(JSON.stringify(metadata), () => {
      const raw = JSON.stringify([{ ...task, ...metadata }]);
      const loaded = loadTasks(() => raw, [task]);
      assert.equal(loaded.locked, true, raw);
      assert.deepEqual(loaded.tasks, []);
      assert.match(loaded.error, /left untouched/);
      assert.equal(storeTasks(loaded, [], () => assert.fail('must not read'), () => assert.fail('must not write')), loaded);
    });
  }
  const valid = [
    { ...task, dependsOn: 0, nextOccurrenceId: 'gone' },
    { ...task, id: 2, dependsOn: '1', nextOccurrenceId: 0 },
    { ...task, id: 3, dependsOn: '', nextOccurrenceId: null },
    { ...task, id: 4, dependsOn: null },
  ];
  const raw = JSON.stringify(valid);
  assert.deepEqual(loadTasks(() => raw, []), { tasks: valid, raw, locked: false, error: '' });
});

test('duplicate JSON members in legacy storage lock before any task state can be lost', async t => {
  const source = JSON.stringify(task);
  for (const extra of [
    '"title":"Overwritten",',
    '"\\u0074itle":"Overwritten",',
    '"done":true,',
    '"id":2,',
  ]) {
    const raw = '[{' + extra + source.slice(1) + ']';
    await t.test(raw, () => {
      const loaded = loadTasks(() => raw, []);
      assert.equal(loaded.locked, true, raw);
      assert.deepEqual(loaded.tasks, []);
      assert.equal(storeTasks(loaded, [task], () => assert.fail('must not read'), () => assert.fail('must not write')), loaded);
    });
  }
});

test('ordinary JSON objects may reuse member names in different scopes and have punctuation in strings', () => {
  const tasks = [{ ...task, notes: 'Quote " and braces { } : [,] سندھ',
    subtasks: [{ id: 1, title: 'One', done: false }, { id: 2, title: 'Two', done: true }] },
    { ...task, id: 2 }];
  const raw = JSON.stringify(tasks);
  assert.deepEqual(loadTasks(() => raw, []), { tasks, raw, locked: false, error: '' });
});
