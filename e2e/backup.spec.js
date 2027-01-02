import { test, expect } from '@playwright/test';

const key = 'taskflow-tasks';
const original = [{ id: 1, title: 'Original task', notes: 'Local note', priority: 'Medium',
  category: 'Study', done: false, tags: [], subtasks: [] }];
const replacement = [{ ...original[0], id: 2, title: 'Restored task', notes: 'نئون ڪم',
  due: '2026-12-31', recurring: 'Monthly', monthlyAnchorDay: 31,
  subtasks: [{ id: 7, title: 'Read', done: true }] }];
const file = tasks => ({ name: 'taskflow.json', mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({ format: 'taskflow', version: 1, tasks })) });
async function open(page) {
  await page.goto('/');
  await page.evaluate(({ key, original }) => localStorage.setItem(key, JSON.stringify(original)), { key, original });
  await page.reload();
  await page.locator('nav').getByRole('button', { name: 'All Tasks' }).click();
  await page.getByPlaceholder('Search tasks...').fill('no matching task');
  await expect(page.locator('.task-list h3')).toHaveText(['No tasks found']);
  await page.getByRole('button', { name: 'Backup & restore' }).click();
  return page.getByRole('dialog', { name: 'Backup & restore' });
}
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);

test('exports the unfiltered workspace and restores only after explicit confirmation', async ({ page }) => {
  const dialog = await open(page);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download backup' }).click();
  const path = await (await download).path();
  const { readFile } = await import('node:fs/promises');
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ format: 'taskflow', version: 1, tasks: original });
  await dialog.getByLabel('Choose backup file').setInputFiles(file(replacement));
  await expect(dialog.getByText('Replace 1 current task(s) with 1 backup task(s).')).toBeVisible();
  expect(await stored(page)).toEqual(original);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(await stored(page)).toEqual(original);
  await page.getByRole('button', { name: 'Backup & restore' }).click();
  await dialog.getByLabel('Choose backup file').setInputFiles(file(replacement));
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await page.locator('nav').getByRole('button', { name: 'All Tasks' }).click();
  await expect(page.locator('.task-list h3')).toHaveText(['Restored task']);
  expect(await stored(page)).toEqual(replacement);
});
test('rejects invalid data and blocks restore after another tab changes storage', async ({ page }) => {
  const dialog = await open(page);
  await dialog.getByLabel('Choose backup file').setInputFiles(file([{ ...original[0], title: 123 }]));
  await expect(dialog.getByRole('alert')).toContainText('Invalid task data');
  await expect(dialog.getByRole('button', { name: 'Replace tasks' })).toBeDisabled();
  expect(await stored(page)).toEqual(original);
  await dialog.getByLabel('Choose backup file').setInputFiles(file(replacement));
  await expect(dialog.getByRole('button', { name: 'Replace tasks' })).toBeEnabled();
  const newer = [{ ...original[0], title: 'Newer changes' }];
  await page.evaluate(({ key, newer }) => localStorage.setItem(key, JSON.stringify(newer)), { key, newer });
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Saved tasks changed');
  expect(await stored(page)).toEqual(newer);
  await expect(dialog.getByRole('button', { name: 'Replace tasks' })).toBeDisabled();
});

test('empty backup requires confirmation and a failed restore can be retried without losing tasks', async ({ page }) => {
  const dialog = await open(page);
  await dialog.getByLabel('Choose backup file').setInputFiles(file([]));
  await expect(dialog.getByText('Replace 1 current task(s) with 0 backup task(s).')).toBeVisible();
  expect(await stored(page)).toEqual(original);
  await page.evaluate(key => {
    const originalSet = Storage.prototype.setItem;
    window.restoreStorageWrites = () => { Storage.prototype.setItem = originalSet; };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return originalSet.call(this, name, value);
    };
  }, key);
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Could not save tasks');
  expect(await stored(page)).toEqual(original);
  await page.evaluate(() => window.restoreStorageWrites());
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await stored(page)).toEqual([]);
  await page.reload();
  await expect(page.locator('.stats strong').first()).toHaveText('0');
});

test('unreadable storage stays locked and backup controls cannot overwrite it', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(key => localStorage.setItem(key, '{broken'), key);
  await page.reload();
  await page.getByRole('button', { name: 'Backup & restore' }).click();
  const dialog = page.getByRole('dialog', { name: 'Backup & restore' });
  await expect(dialog.getByRole('alert')).toContainText('left untouched');
  await expect(dialog.getByRole('button', { name: 'Download backup' })).toBeDisabled();
  await expect(dialog.getByLabel('Choose backup file')).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Replace tasks' })).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe('{broken');
});

test('creating and repeating tasks after restore never reuses a string task identity', async ({ page }) => {
  const tick = 1234567890123;
  const legacy = [{ ...original[0], id: String(tick), title: 'String identity' },
    { ...original[0], id: 9, title: 'Daily fixture', due: '2026-12-31', recurring: 'Daily' }];
  const dialog = await open(page);
  await dialog.getByLabel('Choose backup file').setInputFiles(file(legacy));
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog).toHaveCount(0);
  // Freeze only the ID source; use the actual task interface and storage.
  await page.evaluate(tick => { Date.now = () => tick; }, tick);
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('New fixture');
  await page.getByRole('button', { name: 'Create Task' }).click();
  await expect(page.getByRole('heading', { name: 'New fixture' })).toBeVisible();
  const recurring = page.locator('article.task').filter({ has: page.getByRole('heading', { name: 'Daily fixture' }) });
  await recurring.locator('button.check').click();
  const tasks = await stored(page);
  expect(tasks).toHaveLength(4);
  expect(new Set(tasks.map(task => String(task.id))).size).toBe(4);
  expect(tasks.find(task => task.title === 'New fixture').id).toBe(tick + 1);
  expect(tasks.find(task => task.id === 9).nextOccurrenceId).toBe(tick + 2);
  await page.reload();
  await page.locator('nav').getByRole('button', { name: 'All Tasks' }).click();
  await expect(page.getByRole('heading', { name: 'New fixture' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'String identity' })).toBeVisible();
  await expect(page.locator('article.task')).toHaveCount(4);
});

