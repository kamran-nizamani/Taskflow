// JSON.parse accepts duplicate names and silently keeps the last value.
// Check the original text before callers use the parsed snapshot.
export class DuplicateJsonMemberError extends Error {
  constructor() {
    super('Saved data contains a duplicate JSON member.');
  }
}

export function parseUniqueJson(text) {
  const value = JSON.parse(text); // validate syntax before scanning
  const objects = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      objects.push(new Set());
    } else if (text[i] === '}') {
      objects.pop();
    } else if (text[i] === '"') {
      const start = i;
      // Skip escaped characters and entire string literals.
      for (i++; i < text.length; i++) {
        if (text[i] === '\\') i++;
        else if (text[i] === '"') break;
      }
      let next = i + 1;
      while (next < text.length && /[ \t\r\n]/.test(text[next])) next++;
      if (text[next] !== ':') continue;
      const key = JSON.parse(text.slice(start, i + 1));
      const names = objects[objects.length - 1];
      if (names.has(key)) throw new DuplicateJsonMemberError();
      names.add(key);
    }
  }
  return value;
}
