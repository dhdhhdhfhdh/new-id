import { valueRange } from "./json-text.js";

const MAGIC = "JSAV";
const VERSION = 3;
const COUNT_A = 38;
const COUNT_B = 44;
const HEADER_SIZE = 16;
const ENTRY_SIZE = 20;
const JSON_DECODER = new TextDecoder("utf-8", { fatal: true });
const JSON_ENCODER = new TextEncoder();

export interface JsavEntry {
  hash: number;
  flagsA: number;
  flagsB: number;
  offset: number;
  size: number;
  tableOffset: number;
}

export interface ParsedJsav {
  readonly bytes: Uint8Array;
  readonly version: number;
  readonly countA: number;
  readonly countB: number;
  readonly jsonStart: number;
  readonly jsonEnd: number;
  readonly entries: readonly JsavEntry[];
}

function readU32(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true);
}

function writeU32(bytes: Uint8Array, offset: number, value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff_ffff) {
    throw new Error("Edited JSAV exceeds the verified 32-bit offset layout.");
  }
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(offset, value, true);
}

function decodeJson(bytes: Uint8Array, label: string): string {
  try {
    return JSON_DECODER.decode(bytes);
  } catch {
    throw new Error(`${label} is not valid UTF-8.`);
  }
}

export function parseJsav(input: Uint8Array): ParsedJsav {
  const bytes = input.slice();
  if (bytes.length < HEADER_SIZE) throw new Error("JSAV header is truncated.");
  if (decodeJson(bytes.subarray(0, 4), "JSAV magic") !== MAGIC) {
    throw new Error("Not a decrypted JSAV save.");
  }

  const version = readU32(bytes, 4);
  const countA = readU32(bytes, 8);
  const countB = readU32(bytes, 12);
  if (version !== VERSION || countA !== COUNT_A || countB !== COUNT_B) {
    throw new Error("Unsupported JSAV layout; expected version 3 with 38 and 44 entries.");
  }

  const count = countA + countB;
  const jsonStart = HEADER_SIZE + count * ENTRY_SIZE;
  if (bytes.length <= jsonStart) throw new Error("JSAV entry table or JSON body is truncated.");

  const entries: JsavEntry[] = [];
  for (let index = 0; index < count; index += 1) {
    const tableOffset = HEADER_SIZE + index * ENTRY_SIZE;
    const entry: JsavEntry = {
      hash: readU32(bytes, tableOffset),
      flagsA: readU32(bytes, tableOffset + 4),
      flagsB: readU32(bytes, tableOffset + 8),
      offset: readU32(bytes, tableOffset + 12),
      size: readU32(bytes, tableOffset + 16),
      tableOffset,
    };
    if (entry.flagsA !== 1 || entry.flagsB !== 0 || entry.size === 0) {
      throw new Error(`JSAV entry ${index} has an unexpected layout.`);
    }
    if (entry.offset < jsonStart || entry.offset + entry.size > bytes.length) {
      throw new Error(`JSAV entry ${index} points outside the JSON body.`);
    }
    entries.push(entry);
  }

  const byOffset = [...entries].sort((a, b) => a.offset - b.offset);
  for (let index = 1; index < byOffset.length; index += 1) {
    if (byOffset[index]!.offset < byOffset[index - 1]!.offset + byOffset[index - 1]!.size) {
      throw new Error("JSAV entry blocks overlap.");
    }
  }

  const documentBytes = bytes.subarray(jsonStart);
  const documentText = decodeJson(documentBytes, "JSAV JSON body");
  const jsonEndChars = valueRange(documentText, 0).end;
  const jsonEnd = jsonStart + JSON_ENCODER.encode(documentText.slice(0, jsonEndChars)).length;
  const jsonText = documentText.slice(0, jsonEndChars);
  JSON.parse(jsonText);

  for (const [index, entry] of entries.entries()) {
    const blockEnd = entry.offset + entry.size;
    if (entry.offset < jsonStart || blockEnd > jsonEnd) {
      throw new Error(`JSAV entry ${index} does not point inside the JSON document.`);
    }
    try {
      JSON.parse(decodeJson(bytes.subarray(entry.offset, blockEnd), `JSAV block ${index}`));
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("JSAV block")) throw error;
      throw new Error(`JSAV block ${index} is not valid JSON.`);
    }
  }

  return { bytes, version, countA, countB, jsonStart, jsonEnd, entries };
}

export function roundTripJsav(input: Uint8Array): Uint8Array {
  return parseJsav(input).bytes;
}

export function entryForHash(save: ParsedJsav, hash: number): JsavEntry {
  const matches = save.entries.filter((entry) => entry.hash === hash);
  if (matches.length !== 1) throw new Error(`Expected exactly one JSAV block for hash 0x${hash.toString(16)}.`);
  return matches[0]!;
}

export function blockText(save: ParsedJsav, entry: JsavEntry): string {
  return decodeJson(save.bytes.subarray(entry.offset, entry.offset + entry.size), "JSAV block");
}

export function spliceBlock(save: ParsedJsav, hash: number, replacement: string): Uint8Array {
  JSON.parse(replacement);
  const target = entryForHash(save, hash);
  const replacementBytes = JSON_ENCODER.encode(replacement);
  const oldEnd = target.offset + target.size;
  const delta = replacementBytes.length - target.size;
  const output = new Uint8Array(save.bytes.length + delta);
  output.set(save.bytes.subarray(0, target.offset), 0);
  output.set(replacementBytes, target.offset);
  output.set(save.bytes.subarray(oldEnd), target.offset + replacementBytes.length);

  writeU32(output, target.tableOffset + 16, replacementBytes.length);
  for (const entry of save.entries) {
    if (entry.hash !== hash && entry.offset >= oldEnd) {
      writeU32(output, entry.tableOffset + 12, entry.offset + delta);
    }
  }
  verifySplice(save, output, hash);
  return output;
}

function verifySplice(original: ParsedJsav, editedBytes: Uint8Array, changedHash: number): void {
  const edited = parseJsav(editedBytes);
  if (edited.entries.length !== original.entries.length) {
    throw new Error("Edited JSAV did not retain the original entry count.");
  }
  for (let index = 0; index < original.entries.length; index += 1) {
    const before = original.entries[index]!;
    const after = edited.entries[index]!;
    if (before.hash !== after.hash || before.flagsA !== after.flagsA || before.flagsB !== after.flagsB) {
      throw new Error("Edited JSAV changed an entry descriptor.");
    }
    if (before.hash !== changedHash &&
      !equalBytes(original.bytes.subarray(before.offset, before.offset + before.size),
        edited.bytes.subarray(after.offset, after.offset + after.size))) {
      throw new Error(`Edited JSAV changed untouched block 0x${before.hash.toString(16)}.`);
    }
  }

  const beforePadding = original.bytes.subarray(original.jsonEnd);
  const afterPadding = edited.bytes.subarray(edited.jsonEnd);
  if (!equalBytes(beforePadding, afterPadding)) throw new Error("Edited JSAV changed trailing padding.");
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}
