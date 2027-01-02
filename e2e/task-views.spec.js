import { test, expect } from '@playwright/test';

function task(id, title, due, done = false, priority = 'Medium') {
  return { id, title, due, done, priority, category: 'Study', notes: '',
    tags: [], subtasks: [], dependsOn: '', recurring: 'None' };
}

const fixtures = [
  task(1, 'Far project', '2026-10-20', false, 'High'),
  task(2, 'Near project', '2026-10-16', false, 'Low'),
  task(3, 'Today study', '2026-10-15'),
  task(4, 'Finished project', '2026-10-15', true),
  task(5, 'Late project', '2026-10-14'),
  task(6, 'Undated project', ''),
];

async function openWorkspace(page, tasks = fixtures) {
  await page.clock.setFixedTime(new Date('2026-10-15T07:00:00Z'));
  await page.addInitScript(value => {
    localStorage.setItem('taskflow-tasks', JSON.stringify(value));
  }, tasks);
  await page.goto('/');
}

const nav = (page, name) => page.locator('nav').getByRole('button', { name });
const filter = (page, name) => page.locator('.filters').getByRole('button', { name, exact: true });
const search = page => page.getByPlaceholder('Search tasks...');
const listTitles = page => page.locator('.task-list article h3');

test('All Tasks applies status and search together', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'All Tasks').click();
  await filter(page, 'Completed').click();
  await expect(listTitles(page)).toHaveText(['Finished project']);
  await search(page).fill('near');
  await expect(listTitles(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No tasks found' })).toBeVisible();
  await filter(page, 'Active').click();
  await expect(listTitles(page)).toHaveText(['Near project']);
});

test('dashboard search and due/priority ordering are applied to cards', async ({ page }) => {
  await openWorkspace(page);
  const upcoming = page.locator('.dashboard-grid .dash-panel').nth(1).locator('h3');
  await expect(upcoming).toHaveText(['Near project', 'Far project']);
  await page.getByRole('button', { name: 'Sort: Due date' }).click();
  await expect(upcoming).toHaveText(['Far project', 'Near project']);
  await search(page).fill('  NEAR  ');
  await expect(page.locator('.dashboard-grid h3')).toHaveText(['Near project']);
  await expect(page.locator('.completed-list .completed-row')).toHaveCount(0);
});

test('calendar search and status filter apply to entries and count', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'Calendar').click();
  await search(page).fill('Finished');
  await expect(page.locator('.calendar-task')).toHaveText(['✓Finished project']);
  await expect(page.locator('.calendar-title span')).toHaveText('1 task this month');
  await filter(page, 'Active').click();
  await expect(page.locator('.calendar-task')).toHaveCount(0);
  await expect(page.locator('.calendar-title span')).toHaveText('0 tasks this month');
});

test('upcoming and overdue limits remain correct without conflicting status controls', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'Upcoming').click();
  await expect(filter(page, 'Completed')).toHaveCount(0);
  await expect(listTitles(page)).toHaveText(['Today study', 'Near project', 'Far project']);
  await nav(page, 'Overdue').click();
  await expect(listTitles(page)).toHaveText(['Late project']);
  await expect(filter(page, 'Active')).toHaveCount(0);
  await nav(page, 'All Tasks').click();
  await expect(filter(page, 'All')).toHaveClass('selected');
  await expect(listTitles(page)).toHaveText(['Late project', 'Today study', 'Finished project',
    'Near project', 'Far project', 'Undated project']);
});

test('monthly task completion and reopening preserve one successor', async ({ page }) => {
  const monthly = { ...task(1, 'Monthly review', '2026-01-31'), recurring: 'Monthly' };
  await openWorkspace(page, [monthly]);
  await nav(page, 'All Tasks').click();
  const original = page.locator('.task-list article').filter({ hasText: '2026-01-31' });
  await original.locator('.check').click();
  await expect(page.locator('.task-list article')).toHaveCount(2);
  await expect(page.locator('.task-list article').filter({ hasText: '2026-02-28' })).toHaveCount(1);
  await original.locator('.check').click();
  await original.locator('.check').click();
  await expect(page.locator('.task-list article')).toHaveCount(2);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')));
  expect(saved.filter(t => t.due === '2026-02-28')).toHaveLength(1);
  expect(saved.find(t => t.due === '2026-01-31').done).toBe(true);
});