test('restored numeric zero prerequisites block completion and survive editing', async ({ page }) => {
  const tasks = [{ ...original[0], id: 0, title: 'Zero prerequisite' },
    { ...original[0], id: 2, title: 'Dependent fixture', dependsOn: 0 }];
  const dialog = await open(page);
  await dialog.getByLabel('Choose backup file').setInputFiles(file(tasks));
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog).toHaveCount(0);
  const dependent = page.locator('article.task').filter({ has: page.getByRole('heading', { name: 'Dependent fixture' }) });
  const prerequisite = page.locator('article.task').filter({ has: page.getByRole('heading', { name: 'Zero prerequisite' }) });
  await dependent.locator('button.check').click();
  await expect(page.getByText('Complete the prerequisite first')).toBeVisible();
  expect((await stored(page)).find(t => t.id === 2).done).toBe(false);
  await dependent.getByTitle('View').click();
  await expect(page.locator('.detail-grid')).toContainText('Zero prerequisite');
  await page.getByRole('button', { name: 'Edit Task' }).click();
  await expect(page.getByLabel('Depends on')).toHaveValue('0');
  await page.getByPlaceholder('Add some details...').fill('Edited notes');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  expect(String((await stored(page)).find(t => t.id === 2).dependsOn)).toBe('0');
  await page.reload();
  await page.locator('nav').getByRole('button', { name: 'All Tasks' }).click();
  await dependent.locator('button.check').click();
  await expect(page.getByText('Complete the prerequisite first')).toBeVisible();
  await prerequisite.locator('button.check').click();
  await dependent.locator('button.check').click();
  expect((await stored(page)).find(t => t.id === 2).done).toBe(true);
});

test('backup confirmation stays modal for keyboard users and restores trigger focus', async ({ page }) => {
  const dialog = await open(page);
  const trigger = page.getByRole('button', { name: 'Backup & restore' });
  const close = dialog.getByRole('button', { name: 'Close backup dialog' });
  await expect(close).toBeFocused();
  await dialog.getByLabel('Choose backup file').setInputFiles(file(replacement));
  await expect(dialog.getByRole('button', { name: 'Replace tasks' })).toBeEnabled();
  // Both directions must remain inside the confirmation, including the enabled
  // replacement button. No background task edit can be opened from the keyboard.
  for (const keypress of ['Shift+Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(keypress);
    expect(await dialog.evaluate(node => node.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('n');
  await expect(page.getByRole('heading', { name: 'Create new task' })).toHaveCount(0);
  expect(await stored(page)).toEqual(original);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(close).toBeFocused();
  await dialog.getByLabel('Choose backup file').setInputFiles(file(replacement));
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await stored(page)).toEqual(replacement);
});

test('backup keyboard focus survives disabled controls during a read and storage conflict', async ({ page }) => {
  const dialog = await open(page);
  const close = dialog.getByRole('button', { name: 'Close backup dialog' });
  const choose = dialog.getByLabel('Choose backup file');
  // Delay only the real local file read so the disabled-input state is observable.
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      await new Promise(resolve => { window.finishBackupRead = resolve; });
      return read.call(this);
    };
  });
  await choose.focus();
  await choose.setInputFiles(file(replacement));
  await expect(choose).toBeDisabled();
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.evaluate(() => window.finishBackupRead());
  const replace = dialog.getByRole('button', { name: 'Replace tasks' });
  await expect(replace).toBeEnabled();
  const newer = [{ ...original[0], title: 'Other tab changed tasks' }];
  await page.evaluate(({ key, newer }) => localStorage.setItem(key, JSON.stringify(newer)), { key, newer });
  await replace.focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('alert')).toContainText('Saved tasks changed');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(await stored(page)).toEqual(newer);
});

test('duplicate backup task lists cannot hide a nonempty import behind an empty preview', async ({ page }) => {
  const dialog = await open(page);
  const raw = '{"format":"taskflow","version":1,"tasks":' + JSON.stringify(replacement) + ',"\\u0074asks":[]}';
  await dialog.getByLabel('Choose backup file').setInputFiles({ name: 'ambiguous.json',
    mimeType: 'application/json', buffer: Buffer.from(raw) });
  await expect(dialog.getByRole('alert')).toContainText('duplicate JSON member', { timeout: 2000 });
  await expect(dialog.getByRole('button', { name: 'Replace tasks' })).toBeDisabled();
  expect(await stored(page)).toEqual(original);
  // A subsequent valid import can still be previewed and explicitly restored.
  await dialog.getByLabel('Choose backup file').setInputFiles(file(replacement));
  await expect(dialog.getByText('Replace 1 current task(s) with 1 backup task(s).')).toBeVisible();
  await dialog.getByRole('button', { name: 'Replace tasks' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await stored(page)).toEqual(replacement);
});

test('duplicate members in legacy browser storage cannot be overwritten by a normal edit', async ({ page }) => {
  await page.goto('/');
  const raw = '[{"title":"Lost title",' + JSON.stringify(original[0]).slice(1) + ']';
  await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Saved tasks could not be read', { timeout: 2000 });
  await page.getByRole('button', { name: 'New Task' }).click();
  await page.getByPlaceholder('What needs to be done?').fill('Do not overwrite');
  await expect(page.getByRole('button', { name: 'Create Task' })).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(raw);
});
