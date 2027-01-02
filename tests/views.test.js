import assert from 'node:assert/strict';
import test from 'node:test';
import { statusFilters, visibleTasks } from '../src/views.js';

const task = (id, due, done = false, priority = 'Medium') =>
  ({ id, due, done, priority, title: 'Task ' + id, category: 'Study' });
const tasks = [task(1, '2026-10-20', false, 'High'), task(2, '2026-10-16'),
  task(3, '2026-10-15'), task(4, '2026-10-15', true), task(5, '2026-10-14'), task(6, '')];
const select = (options = {}) => visibleTasks(tasks, {
  today: '2026-10-15', page: 'all', filter: 'All', query: '', sort: 'due', ...options,
}).map(t => t.id);

test('all and calendar views combine status and case-insensitive trimmed search', () => {
  assert.deepEqual(select({ filter: 'Completed' }), [4]);
  assert.deepEqual(select({ filter: 'Overdue', page: 'calendar' }), [5]);
  assert.deepEqual(select({ query: '  TASK 4 ', filter: 'Active' }), []);
  assert.deepEqual(select({ query: '  TASK 4 ', filter: 'Completed' }), [4]);
});

test('special date views include only active dated tasks, regardless of stale status filter', () => {
  assert.deepEqual(select({ page: 'upcoming', filter: 'Completed' }), [3, 2, 1]);
  assert.deepEqual(select({ page: 'overdue', filter: 'Active' }), [5]);
  assert.deepEqual(statusFilters('upcoming'), []);
  assert.deepEqual(statusFilters('overdue'), []);
  assert.ok(!statusFilters('dashboard').includes('Overdue'));
});

test('date sort places undated tasks last; priority ties use due date; input is untouched', () => {
  assert.deepEqual(select(), [5, 3, 4, 2, 1, 6]);
  assert.deepEqual(select({ sort: 'priority' }), [1, 5, 3, 4, 2, 6]);
  assert.deepEqual(tasks.map(t => t.id), [1, 2, 3, 4, 5, 6]);
});

test('ready view includes only active tasks without an unfinished prerequisite', () => {
  const workspace = [
    {...task(0, '', false), title: 'Prepare'},
    {...task(1, '2026-10-14', false, 'High'), dependsOn: '0'},
    {...task(2, '2026-10-15', true), title: 'Finished'},
    {...task(3, '2026-10-15', false), dependsOn: 2},
    {...task(4, '2026-10-16', false, 'High'), dependsOn: 'removed'},
    {...task(5, '2026-10-13', false), dependsOn: 1},
  ];
  const options = {page: 'ready', filter: 'Completed', query: '', sort: 'due', today: '2026-10-15'};
  const ids = (rows = workspace, overrides = {}) =>
    visibleTasks(rows, {...options, ...overrides}).map(t => t.id);
  assert.deepEqual(statusFilters('ready'), []);
  assert.deepEqual(ids(), [3, 4, 0]);
  assert.deepEqual(ids(workspace, {sort:'priority'}), [4, 3, 0]);
  assert.deepEqual(ids(workspace, {query:'TASK 1'}), []);
  assert.deepEqual(ids(workspace.map(t => t.id === 0 ? {...t, done:true} : t)), [1, 3, 4]);
  assert.deepEqual(ids(workspace.map(t => t.id === 2 ? {...t, done:false} : t)), [2, 4, 0]);
  assert.equal(workspace[0].done, false);
});

test('search finds tags (including the displayed hash) and checklist titles', () => {
  const workspace = [
    {...task(1, '2026-10-15'), tags: ['Urgent Review'], subtasks: [{id:1,title:'Draft outline',done:false}]},
    {...task(2, '2026-10-16', true), tags: ['Urgent Review'], subtasks: [{id:1,title:'Check figures',done:true}]},
    {...task(3, '2026-10-14'), tags: ['Urgent Review'], dependsOn: 1},
    {...task(4, ''), subtasks: [{id:1,title:'Check figures',done:true}]},
    {...task(5, ''), tags: null, subtasks: null},
  ];
  const before = JSON.stringify(workspace);
  const ids = (query, page = 'all', filter = 'All') =>
    visibleTasks(workspace, {query,page,filter,sort:'due',today:'2026-10-15'}).map(t => t.id);
  assert.deepEqual(ids('  URGENT review '), [3,1,2]);
  assert.deepEqual(ids('#urgent review', 'calendar'), [3,1,2]);
  assert.deepEqual(ids('urgent review', 'ready'), [1]);
  assert.deepEqual(ids('check figures'), [2,4]);
  assert.deepEqual(ids('check figures', 'all', 'Completed'), [2]);
  assert.deepEqual(ids('draft outline','dashboard'), [1]);
  assert.deepEqual(ids('no-match'), []);
  assert.equal(JSON.stringify(workspace), before);
});
