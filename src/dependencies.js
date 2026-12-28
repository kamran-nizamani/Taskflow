// Zero is a valid numeric task ID; only nullish and empty values mean no link.
export const hasPrerequisite = id => id != null && id !== '';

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
