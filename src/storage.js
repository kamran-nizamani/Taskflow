const READ_ERROR = 'Saved tasks could not be read. Existing browser data was left untouched. Reload after restoring access.';
const CONFLICT_ERROR = 'Saved tasks changed in another tab or window. No changes were written. Copy any unsaved edits, then reload to see the latest tasks.';
const WRITE_ERROR = 'Could not save tasks. Previous saved tasks are unchanged; free browser storage or restore access and retry.';

function validTask(task) {
  return task && typeof task === 'object' &&
    ((typeof task.id === 'number' && Number.isSafeInteger(task.id)) ||
      (typeof task.id === 'string' && task.id.length > 0)) &&
    typeof task.title === 'string' &&
    typeof task.priority === 'string' &&
    typeof task.category === 'string' &&
    typeof task.done === 'boolean' &&
    ['notes', 'due', 'recurring'].every(key => task[key] == null || typeof task[key] === 'string') &&
    (task.tags == null || (Array.isArray(task.tags) && task.tags.every(tag => typeof tag === 'string'))) &&
    (task.subtasks == null || (Array.isArray(task.subtasks) && task.subtasks.every(sub =>
      sub && typeof sub.title === 'string' && (typeof sub.id === 'number' || typeof sub.id === 'string') &&
      typeof sub.done === 'boolean')));
}

// Only a missing key starts the sample workspace. Never replace unreadable data.
export function loadTasks(read, seed) {
  try {
    const raw = read();
    if (raw === null) return { tasks: seed, raw, locked: false, error: '' };
    const tasks = JSON.parse(raw);
    if (!Array.isArray(tasks) || !tasks.every(validTask) ||
      new Set(tasks.map(task => String(task.id))).size !== tasks.length) throw new Error('Invalid tasks');
    return { tasks, raw, locked: false, error: '' };
  } catch {
    return { tasks: [], locked: true, error: READ_ERROR };
  }
}

// Return new state only after the browser confirms the write.
export function storeTasks(current, tasks, read, write) {
  if (current.locked) return current;
  try {
    // Detect a newer saved snapshot before changing it. This is a stale-tab
    // check, not a cross-tab atomic transaction or automatic merge.
    if (read() !== current.raw) return { ...current, locked: true, error: CONFLICT_ERROR };
    const raw = JSON.stringify(tasks);
    write(raw);
    return { tasks, raw, locked: false, error: '' };
  } catch {
    return { ...current, error: WRITE_ERROR };
  }
}
