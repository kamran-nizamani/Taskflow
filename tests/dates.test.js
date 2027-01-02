import assert from 'node:assert/strict';
import test from 'node:test';
import { localDateKey, nextOccurrence, monthlyAnchorAfterEdit, localDayCheckDelay } from '../src/dates.js';

test('monthly recurrence clamps to February and returns to the intended day', () => {
  for (const [year, febEnd] of [[2026, 28], [2028, 29]]) {
    const start = { due: `${year}-01-31`, recurring: 'Monthly' };
    const feb = nextOccurrence(start);
    assert.deepEqual(feb, { due: `${year}-02-${febEnd}`, monthlyAnchorDay: 31 });
    const mar = nextOccurrence({ ...start, ...feb });
    assert.deepEqual(mar, { due: `${year}-03-31`, monthlyAnchorDay: 31 });
    const apr = nextOccurrence({ ...start, ...mar });
    assert.deepEqual(apr, { due: `${year}-04-30`, monthlyAnchorDay: 31 });
    assert.equal(nextOccurrence({ ...start, ...apr }).due, `${year}-05-31`);
  }
});

test('monthly recurrence crosses years and respects ordinary dates', () => {
  assert.equal(nextOccurrence({ due: '2026-12-31', recurring: 'Monthly' }).due, '2027-01-31');
  assert.equal(nextOccurrence({ due: '2026-10-15', recurring: 'Monthly' }).due, '2026-11-15');
  assert.equal(nextOccurrence({ due: '2026-01-30', recurring: 'Monthly' }).monthlyAnchorDay, 30);
});

test('non-date edits retain the monthly anchor and date or rule edits clear it', () => {
  const task = { due: '2026-02-28', recurring: 'Monthly', monthlyAnchorDay: 31 };
  assert.equal(monthlyAnchorAfterEdit(task, { due: task.due, recurring: task.recurring, title: 'Edited' }), 31);
  assert.equal(monthlyAnchorAfterEdit(task, { due: '2026-02-25', recurring: 'Monthly' }), undefined);
  assert.equal(monthlyAnchorAfterEdit(task, { due: task.due, recurring: 'Weekly' }), undefined);
  assert.equal(nextOccurrence({ due: '2026-02-25', recurring: 'Monthly' }).due, '2026-03-25');
});

test('daily, weekday and weekly recurrence keep local calendar dates', () => {
  assert.equal(nextOccurrence({ due: '2026-12-31', recurring: 'Daily' }).due, '2027-01-01');
  assert.equal(nextOccurrence({ due: '2026-10-02', recurring: 'Weekdays' }).due, '2026-10-05');
  assert.equal(nextOccurrence({ due: '2026-03-08', recurring: 'Weekly' }).due, '2026-03-15');
  assert.equal(localDateKey(new Date(2026, 11, 31, 0, 1)), '2026-12-31');
});

test('nonrecurring or missing/invalid due dates do not produce invalid calendar keys', () => {
  for (const due of ['', '2026-02-30', 'not a date']) {
    assert.equal(nextOccurrence({ due, recurring: 'Monthly' }).due, due);
  }
  assert.deepEqual(nextOccurrence({ due: '2026-01-01', recurring: 'None' }), {
    due: '2026-01-01', monthlyAnchorDay: undefined,
  });
});


test('day check schedules the remaining local time to midnight or a bounded refresh', () => {
  assert.equal(localDayCheckDelay(new Date(2026, 11, 31, 23, 59, 50)), 10000);
  assert.equal(localDayCheckDelay(new Date(2026, 1, 28, 23, 59, 59, 999)), 1);
  assert.equal(localDayCheckDelay(new Date(2026, 6, 1, 12, 0, 0)), 60000);
  assert.equal(localDayCheckDelay(new Date(2026, 6, 1, 0, 0, 0)), 60000);
});
