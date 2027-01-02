import { readyTasks } from './dependencies.js';

const priorities = ['High', 'Medium', 'Low'];

export function statusFilters(page) {
  if (page === 'upcoming' || page === 'overdue' || page === 'ready') return [];
  if (page === 'dashboard') return ['All', 'Active', 'Completed'];
  return ['All', 'Active', 'Completed', 'Overdue'];
}

function dueOrder(a, b) {
  if (!a.due) return b.due ? 1 : 0;
  if (!b.due) return -1;
  return a.due.localeCompare(b.due);
}

function matchesSearch(task, text) {
  if (!text) return true;
  // Preserve existing title/notes/category search and also index each saved
  // tag and checklist title. Include the hash that the dashboard displays.
  if ([task.title, task.notes, task.category].join(' ').toLowerCase().includes(text)) return true;
  return (task.tags ?? []).some(tag => ('#' + tag).toLowerCase().includes(text)) ||
    (task.subtasks ?? []).some(subtask => subtask.title.toLowerCase().includes(text));
}

export function visibleTasks(tasks, { page, filter, query, sort, today }) {
  const text = query.trim().toLowerCase();
  const status = statusFilters(page).includes(filter) ? filter : 'All';
  const candidates = page === 'ready' ? readyTasks(tasks) : tasks;
  return candidates.filter(t => {
    if (page === 'upcoming' && (t.done || !t.due || t.due < today)) return false;
    if (page === 'overdue' && (t.done || !t.due || t.due >= today)) return false;
    if (status === 'Active' && t.done) return false;
    if (status === 'Completed' && !t.done) return false;
    if (status === 'Overdue' && (t.done || !t.due || t.due >= today)) return false;
    return matchesSearch(t, text);
  }).sort((a, b) => {
    if (sort === 'priority') {
      const rank = priority => {
        const i = priorities.indexOf(priority);
        return i === -1 ? priorities.length : i;
      };
      return rank(a.priority) - rank(b.priority) || dueOrder(a, b);
    }
    return dueOrder(a, b);
  });
}
