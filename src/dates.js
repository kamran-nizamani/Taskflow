export function localDateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return String(date.getFullYear()).padStart(4, '0') + '-' + month + '-' + day;
}

// Keep the intended day from the series, rather than drifting after February.
export function nextOccurrence(task) {
  const { due, recurring, monthlyAnchorDay } = task;
  if (!due || recurring === 'None') return { due, monthlyAnchorDay: undefined };
  const date = new Date(`${due}T00:00:00`);
  if (Number.isNaN(date.getTime()) || localDateKey(date) !== due) {
    return { due, monthlyAnchorDay: undefined };
  }
  if (recurring === 'Monthly') {
    const anchor = Number.isInteger(monthlyAnchorDay) && monthlyAnchorDay >= 1 && monthlyAnchorDay <= 31
      ? monthlyAnchorDay
      : date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    const monthEnd = new Date(date);
    monthEnd.setMonth(monthEnd.getMonth() + 1, 0);
    date.setDate(Math.min(anchor, monthEnd.getDate()));
    return { due: localDateKey(date), monthlyAnchorDay: anchor };
  }
  if (recurring === 'Daily') date.setDate(date.getDate() + 1);
  if (recurring === 'Weekdays') {
    do {
      date.setDate(date.getDate() + 1);
    } while (date.getDay() === 0 || date.getDay() === 6);
  }
  if (recurring === 'Weekly') date.setDate(date.getDate() + 7);
  return { due: localDateKey(date), monthlyAnchorDay: undefined };
}

export function monthlyAnchorAfterEdit(task, form) {
  // Editing other fields leaves the series intact. A new date/rule starts a new series.
  return task.recurring === 'Monthly' && form.recurring === 'Monthly' && task.due === form.due
    ? task.monthlyAnchorDay
    : undefined;
}

// Schedule close to local midnight without assuming every day has 24 hours.
// Recheck periodically as wall-clock time or the system timezone may change.
export function localDayCheckDelay(now = new Date()) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(1, Math.min(60_000, next.getTime() - now.getTime()));
}
