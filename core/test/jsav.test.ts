import { describe, expect, it } from "vitest";
import {
  COMPLEXION_OPTIONS,
  blockText,
  changeComplexion,
  copyOutfit,
  entryForHash,
  parseJsav,
  readComplexion,
  readOutfitSlot,
  roundTripJsav,
  spliceBlock,
} from "../src/index.js";

const ENTRY_COUNT = 82;
const WARDROBE_HASH = 0x9653b39d;
const KITS = "$0xfb5bb20d";
const GARMENT = "$0x65121749";
const STATE = "$0x3eaddcd7";
const SLOTS = "$0x05d6ce7c";
const PLAYER_HASHES = { jason: "$0x072b3ff4", lucia: "$0xd058819f" } as const;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function slotRecord(label: string, complexion?: string): Record<string, unknown> {
  return {
    [KITS]: [
      { [GARMENT]: `$0x${complexion ?? "abcdef01"}`, [STATE]: 2 },
      { [GARMENT]: `$0x${label}`, [STATE]: 7 },
    ],
    "$0xce95106e": label,
    "$0xd690d968": 0,
  };
}

function fixture(): Uint8Array {
  const complexion = COMPLEXION_OPTIONS[0]!.hash;
  const slotsFor = (prefix: string): Record<string, unknown>[] =>
    Array.from({ length: 31 }, (_, index) =>
      slotRecord(`${prefix}${index.toString(16).padStart(6, "0")}`, index < 3 ? complexion : undefined));
  const wardrobe = {
    "$0x7a47cb05": {
      "$0x9653b39d": {
        "$0x32fe6867": {
          [PLAYER_HASHES.jason]: { [SLOTS]: slotsFor("a") },
          [PLAYER_HASHES.lucia]: { [SLOTS]: slotsFor("b") },
        },
      },
    },
  };
  const blocks = Array.from({ length: ENTRY_COUNT }, (_, index) =>
    index === 7 ? JSON.stringify(wardrobe) : index === 0
      ? '{"large":9007199254740993,"float":1.2300e+40}'
      : "{}");
  const tableEnd = 16 + ENTRY_COUNT * 20;
  const separators = blocks.map((block, index) => `${index === 0 ? "[" : ","}${block}`).join("") + "]";
  const document = encoder.encode(separators);
  const bytes = new Uint8Array(tableEnd + document.length + 13);
  bytes.set(encoder.encode("JSAV"), 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, 3, true);
  view.setUint32(8, 38, true);
  view.setUint32(12, 44, true);

  let documentOffset = tableEnd + 1;
  for (let index = 0; index < ENTRY_COUNT; index += 1) {
    const tableOffset = 16 + index * 20;
    const entryView = new DataView(bytes.buffer);
    entryView.setUint32(tableOffset, index === 7 ? WARDROBE_HASH : index + 1, true);
    entryView.setUint32(tableOffset + 4, 1, true);
    entryView.setUint32(tableOffset + 8, 0, true);
    entryView.setUint32(tableOffset + 12, documentOffset, true);
    entryView.setUint32(tableOffset + 16, encoder.encode(blocks[index]!).length, true);
    documentOffset += encoder.encode(blocks[index]!).length + 1;
  }
  bytes.set(document, tableEnd);
  bytes.set(Uint8Array.from({ length: 13 }, (_, index) => index + 1), tableEnd + document.length);
  return bytes;
}

describe("JSAV v3 core", () => {
  it("round-trips an unchanged synthetic save byte-for-byte, including padding", () => {
    const input = fixture();
    expect(roundTripJsav(input)).toEqual(input);
    expect(parseJsav(input).entries).toHaveLength(ENTRY_COUNT);
  });

  it("rejects unknown layouts instead of guessing", () => {
    const invalid = fixture();
    new DataView(invalid.buffer).setUint32(4, 4, true);
    expect(() => parseJsav(invalid)).toThrow(/Unsupported JSAV layout/);
  });

  it("changes the three matching complexion kits while preserving untouched bytes", () => {
    const input = fixture();
    const output = changeComplexion(input, "jason", "tone-5");
    const parsedInput = parseJsav(input);
    const parsedOutput = parseJsav(output);
    expect(readComplexion(output, "jason")).toBe("0f65872e");
    expect(readComplexion(output, "lucia")).toBe("3f39c350");
    expect(output.slice(-13)).toEqual(input.slice(-13));
    expect(decoder.decode(output).includes("9007199254740993")).toBe(true);
    expect(decoder.decode(output).includes("1.2300e+40")).toBe(true);
    for (let index = 0; index < ENTRY_COUNT; index += 1) {
      if (index === 7) continue;
      const before = parsedInput.entries[index]!;
      const after = parsedOutput.entries[index]!;
      expect(output.slice(after.offset, after.offset + after.size))
        .toEqual(input.slice(before.offset, before.offset + before.size));
    }
  });

  it("updates every later block offset when a splice changes byte length", () => {
    const input = fixture();
    const parsedInput = parseJsav(input);
    const wardrobe = entryForHash(parsedInput, WARDROBE_HASH);
    const text = blockText(parsedInput, wardrobe);
    const output = spliceBlock(parsedInput, WARDROBE_HASH, `${text}  `);
    const parsedOutput = parseJsav(output);
    for (let index = 8; index < ENTRY_COUNT; index += 1) {
      expect(parsedOutput.entries[index]!.offset).toBe(parsedInput.entries[index]!.offset + 2);
    }
    expect(output.slice(-13)).toEqual(input.slice(-13));
  });

  it("copies one outfit slot as raw JSON and leaves other slots intact", () => {
    const input = fixture();
    const beforeSource = readOutfitSlot(input, "jason", 0);
    const output = copyOutfit(input, "jason", 0, 5);
    expect(readOutfitSlot(output, "jason", 5)).toEqual(beforeSource);
    expect(readOutfitSlot(output, "jason", 1)).toEqual(readOutfitSlot(input, "jason", 1));
    expect(readOutfitSlot(output, "lucia", 5)).toEqual(readOutfitSlot(input, "lucia", 5));
  });

  it("does not make a no-op edit and refuses an unknown complexion layout", () => {
    const input = fixture();
    expect(changeComplexion(input, "jason", "tone-1")).toEqual(input);
    const broken = fixture();
    const { entries } = parseJsav(broken);
    const wardrobe = entries.find((entry) => entry.hash === WARDROBE_HASH)!;
    const start = wardrobe.offset;
    const raw = decoder.decode(broken.slice(start, start + wardrobe.size)).replaceAll("3f39c350", "aaaaaaaa");
    broken.set(encoder.encode(raw), start);
    expect(() => changeComplexion(broken, "jason", "tone-2")).toThrow(/complexion/);
  });

  it("rejects overlapping entries and preserves arbitrary trailing padding", () => {
    const overlap = fixture();
    new DataView(overlap.buffer).setUint32(16 + 20 + 12, parseJsav(overlap).entries[0]!.offset, true);
    expect(() => parseJsav(overlap)).toThrow(/overlap/);
    const padded = fixture();
    expect(roundTripJsav(padded)).toEqual(padded);
  });
});
