// Zero is a valid numeric task ID; only nullish and empty values mean no link.
export const hasPrerequisite = id => id != null && id !== '';

// A removed prerequisite has never blocked completion. Use the same
// direct-link rule for completion and for lists of actionable tasks.
export const unfinishedTaskIds = tasks => new Set(
  tasks.filter(task => !task.done).map(task => String(task.id))
);
export const hasBlockingPrerequisite = (task, unfinishedIds) =>
  hasPrerequisite(task.dependsOn) && unfinishedIds.has(String(task.dependsOn));

export function readyTasks(tasks) {
  const unfinishedIds = unfinishedTaskIds(tasks);
  return tasks.filter(task => !task.done && !hasBlockingPrerequisite(task, unfinishedIds));
}

// A task can have one prerequisite. Reject chains that revisit any task,
// including an already cyclic chain loaded from older browser storage.
export function hasDependencyCycle(tasks, taskId, prerequisiteId) {
  const byId = new Map(tasks.map(task => [String(task.id), task]));
  const visited = new Set(taskId == null ? [] : [String(taskId)]);
  let current = prerequisiteId;
  while (hasPrerequisite(current)) {
    const key = String(current);
    if (visited.has(key)) return true;
    visited.add(key);
    current = byId.get(key)?.dependsOn;
  }
  return false;
}
