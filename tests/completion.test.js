import assert from 'node:assert/strict';
import test from 'node:test';
import { allocateTaskId, toggleCompletion } from '../src/completion.js';

const first = {id: 1, title: 'Review', due:'2026-01-31', recurring:'Monthly', done:false,
  subtasks:[{id:1,title:'Check',done:true}], dependsOn:''};

test('a reopened occurrence can be completed again without duplicating or changing its successor', () => {
  const initial = toggleCompletion([first], 1, () => 2);
  assert.equal(initial.status, 'recurring');
  const [successor, completed] = initial.tasks;
  assert.equal(successor.due, '2026-02-28');
  assert.equal(successor.done, false);
  assert.equal(successor.subtasks[0].done, false);
  assert.equal(completed.nextOccurrenceId, 2);
  const reopened = toggleCompletion(JSON.parse(JSON.stringify(initial.tasks)), 1);
  assert.equal(reopened.status, 'reopened');
  const recompleted = toggleCompletion(reopened.tasks, 1, () => 3);
  assert.equal(recompleted.status, 'completed');
  assert.deepEqual(recompleted.tasks, JSON.parse(JSON.stringify(initial.tasks)));
});

test('a successor can independently advance the series and preserves the monthly anchor', () => {
  const feb = toggleCompletion([first], 1, () => 2).tasks;
  const mar = toggleCompletion(feb, 2, () => 2).tasks;
  assert.equal(mar[0].id, 3);
  assert.equal(mar[0].due, '2026-03-31');
  assert.equal(mar[1].nextOccurrenceId, 3);
  assert.equal(mar[2].nextOccurrenceId, 2);
  assert.equal(mar[0].nextOccurrenceId, undefined);
});

test('no successor is created with a missing or invalid due date', () => {
  for (const due of ['', '2026-02-30', 'not a date']) {
    const result = toggleCompletion([{...first,due}], 1);
    assert.equal(result.status, 'missing-date');
    assert.equal(result.tasks.length, 1);
    assert.equal(result.tasks[0].done, true);
  }
});

test('explicitly deleted successors are not silently recreated on recompletion', () => {
  const [, completed] = toggleCompletion([first], 1, () => 2).tasks;
  const reopened = toggleCompletion([completed], 1).tasks;
  assert.equal(toggleCompletion(reopened, 1).tasks.length, 1);
});

test('prerequisites and ordinary completion still behave as before', () => {
  const tasks = [{...first,recurring:'None',dependsOn:'2'},{id:2,done:false}];
  assert.equal(toggleCompletion(tasks, 1).status,'blocked');
  assert.equal(toggleCompletion(tasks, 1).tasks,tasks);
  const complete = toggleCompletion([{...tasks[0]}, {...tasks[1],done:true}], 1);
  assert.equal(complete.status,'completed');
  assert.equal(complete.tasks.length,2);
  assert.equal(complete.tasks[0].done,true);
});

test('successor allocation respects string identities and dangling links from backups', () => {
  const current = [
    first,
    { id: '2', done: false, dependsOn: '3', nextOccurrenceId: 4 },
  ];
  const result = toggleCompletion(current, 1, () => 2);
  assert.equal(result.status, 'recurring');
  assert.equal(result.tasks[0].id, 5);
  assert.equal(result.tasks[1].nextOccurrenceId, 5);
  assert.equal(new Set(result.tasks.map(t => String(t.id))).size, result.tasks.length);
});

test('allocation stays within safe integers and skips numeric aliases', () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(allocateTaskId([{ id: String(max) }, { id: 1 }], () => max), 2);
  assert.equal(allocateTaskId([{ id: 1 }], () => NaN), 2);
  assert.equal(allocateTaskId([{ id: 1 }], () => 10), 10);
});

test('numeric zero and string zero prerequisite IDs both block until complete', () => {
  for (const [id, reference] of [[0, 0], ['0', 0], [0, '0'], ['0', '0']]) {
    const tasks = [{ ...first, recurring: 'None', dependsOn: reference }, { id, done: false }];
    const result = toggleCompletion(tasks, 1);
    assert.equal(result.status, 'blocked');
    assert.equal(result.tasks, tasks);
    const completed = toggleCompletion(toggleCompletion(tasks, id).tasks, 1);
    assert.equal(completed.status, 'completed');
    assert.equal(completed.tasks[0].done, true);
  }
});
