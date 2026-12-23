import { nextOccurrence } from './dates.js';

// Reopening an occurrence must not silently create or remove its successor.
export function toggleCompletion(tasks, id, makeId = () => Date.now()) {
  const task = tasks.find(t => t.id === id);
  if (!task) return { tasks, status: 'missing' };
  if (!task.done && task.dependsOn) {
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
  let nextId = makeId();
  while (tasks.some(t => t.id === nextId)) nextId++;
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
