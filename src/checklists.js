// Keep the raw editor text until submit so typing a comma or trailing space
// does not immediately rewrite the controlled input.
export function parseCommaList(text) {
  return text.split(',').map(item => item.trim()).filter(Boolean);
}

export function reconcileSubtasks(previous, text) {
  // An unrelated task edit must not rewrite existing checklist records.
  if (text === previous.map(item => item.title).join(', ')) return previous;
  const byTitle = new Map();
  const usedIds = new Set(previous.map(item => String(item.id)));
  for (const item of previous) {
    if (!byTitle.has(item.title)) byTitle.set(item.title, []);
    byTitle.get(item.title).push(item);
  }
  let nextId = 1;
  return parseCommaList(text).map(title => {
    // Match duplicate titles in their original order, once per occurrence.
    const existing = byTitle.get(title)?.shift();
    if (existing) return existing;
    while (usedIds.has(String(nextId))) nextId++;
    const id = nextId++;
    usedIds.add(String(id));
    return { id, title, done: false };
  });
}
