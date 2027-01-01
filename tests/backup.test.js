import assert from 'node:assert/strict';
import test from 'node:test';
import { serializeBackup, parseBackup, MAX_BACKUP_BYTES } from '../src/backup.js';

const task = { id: 'a', title: 'سندھی — Review', priority: 'High', category: 'Study', done: true,
  due: '2026-12-31', tags: ['Exam'], notes: 'Private note', recurring: 'Monthly',
  monthlyAnchorDay: 31, nextOccurrenceId: 2, dependsOn: '',
  subtasks: [{ id: 1, title: 'Read', done: true }] };
const enc = text => new TextEncoder().encode(text);
const file = tasks => enc(JSON.stringify({ format: 'taskflow', version: 1, tasks }));

test('preserves exact task data, recurrence links, checklist and Unicode', () => {
  const tasks = [task, { ...task, id: 2, done: false, dependsOn: 'a', nextOccurrenceId: undefined }];
  assert.deepEqual(parseBackup(enc(serializeBackup(tasks))), JSON.parse(JSON.stringify(tasks)));
  assert.deepEqual(parseBackup(enc(serializeBackup([]))), []);
});
test('rejects malformed, incompatible and oversized backups', () => {
  for (const input of [enc('not json'), new Uint8Array([255]), enc('[]'),
    enc('{"format":"taskflow","version":2,"tasks":[]}'), new Uint8Array(MAX_BACKUP_BYTES + 1)]) {
    assert.throws(() => parseBackup(input));
  }
  assert.throws(() => serializeBackup([{ ...task, notes: 'x'.repeat(MAX_BACKUP_BYTES) }]), /4 MiB/);
});
test('rejects duplicate identities and malformed task or recurrence metadata', () => {
  for (const tasks of [[task, { ...task, id: 'a' }], [{ ...task, title: 9 }],
    [{ ...task, nextOccurrenceId: {} }], [{ ...task, dependsOn: [] }],
    [{ ...task, monthlyAnchorDay: 32 }], [{ ...task, subtasks: [
      { id: 1, title: 'Read', done: true }, { id: '1', title: 'Write', done: false }] }]]) {
    assert.throws(() => parseBackup(file(tasks)), /Invalid task data/);
    assert.throws(() => serializeBackup(tasks), /Invalid task data/);
  }
});

test('rejects duplicate backup envelope and nested task members before replacement', async t => {
  const source = JSON.stringify(task);
  const inputs = [
    '{"format":"other","format":"taskflow","version":1,"tasks":[]}',
    '{"format":"taskflow","version":2,"version":1,"tasks":[]}',
    '{"format":"taskflow","version":1,"tasks":['+source+'],"tasks":[]}',
    '{"format":"taskflow","version":1,"tasks":['+source+'],"\\u0074asks":[]}',
    '{"format":"taskflow","version":1,"tasks":[{"\\u0064one":false,'+source.slice(1)+']}',
    '{"format":"taskflow","version":1,"tasks":['+source.replace('"done":true}]', '"done":false,"done":true}]')+']}',
  ];
  for (const text of inputs) {
    await t.test(text, () => assert.throws(() => parseBackup(enc(text)), /duplicate JSON member/i, text));
  }
});
