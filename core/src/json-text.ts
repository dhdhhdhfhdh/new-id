export interface TextRange {
  start: number;
  end: number;
}

const isWhitespace = (char: string): boolean =>
  char === " " || char === "\t" || char === "\n" || char === "\r";

function skipWhitespace(text: string, start: number): number {
  let cursor = start;
  while (cursor < text.length && isWhitespace(text[cursor]!)) cursor += 1;
  return cursor;
}

function stringRange(text: string, start: number): TextRange {
  if (text[start] !== '"') throw new Error("Expected a JSON string.");
  let cursor = start + 1;
  while (cursor < text.length) {
    const char = text[cursor]!;
    if (char === '"') {
      const end = cursor + 1;
      JSON.parse(text.slice(start, end));
      return { start, end };
    }
    if (char === "\\") cursor += 1;
    cursor += 1;
  }
  throw new Error("Unterminated JSON string.");
}

export function valueRange(text: string, start: number): TextRange {
  const cursor = skipWhitespace(text, start);
  const first = text[cursor];
  if (first === '"') return stringRange(text, cursor);

  if (first === "{") {
    let next = skipWhitespace(text, cursor + 1);
    if (text[next] === "}") return { start: cursor, end: next + 1 };
    while (next < text.length) {
      const key = stringRange(text, next);
      next = skipWhitespace(text, key.end);
      if (text[next] !== ":") throw new Error("Invalid JSON object member.");
      const value = valueRange(text, next + 1);
      next = skipWhitespace(text, value.end);
      if (text[next] === "}") return { start: cursor, end: next + 1 };
      if (text[next] !== ",") throw new Error("Invalid JSON object separator.");
      next = skipWhitespace(text, next + 1);
    }
    throw new Error("Unterminated JSON object.");
  }

  if (first === "[") {
    let next = skipWhitespace(text, cursor + 1);
    if (text[next] === "]") return { start: cursor, end: next + 1 };
    while (next < text.length) {
      const value = valueRange(text, next);
      next = skipWhitespace(text, value.end);
      if (text[next] === "]") return { start: cursor, end: next + 1 };
      if (text[next] !== ",") throw new Error("Invalid JSON array separator.");
      next = skipWhitespace(text, next + 1);
    }
    throw new Error("Unterminated JSON array.");
  }

  const match = text.slice(cursor).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
  if (!match) throw new Error("Invalid JSON value.");
  return { start: cursor, end: cursor + match[0].length };
}

export function propertyRange(text: string, object: TextRange, key: string): TextRange {
  if (text[object.start] !== "{") throw new Error("Expected a JSON object.");
  let cursor = skipWhitespace(text, object.start + 1);
  const found: TextRange[] = [];

  while (text[cursor] !== "}") {
    const keyToken = stringRange(text, cursor);
    const parsedKey = JSON.parse(text.slice(keyToken.start, keyToken.end)) as string;
    cursor = skipWhitespace(text, keyToken.end);
    if (text[cursor] !== ":") throw new Error("Invalid JSON object member.");
    const value = valueRange(text, cursor + 1);
    if (parsedKey === key) found.push(value);
    cursor = skipWhitespace(text, value.end);
    if (text[cursor] === "}") break;
    if (text[cursor] !== ",") throw new Error("Invalid JSON object separator.");
    cursor = skipWhitespace(text, cursor + 1);
  }

  if (found.length !== 1) throw new Error(`Expected exactly one "${key}" property.`);
  return found[0]!;
}

export function arrayItemRange(text: string, array: TextRange, index: number): TextRange {
  if (text[array.start] !== "[" || !Number.isInteger(index) || index < 0) {
    throw new Error("Expected a valid JSON array index.");
  }
  let cursor = skipWhitespace(text, array.start + 1);
  let item = 0;
  while (text[cursor] !== "]") {
    const range = valueRange(text, cursor);
    if (item === index) return range;
    item += 1;
    cursor = skipWhitespace(text, range.end);
    if (text[cursor] !== ",") break;
    cursor = skipWhitespace(text, cursor + 1);
  }
  throw new Error(`JSON array has no item at index ${index}.`);
}

export function pathRange(
  text: string,
  root: TextRange,
  path: readonly (string | number)[],
): TextRange {
  return path.reduce(
    (range, part) => typeof part === "string"
      ? propertyRange(text, range, part)
      : arrayItemRange(text, range, part),
    root,
  );
}

export function replaceRange(text: string, range: TextRange, replacement: string): string {
  return text.slice(0, range.start) + replacement + text.slice(range.end);
}
