import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCommaList, reconcileSubtasks } from '../src/checklists.js';

test('comma-separated lists trim only on submit and retain internal spaces', () => {
  assert.deepEqual(parseCommaList(' urgent, code review, , research '), ['urgent', 'code review', 'research']);
  assert.deepEqual(parseCommaList(' , '), []);
});

test('matching titles keep IDs and completion across removals and reorder', () => {
  const previous = [{ id: 1, title: 'Research', done: true },
    { id: '2', title: 'Draft', done: false }, { id: 9, title: 'Review', done: true }];
  assert.deepEqual(reconcileSubtasks(previous, 'Review, Draft, New step'), [
    previous[2], previous[1], { id: 3, title: 'New step', done: false },
  ]);
  assert.equal(previous[0].done, true);
  assert.deepEqual(reconcileSubtasks(previous, ''), []);
});

test('duplicate titles match old occurrences once; renamed and added items are unchecked', () => {
  const previous = [{ id: 1, title: 'Review', done: true }, { id: '2', title: 'Review', done: false },
    { id: 3, title: 'Draft', done: true }];
  assert.deepEqual(reconcileSubtasks(previous, 'Review, Revised draft, Review, Review'), [
    previous[0], { id: 4, title: 'Revised draft', done: false }, previous[1],
    { id: 5, title: 'Review', done: false },
  ]);
});

test('an unchanged checklist is kept exactly, including legacy titles and IDs', () => {
  const previous = [{ id: 'legacy', title: 'One, two', done: true }];
  assert.equal(reconcileSubtasks(previous, 'One, two'), previous);
  assert.deepEqual(reconcileSubtasks([], 'A, B'), [{ id: 1, title: 'A', done: false }, { id: 2, title: 'B', done: false }]);
});
