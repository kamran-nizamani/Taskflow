import { loadTasks } from './storage.js';
import { DuplicateJsonMemberError, parseUniqueJson } from './uniqueJson.js';

export const MAX_BACKUP_BYTES = 4 * 1024 * 1024;
const FORMAT = 'taskflow';
const VERSION = 1;
const validId = id => (typeof id === 'number' && Number.isSafeInteger(id)) ||
  (typeof id === 'string' && id.length > 0);

// Share the existing storage validator without changing legacy load behavior.
// Validate additional metadata consumed by completion and checklist operations.
function validateTasks(tasks) {
  const result = loadTasks(() => JSON.stringify(tasks), []);
  if (result.locked || !Array.isArray(tasks) || tasks.some(task =>
    (task.dependsOn != null && task.dependsOn !== '' && !validId(task.dependsOn)) ||
    (task.nextOccurrenceId != null && !validId(task.nextOccurrenceId)) ||
    (task.monthlyAnchorDay != null && (!Number.isInteger(task.monthlyAnchorDay) ||
      task.monthlyAnchorDay < 1 || task.monthlyAnchorDay > 31)) ||
    (task.subtasks && (task.subtasks.some(sub => !validId(sub.id)) ||
      new Set(task.subtasks.map(sub => String(sub.id))).size !== task.subtasks.length))
  )) throw new Error('Invalid task data in backup.');
  return tasks;
}

export function serializeBackup(tasks) {
  validateTasks(tasks);
  const text = JSON.stringify({ format: FORMAT, version: VERSION, tasks });
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) {
    throw new Error('Backup exceeds the 4 MiB limit.');
  }
  return text;
}

export function parseBackup(bytes) {
  if (bytes.byteLength > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the 4 MiB limit.');
  let backup;
  try {
    backup = parseUniqueJson(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch (error) {
    if (error instanceof DuplicateJsonMemberError) throw new Error('Backup contains a duplicate JSON member.');
    throw new Error('Backup is not valid UTF-8 JSON.');
  }
  if (backup?.format !== FORMAT || backup.version !== VERSION || !Array.isArray(backup.tasks)) {
    throw new Error('Unsupported TaskFlow backup format or version.');
  }
  return validateTasks(backup.tasks);
}