test('calendar reveals more existing tasks without creating or modifying them', async ({ page }) => {
  const crowded = Array.from({ length: 5 }, (_, i) =>
    task(i + 1, 'Review ' + (i + 1), '2026-10-15', i === 4));
  await openWorkspace(page, crowded);
  await nav(page, 'Calendar').click();
  const day = page.locator('.today-cell');
  const more = day.getByRole('button', { name: 'Show 2 more tasks for 2026-10-15' });
  await expect(day.locator('.calendar-task')).toHaveCount(3);
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(day.locator('.calendar-task')).toHaveCount(5);
  await expect(page.locator('.modal')).toHaveCount(0);
  const fewer = day.getByRole('button', { name: 'Show fewer tasks for 2026-10-15' });
  await expect(fewer).toHaveAttribute('aria-expanded', 'true');
  await day.getByRole('button', { name: /Review 5/ }).click();
  await expect(page.getByPlaceholder('What needs to be done?')).toHaveValue('Review 5');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await filter(page, 'Active').click();
  await expect(day.locator('.calendar-task')).toHaveCount(4);
  await fewer.click();
  await expect(day.locator('.calendar-task')).toHaveCount(3);
  await expect(day.getByRole('button', { name: 'Show 1 more task for 2026-10-15' })).toBeVisible();
  // A real date-cell double-click still creates a task for that date.
  await day.locator('.day-number').dblclick();
  await expect(page.getByText('Create new task')).toBeVisible();
  await expect(page.getByLabel('Due date')).toHaveValue('2026-10-15');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual(crowded);
});

