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
