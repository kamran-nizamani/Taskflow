import { nextOccurrence } from './dates.js';
import { hasPrerequisite } from './dependencies.js';

// Storage treats numeric and string forms of the same ID as one identity.
// Also reserve deleted task references to avoid accidentally reattaching
// a prerequisite or successor link to a newly created, unrelated task.
export function allocateTaskId(tasks, makeId = () => Date.now()) {
  const reserved = new Set();
  for (const task of tasks) {
    for (const id of [task.id, task.dependsOn, task.nextOccurrenceId]) {
      if (id != null && id !== '') reserved.add(String(id));
    }
  }
  let id = makeId();
  if (!Number.isSafeInteger(id)) id = 1;
  while (reserved.has(String(id))) {
    id = id === Number.MAX_SAFE_INTEGER ? 1 : id + 1;
  }
  return id;
}

// Reopening an occurrence must not silently create or remove its successor.
export function toggleCompletion(tasks, id, makeId = () => Date.now()) {
  const task = tasks.find(t => t.id === id);
  if (!task) return { tasks, status: 'missing' };
  if (!task.done && hasPrerequisite(task.dependsOn)) {
    const dependency = tasks.find(t => String(t.id) === String(task.dependsOn));
    if (dependency && !dependency.done) return { tasks, status: 'blocked' };
  }
  const update = patch => tasks.map(t => t.id === id ? { ...t, ...patch } : t);
  if (task.done) return { tasks: update({ done: false }), status: 'reopened' };
  if (!task.recurring || task.recurring === 'None' || task.nextOccurrenceId != null) {
    return { tasks: update({ done: true }), status: 'completed' };
  }
  const next = nextOccurrence(task);
  if (!next.due || next.due === task.due) {
    return { tasks: update({ done: true }), status: 'missing-date' };
  }
  const nextId = allocateTaskId(tasks, makeId);
  const successor = {
    ...task, ...next, id: nextId, done: false,
    nextOccurrenceId: undefined,
    subtasks: (task.subtasks || []).map(s => ({ ...s, done: false })),
    dependsOn: '',
  };
  return {
    tasks: [successor, ...update({ done: true, nextOccurrenceId: nextId })],
    status: 'recurring',
  };
}