test('editing a dependency cannot create a cycle and a valid chain still saves', async ({ page }) => {
  const tasks = [
    task(1, 'Plan', '2026-10-15'),
    { ...task(2, 'Draft', '2026-10-16'), dependsOn: '1' },
    { ...task(3, 'Review', '2026-10-17'), dependsOn: '2' },
    task(4, 'Publish', '2026-10-18'),
  ];
  await openWorkspace(page, tasks);
  await nav(page, 'All Tasks').click();
  const row = title => page.locator('.task-list article').filter({ hasText: title });
  await row('Plan').getByTitle('Edit').click();
  await page.getByLabel('Depends on').selectOption('3');
  await expect(page.getByRole('alert')).toHaveText('A task cannot have a circular dependency.');
  await expect(page.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
  await expect(page.getByLabel('Depends on')).toHaveAttribute('aria-invalid', 'true');
  // The submit handler also rejects a submission independent of the button.
  await page.locator('form.modal').evaluate(form => form.requestSubmit());
  await expect(page.getByRole('heading', { name: 'Edit task' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual(tasks);
  await page.getByLabel('Depends on').selectOption('4');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')).find(t => t.id === 1).dependsOn)).toBe('4');
  await row('Plan').locator('.check').click();
  await expect(page.getByText('Complete the prerequisite first')).toBeVisible();
  await row('Publish').locator('.check').click();
  await row('Plan').locator('.check').click();
  await expect(row('Plan')).toHaveClass(/done/);
});

test('legacy cycles can be repaired but new tasks cannot join them', async ({ page }) => {
  const tasks = [
    { ...task(1, 'Plan', '2026-10-15'), dependsOn: '2' },
    { ...task(2, 'Draft', '2026-10-16'), dependsOn: '1' },
  ];
  await openWorkspace(page, tasks);
  await nav(page, 'All Tasks').click();
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('New review');
  await page.getByLabel('Depends on').selectOption('1');
  await expect(page.getByRole('button', { name: 'Create Task' })).toBeDisabled();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual(tasks);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.locator('.task-list article').filter({ hasText: 'Plan' }).getByTitle('Edit').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Depends on').selectOption('');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual([
    { ...tasks[0], dependsOn: '' }, tasks[1],
  ]);
});

test('corrupt stored tasks do not crash the workspace or overwrite the saved bytes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('taskflow-tasks', '{broken'));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Good evening/ })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Saved tasks could not be read');
  await nav(page, 'All Tasks').click();
  await expect(listTitles(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('Cannot overwrite');
  await expect(page.getByRole('button', { name: 'Create Task' })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe('{broken');
});

test('failed storage writes keep the prior tasks and the unsaved form available for retry', async ({ page }) => {
  await openWorkspace(page, [task(1, 'Existing task', '2026-10-15')]);
  await nav(page, 'All Tasks').click();
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'taskflow-tasks') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
    window.addEventListener('restore-test-storage', () => { Storage.prototype.setItem = setItem; }, { once: true });
  });
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('Keep my draft');
  await page.getByRole('button', { name: 'Create Task' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not save tasks');
  await expect(page.getByRole('heading', { name: 'Create new task' })).toBeVisible();
  await expect(page.getByPlaceholder('What needs to be done?')).toHaveValue('Keep my draft');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toHaveLength(1);
  await page.evaluate(() => window.dispatchEvent(new Event('restore-test-storage')));
  await page.getByRole('button', { name: 'Create Task' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(listTitles(page)).toHaveText(['Existing task', 'Keep my draft']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')).map(task => task.title))).toEqual(['Keep my draft', 'Existing task']);
});

test('failed completion or deletion never changes the last saved task', async ({ page }) => {
  const existing = { ...task(1, 'Review', '2026-10-15'), recurring: 'Daily',
    subtasks: [{ id: 1, title: 'Checklist', done: false }] };
  await openWorkspace(page, [existing]);
  await nav(page, 'All Tasks').click();
  const row = page.locator('.task-list article');
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'taskflow-tasks') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  });
  await row.locator('.check').click();
  await expect(page.getByRole('alert')).toContainText('Could not save tasks');
  await expect(row).not.toHaveClass(/done/);
  await expect(row).toHaveCount(1);
  await row.getByTitle('View').click();
  await page.getByRole('button', { name: /Checklist/ }).click();
  await expect(page.getByRole('button', { name: /Checklist/ })).toHaveText('○Checklist');
  await page.getByRole('button', { name: 'Complete Task' }).click();
  await expect(page.getByText('TASK DETAILS')).toBeVisible();
  await page.keyboard.press('Escape');
  await row.getByTitle('Delete').click();
  await page.getByRole('button', { name: 'Delete Task' }).click();
  await expect(page.getByRole('heading', { name: 'Delete task?' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Could not save tasks');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual([existing]);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(row).toHaveCount(1);
});

test('denied browser storage leaves the UI usable and task writes locked', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException('Storage denied', 'SecurityError'); };
    Storage.prototype.setItem = () => { throw new DOMException('Storage denied', 'SecurityError'); };
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Saved tasks could not be read');
  await page.getByRole('button', { name: /Dark mode/ }).click();
  await expect(page.locator('.app')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('Blocked');
  await expect(page.getByRole('button', { name: 'Create Task' })).toBeDisabled();
});

test('stale edit in another tab cannot erase newer tasks', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(value => localStorage.setItem('taskflow-tasks', JSON.stringify(value)),
    [task(1, 'Existing task', '2026-10-15')]);
  await page.reload();
  await nav(page, 'All Tasks').click();
  const other = await context.newPage();
  await other.goto('/');
  await nav(other, 'All Tasks').click();
  await page.bringToFront();
  await page.locator('.task-list article').getByTitle('Edit').click();
  await page.getByPlaceholder('What needs to be done?').fill('Unsaved edit');
  await other.bringToFront();
  await other.getByRole('button', { name: 'New Task' }).click();
  await other.getByPlaceholder('What needs to be done?').fill('Saved in other tab');
  await other.getByRole('button', { name: 'Create Task' }).click();
  await expect(other.locator('.modal')).toHaveCount(0);
  const saved = await other.evaluate(() => localStorage.getItem('taskflow-tasks'));
  await page.bringToFront();
  await page.getByRole('button', { name: 'Save Changes' }).click();
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(saved);
  await expect(page.getByRole('alert')).toContainText('Saved tasks changed');
  await expect(page.getByPlaceholder('What needs to be done?')).toHaveValue('Unsaved edit');
  await expect(page.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
  await expect(page.getByPlaceholder('What needs to be done?')).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(saved);
  await page.reload();
  await nav(page, 'All Tasks').click();
  await expect(listTitles(page)).toContainText(['Existing task', 'Saved in other tab']);
  await page.locator('.task-list article').filter({ hasText: 'Existing task' }).getByTitle('Edit').click();
  await page.getByPlaceholder('What needs to be done?').fill('Reviewed edit');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(listTitles(page)).toContainText(['Reviewed edit', 'Saved in other tab']);
});

test('stale deletion cannot remove newer changes in another tab', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(value => localStorage.setItem('taskflow-tasks', JSON.stringify(value)),
    [task(1, 'Existing task', '2026-10-15')]);
  await page.reload();
  await nav(page, 'All Tasks').click();
  const other = await context.newPage();
  await other.goto('/');
  await nav(other, 'All Tasks').click();
  await page.bringToFront();
  await page.locator('.task-list article').getByTitle('Delete').click();
  await other.bringToFront();
  await other.locator('.task-list article').locator('.check').click();
  await expect(other.locator('.task-list article')).toHaveClass(/done/);
  const saved = await other.evaluate(() => localStorage.getItem('taskflow-tasks'));
  await page.bringToFront();
  await page.getByRole('button', { name: 'Delete Task' }).click();
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(saved);
  await expect(page.getByRole('alert')).toContainText('Saved tasks changed');
  await expect(page.getByRole('heading', { name: 'Delete task?' })).toBeVisible();
  await expect(page.getByRole('button', {name:'Cancel',exact:true})).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(saved);
});

test('typing comma-separated tags and subtasks preserves spaces and separators', async ({ page }) => {
  await openWorkspace(page, []);
  await nav(page, 'All Tasks').click();
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('Prepare release');
  const tags = page.getByLabel('Tags');
  const subtasks = page.getByLabel('Subtasks');
  await tags.pressSequentially('urgent, code review');
  await subtasks.pressSequentially('Research, Draft notes');
  await expect(tags).toHaveValue('urgent, code review');
  await expect(subtasks).toHaveValue('Research, Draft notes');
  await page.getByRole('button', { name: 'Create Task' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks'))[0]);
  expect(saved.tags).toEqual(['urgent', 'code review']);
  expect(saved.subtasks).toEqual([{ id: 1, title: 'Research', done: false }, { id: 2, title: 'Draft notes', done: false }]);
  expect(saved).not.toHaveProperty('tagsText');
  expect(saved).not.toHaveProperty('subtasksText');
});

test('reordering and removing subtasks does not transfer completion to another item', async ({ page }) => {
  const prior = {...task(1, 'Prepare release', '2026-10-15'), subtasks: [
    { id: 11, title: 'Research', done: true },
    { id: 12, title: 'Draft', done: false },
    { id: 13, title: 'Review', done: true },
  ]};
  await openWorkspace(page, [prior]);
  await nav(page, 'All Tasks').click();
  const row = page.locator('.task-list article');
  await row.getByTitle('Edit').click();
  await page.getByLabel('Subtasks').fill('Review, Draft, New step');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks'))[0]);
  expect(saved.subtasks).toEqual([
    { id: 13, title: 'Review', done: true },
    { id: 12, title: 'Draft', done: false },
    { id: 1, title: 'New step', done: false },
  ]);
  await row.getByTitle('View').click();
  await expect(page.getByRole('button', { name: /Review/ })).toHaveText('✓Review');
  await expect(page.getByRole('button', { name: /Draft/ })).toHaveText('○Draft');
  await expect(page.getByRole('button', { name: /New step/ })).toHaveText('○New step');
});

test('Ready Tasks filters dependencies across the whole workspace and updates after completion', async ({page}) => {
  const workspace = [
    task(0, 'Prepare notes', ''),
    {...task(1, 'Submit report', '2026-10-14', false, 'High'), dependsOn:'0'},
    {...task(2, 'Review report', '2026-10-15'), dependsOn:1},
    task(3, 'Already finished', '2026-10-14', true),
    {...task(4, 'Independent study', '2026-10-15'), dependsOn:3},
    {...task(5, 'Removed prerequisite', '2026-10-16', false, 'High'), dependsOn:'removed'},
  ];
  await openWorkspace(page, workspace);
  const before = await page.evaluate(() => localStorage.getItem('taskflow-tasks'));
  await expect(nav(page, 'Ready Tasks')).toContainText('3', {timeout: 2500});
  await nav(page, 'Ready Tasks').click();
  await expect(page.getByRole('heading', {name:'Ready Tasks'})).toBeVisible();
  await expect(listTitles(page)).toHaveText(['Independent study','Removed prerequisite','Prepare notes']);
  await expect(filter(page, 'Completed')).toHaveCount(0);
  await page.getByRole('button', {name:'Sort: Due date'}).click();
  await expect(listTitles(page)).toHaveText(['Removed prerequisite','Independent study','Prepare notes']);
  await page.getByRole('button', {name:'Sort: Priority'}).click();
  await search(page).fill('report');
  await expect(listTitles(page)).toHaveCount(0);
  await search(page).clear();
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(before);
  await page.locator('.task-list article').filter({hasText:'Prepare notes'}).locator('.check').click();
  await expect(listTitles(page)).toHaveText(['Submit report','Independent study','Removed prerequisite']);
  await page.locator('.task-list article').filter({hasText:'Submit report'}).locator('.check').click();
  await expect(listTitles(page)).toHaveText(['Review report','Independent study','Removed prerequisite']);
  await nav(page, 'All Tasks').click();
  await page.locator('.task-list article').filter({hasText:'Submit report'}).locator('.check').click();
  await nav(page, 'Ready Tasks').click();
  await expect(listTitles(page)).toHaveText(['Submit report','Independent study','Removed prerequisite']);
});

async function openBeforeMidnight(page) {
  await page.clock.install({ time: new Date('2026-10-15T18:59:50Z') });
  await page.addInitScript(value => {
    localStorage.setItem('taskflow-tasks', JSON.stringify(value));
  }, fixtures);
  await page.goto('/');
}

test('idle Upcoming view reclassifies yesterday at local midnight without saving', async ({ page }) => {
  await openBeforeMidnight(page);
  await nav(page, 'Upcoming').click();
  await expect(listTitles(page)).toHaveText(['Today study', 'Near project', 'Far project']);
  const before = await page.evaluate(() => localStorage.getItem('taskflow-tasks'));
  await page.clock.fastForward(11000); // October 16, 00:00:01 in Asia/Karachi.
  await expect(listTitles(page)).toHaveText(['Near project', 'Far project']);
  await expect(nav(page, 'Overdue')).toContainText('2');
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(before);
});

test('idle calendar advances its current-day highlight and retains the selected month', async ({ page }) => {
  await openBeforeMidnight(page);
  await nav(page, 'Calendar').click();
  await expect(page.locator('.today-cell .day-number')).toContainText('15');
  const month = await page.locator('.calendar-title h2').textContent();
  const before = await page.evaluate(() => localStorage.getItem('taskflow-tasks'));
  await page.clock.fastForward(11000);
  await expect(page.locator('.today-cell .day-number')).toContainText('16');
  await expect(page.locator('.calendar-title h2')).toHaveText(month);
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(before);
});

test('returning focus rechecks the date after a suspended clock jump', async ({ page }) => {
  await openBeforeMidnight(page);
  await nav(page, 'Overdue').click();
  await expect(listTitles(page)).toHaveText(['Late project']);
  const before = await page.evaluate(() => localStorage.getItem('taskflow-tasks'));
  // Jump the system clock without advancing scheduled timers.
  await page.clock.setSystemTime(new Date('2026-10-16T07:00:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(listTitles(page)).toHaveText(['Late project', 'Today study']);
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(before);
});

test('workspace shortcuts cannot discard unsaved task edits or focus the background', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'All Tasks').click();
  await page.locator('article.task').filter({ hasText: 'Near project' }).getByTitle('Edit').click();
  const title = page.getByPlaceholder('What needs to be done?');
  await title.fill('Unsaved revised project');
  const save = page.getByRole('button', { name: 'Save Changes' });
  await save.focus();
  await page.keyboard.press('/');
  await expect(save).toBeFocused();
  await page.keyboard.press('n');
  await expect(page.getByRole('heading', { name: 'Edit task' })).toBeVisible();
  await expect(title).toHaveValue('Unsaved revised project');
  await save.click();
  await expect(page.getByRole('heading', { name: 'Unsaved revised project' })).toBeVisible();
});

test('delete confirmation cannot open another task editor using a shortcut', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'All Tasks').click();
  await page.locator('article.task').filter({ hasText: 'Near project' }).getByTitle('Delete').click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).focus();
  await page.keyboard.press('n');
  await expect(page.locator('.modal')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Delete task?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.modal')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual(fixtures);
});

test('unmodified workspace shortcuts still work outside dialogs', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'All Tasks').click();
  await page.keyboard.press('n');
  await expect(page.getByRole('heading', { name: 'Create new task' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('/');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('near');
  await expect(search(page)).toHaveValue('near');
});

test('task editor keeps Tab inside and returns focus to its trigger', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'All Tasks').click();
  const trigger = page.locator('article.task').filter({hasText:'Near project'}).getByTitle('Edit');
  await trigger.click();
  const modal = page.locator('.modal');
  const title = modal.getByPlaceholder('What needs to be done?');
  await expect(title).toBeFocused();
  await expect(page.getByRole('dialog', {name:'Edit task'})).toBeVisible();
  await expect(page.locator('main')).toHaveAttribute('inert','');
  await expect(page.locator('aside')).toHaveAttribute('inert','');
  await title.fill('Unsaved title');
  const close = modal.locator('.modal-head button');
  const save = modal.getByRole('button', {name:'Save Changes'});
  await save.focus();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(save).toBeFocused();
  await expect(title).toHaveValue('Unsaved title');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual(fixtures);
});

test('delete confirmation moves keyboard focus away from background task actions', async ({ page }) => {
  await openWorkspace(page);
  await nav(page, 'All Tasks').click();
  const trigger = page.locator('article.task').filter({hasText:'Near project'}).getByTitle('Delete');
  await trigger.click();
  const modal = page.locator('.modal.confirm');
  const cancel = modal.getByRole('button', {name:'Cancel'});
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(modal.getByRole('button', {name:'Delete Task'})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(modal.locator('.modal-head button')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(modal.getByRole('button', {name:'Delete Task'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')))).toEqual(fixtures);
});

test('task detail focus remains inside through editing and completion that removes a Ready row', async ({ page }) => {
  await openWorkspace(page, [task(1,'One ready task','')]);
  await nav(page, 'Ready Tasks').click();
  const trigger = page.locator('article.task').getByTitle('View');
  await trigger.click();
  const detail = page.locator('.modal.detail');
  const close = detail.locator('.modal-head button');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(detail.getByRole('button', {name:'Complete Task'})).toBeFocused();
  await detail.getByRole('button', {name:'Edit Task'}).click();
  await expect(page.getByPlaceholder('What needs to be done?')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await detail.getByRole('button', {name:'Complete Task'}).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(page.getByRole('button', {name:'New Task',exact:true})).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks'))[0].done)).toBe(true);
});

test('ambiguous legacy checklist IDs cannot silently change multiple saved items', async ({ page }) => {
  const broken = [{ ...task(1, 'Ambiguous legacy checklist', '2026-10-15'), subtasks: [
    { id: 7, title: 'Alpha', done: false }, { id: 7, title: 'Beta', done: false },
  ] }];
  const raw = JSON.stringify(broken);
  await openWorkspace(page, broken);
  await nav(page, 'All Tasks').click();
  // A legacy duplicate would render two clickable controls and using one
  // toggles both saved items. The invalid workspace must be locked instead.
  await expect(page.getByRole('alert')).toContainText('Saved tasks could not be read', { timeout: 2000 });
  await expect(listTitles(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('Must not overwrite');
  await expect(page.getByRole('button', { name: 'Create Task' })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(raw);
});

test('independent valid checklist identities toggle only the selected item', async ({ page }) => {
  const valid = [{ ...task(1, 'Valid checklist', '2026-10-15'), subtasks: [
    { id: 0, title: 'Alpha', done: false }, { id: '7', title: 'Beta', done: false },
  ] }, { ...task(2, 'Other task', '2026-10-15'), subtasks: [
    { id: 0, title: 'Gamma', done: false },
  ] }];
  await openWorkspace(page, valid);
  await nav(page, 'All Tasks').click();
  await page.locator('article.task').filter({ has: page.getByRole('heading', { name: 'Valid checklist' }) }).getByTitle('View').click();
  await page.getByRole('button', { name: /Alpha/ }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('taskflow-tasks')));
  expect(saved).toEqual([{ ...valid[0], subtasks: [{ ...valid[0].subtasks[0], done: true }, valid[0].subtasks[1]] }, valid[1]]);
});

for (const [name, metadata] of [
  ['array prerequisite', { dependsOn: [0] }],
  ['non-coercible object prerequisite', { dependsOn: { toString: null } }],
  ['boolean successor', { nextOccurrenceId: false }],
]) {
  test(`legacy ${name} is locked rather than being used as a task link`, async ({ page }) => {
    const broken = [task(0,'Unfinished prerequisite','2026-10-15'),
      { ...task(1,'Legacy repeating task','2026-10-15'), recurring: 'Daily', ...metadata }];
    const raw = JSON.stringify(broken);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await openWorkspace(page, broken);
    await expect(page.getByRole('alert')).toContainText('Saved tasks could not be read', { timeout: 2000 });
    await nav(page, 'All Tasks').click();
    await expect(listTitles(page)).toHaveCount(0);
    await page.getByRole('button', {name:'New Task'}).click();
    await page.getByPlaceholder('What needs to be done?').fill('Do not overwrite');
    await expect(page.getByRole('button', {name:'Create Task'})).toBeDisabled();
    expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(raw);
    expect(errors).toEqual([]);
  });
}

test('search finds displayed tags and checklist items without bypassing view filters', async ({page}) => {
  const rows = [
    {...task(1,'Prepare release','2026-10-15'), tags:['Urgent Review'], subtasks:[{id:1,title:'Draft outline',done:false}]},
    {...task(2,'Publish notes','2026-10-16',true), tags:['Urgent Review'], subtasks:[{id:1,title:'Check figures',done:true}]},
    {...task(3,'Review release','2026-10-14'), tags:['Urgent Review'], dependsOn:1},
    {...task(4,'Untitled research',''), subtasks:[{id:1,title:'Check figures',done:true}]},
  ];
  await openWorkspace(page, rows);
  const saved = await page.evaluate(() => localStorage.getItem('taskflow-tasks'));
  await search(page).fill('#URGENT review');
  await expect(page.locator('.dashboard-grid h3')).toHaveText(['Prepare release']);
  await nav(page,'All Tasks').click();
  await expect(listTitles(page)).toHaveText(['Review release','Prepare release','Publish notes']);
  await filter(page,'Completed').click();
  await expect(listTitles(page)).toHaveText(['Publish notes']);
  await nav(page,'Ready Tasks').click();
  await expect(listTitles(page)).toHaveText(['Prepare release']);
  await search(page).fill('  check FIGURES ');
  await expect(listTitles(page)).toHaveText(['Untitled research']);
  await nav(page,'Calendar').click();
  await expect(page.locator('.calendar-task')).toHaveText(['✓Publish notes']);
  await expect(page.locator('.calendar-title span')).toHaveText('1 task this month');
  await search(page).fill('draft outline');
  await expect(page.locator('.calendar-task')).toHaveText(['•Prepare release']);
  expect(await page.evaluate(() => localStorage.getItem('taskflow-tasks'))).toBe(saved);
});

test('checklist text search finds completed checklist items even on an active task', async ({page}) => {
  await openWorkspace(page, [
    {...task(1,'Research report','2026-10-15'), subtasks:[{id:1,title:'Check citations',done:true}]},
    task(2,'Prepare notes','2026-10-15'),
  ]);
  await nav(page,'All Tasks').click();
  await search(page).fill('check citations');
  await expect(listTitles(page)).toHaveText(['Research report']);
  await filter(page,'Completed').click();
  await expect(listTitles(page)).toHaveCount(0);
  await filter(page,'Active').click();
  await expect(listTitles(page)).toHaveText(['Research report']);
});
