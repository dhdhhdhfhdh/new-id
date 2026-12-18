import { blockText, entryForHash, parseJsav, spliceBlock, type ParsedJsav } from "./jsav.js";
import { arrayItemRange, pathRange, replaceRange, valueRange } from "./json-text.js";

export type Protagonist = "jason" | "lucia";
export type ComplexionTone =
  | "tone-1"
  | "tone-2"
  | "tone-3"
  | "tone-4"
  | "tone-5"
  | "tone-6"
  | "tone-7"
  | "tone-8"
  | "tone-9";

export interface ComplexionOption {
  tone: ComplexionTone;
  label: string;
  hash: string;
  mayNotShow: boolean;
}

export const COMPLEXION_OPTIONS: readonly ComplexionOption[] = [
  { tone: "tone-1", label: "Very Fair", hash: "3f39c350", mayNotShow: true },
  { tone: "tone-2", label: "Tone 2", hash: "14e0819e", mayNotShow: false },
  { tone: "tone-3", label: "Tone 3", hash: "69967828", mayNotShow: true },
  { tone: "tone-4", label: "Tone 4", hash: "55a08b23", mayNotShow: false },
  { tone: "tone-5", label: "Tone 5", hash: "0f65872e", mayNotShow: false },
  { tone: "tone-6", label: "Tone 6", hash: "ae6a496f", mayNotShow: false },
  { tone: "tone-7", label: "Tone 7", hash: "10db4714", mayNotShow: true },
  { tone: "tone-8", label: "Tone 8", hash: "e50fec1a", mayNotShow: false },
  { tone: "tone-9", label: "Very Deep", hash: "5ae6bca3", mayNotShow: false },
];

const WARDROBE_BLOCK_HASH = 0x9653b39d;
const CHARACTERS_PATH = ["$0x7a47cb05", "$0x9653b39d", "$0x32fe6867"] as const;
const SLOT_RECORDS_KEY = "$0x05d6ce7c";
const KITS_KEY = "$0xfb5bb20d";
const GARMENT_KEY = "$0x65121749";
const EXPECTED_SLOTS = 31;
const PLAYER_KEYS: Record<Protagonist, string> = {
  jason: "$0x072b3ff4",
  lucia: "$0xd058819f",
};

function jsonObject(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object.`);
  }
  return value as Record<string, unknown>;
}

function protagonistSlots(block: unknown, protagonist: Protagonist): unknown[] {
  const wardrobe = jsonObject(jsonObject(block, "Wardrobe block")[CHARACTERS_PATH[0]], "Wardrobe block");
  const characterData = jsonObject(wardrobe[CHARACTERS_PATH[1]], "Wardrobe character data");
  const gameCharacters = jsonObject(characterData[CHARACTERS_PATH[2]], "Wardrobe characters");
  const player = jsonObject(gameCharacters[PLAYER_KEYS[protagonist]], `${protagonist} wardrobe`);
  const slots = player[SLOT_RECORDS_KEY];
  if (!Array.isArray(slots) || slots.length !== EXPECTED_SLOTS) {
    throw new Error(`${protagonist} wardrobe must contain exactly ${EXPECTED_SLOTS} slot records.`);
  }
  slots.forEach((slot, slotIndex) => {
    const record = jsonObject(slot, `Slot ${slotIndex}`);
    const kits = record[KITS_KEY];
    if (!Array.isArray(kits) || !Object.hasOwn(record, "$0xce95106e") || !Object.hasOwn(record, "$0xd690d968")) {
      throw new Error(`Slot ${slotIndex} does not match the verified wardrobe record layout.`);
    }
    kits.forEach((kit, kitIndex) => {
      const item = jsonObject(kit, `Slot ${slotIndex} kit ${kitIndex}`);
      if (!Object.hasOwn(item, GARMENT_KEY) || !Object.hasOwn(item, "$0x3eaddcd7")) {
        throw new Error(`Slot ${slotIndex} kit ${kitIndex} does not match the verified kit layout.`);
      }
    });
  });
  return slots;
}

function wardrobeBlock(save: ParsedJsav): { text: string; value: unknown } {
  const entry = entryForHash(save, WARDROBE_BLOCK_HASH);
  const text = blockText(save, entry);
  return { text, value: JSON.parse(text) as unknown };
}

function protagonistPath(protagonist: Protagonist): (string | number)[] {
  return [...CHARACTERS_PATH, PLAYER_KEYS[protagonist], SLOT_RECORDS_KEY];
}

function currentComplexionHashes(slots: unknown[]): string[] {
  const known = new Set(COMPLEXION_OPTIONS.map((option) => option.hash));
  const matches: string[] = [];
  slots.forEach((slot, slotIndex) => {
    const record = jsonObject(slot, `Slot ${slotIndex}`);
    const kits = record[KITS_KEY];
    if (!Array.isArray(kits)) throw new Error(`Slot ${slotIndex} has no kit list.`);
    kits.forEach((kit, kitIndex) => {
      const garment = jsonObject(kit, `Slot ${slotIndex} kit ${kitIndex}`)[GARMENT_KEY];
      if (typeof garment === "string" && /^\$0x[0-9a-f]{8}$/i.test(garment)) {
        const hash = garment.slice(3).toLowerCase();
        if (known.has(hash)) matches.push(hash);
      }
    });
  });
  if (matches.length !== 3 || new Set(matches).size !== 1) {
    throw new Error("Expected one consistent face complexion repeated in three wardrobe records.");
  }
  return matches;
}

export function changeComplexion(
  input: Uint8Array,
  protagonist: Protagonist,
  tone: ComplexionTone,
): Uint8Array {
  const option = COMPLEXION_OPTIONS.find((candidate) => candidate.tone === tone);
  if (!option) throw new Error(`Unknown complexion tone: ${tone}.`);
  const save = parseJsav(input);
  const { text, value } = wardrobeBlock(save);
  const slots = protagonistSlots(value, protagonist);
  currentComplexionHashes(slots);

  const paths: (string | number)[][] = [];
  slots.forEach((slot, slotIndex) => {
    const record = jsonObject(slot, `Slot ${slotIndex}`);
    const kits = record[KITS_KEY];
    if (!Array.isArray(kits)) throw new Error(`Slot ${slotIndex} has no kit list.`);
    kits.forEach((kit, kitIndex) => {
      const garment = jsonObject(kit, `Slot ${slotIndex} kit ${kitIndex}`)[GARMENT_KEY];
      if (typeof garment === "string" && COMPLEXION_OPTIONS.some((candidate) => `$0x${candidate.hash}` === garment.toLowerCase())) {
        paths.push([
          ...CHARACTERS_PATH,
          PLAYER_KEYS[protagonist],
          SLOT_RECORDS_KEY,
          slotIndex,
          KITS_KEY,
          kitIndex,
          GARMENT_KEY,
        ]);
      }
    });
  });
  if (paths.length !== 3) throw new Error("Could not locate all three face-complexion kits.");

  let replacement = text;
  const ranges = paths.map((path) => pathRange(text, valueRange(text, 0), path));
  ranges.sort((left, right) => right.start - left.start);
  for (const range of ranges) replacement = replaceRange(replacement, range, JSON.stringify(`$0x${option.hash}`));
  if (replacement === text) return save.bytes;
  return spliceBlock(save, WARDROBE_BLOCK_HASH, replacement);
}

export function copyOutfit(
  input: Uint8Array,
  protagonist: Protagonist,
  sourceSlot: number,
  destinationSlot: number,
): Uint8Array {
  const save = parseJsav(input);
  const { text, value } = wardrobeBlock(save);
  protagonistSlots(value, protagonist);
  if (![sourceSlot, destinationSlot].every((index) =>
    Number.isInteger(index) && index >= 0 && index < EXPECTED_SLOTS)) {
    throw new Error(`Outfit slot indexes must be between 0 and ${EXPECTED_SLOTS - 1}.`);
  }
  if (sourceSlot === destinationSlot) return save.bytes;

  const slotsPath = protagonistPath(protagonist);
  const root = valueRange(text, 0);
  const sourceRange = arrayItemRange(text, pathRange(text, root, slotsPath), sourceSlot);
  const destinationRange = arrayItemRange(text, pathRange(text, root, slotsPath), destinationSlot);
  const sourceRecord = text.slice(sourceRange.start, sourceRange.end);
  const replacement = replaceRange(text, destinationRange, sourceRecord);
  return spliceBlock(save, WARDROBE_BLOCK_HASH, replacement);
}

export function readComplexion(input: Uint8Array, protagonist: Protagonist): string {
  const save = parseJsav(input);
  const { value } = wardrobeBlock(save);
  const slots = protagonistSlots(value, protagonist);
  return currentComplexionHashes(slots)[0]!;
}

export function readOutfitSlot(input: Uint8Array, protagonist: Protagonist, slot: number): string {
  const save = parseJsav(input);
  const { text, value } = wardrobeBlock(save);
  protagonistSlots(value, protagonist);
  if (!Number.isInteger(slot) || slot < 0 || slot >= EXPECTED_SLOTS) {
    throw new Error(`Outfit slot must be between 0 and ${EXPECTED_SLOTS - 1}.`);
  }
  const range = arrayItemRange(text, pathRange(text, valueRange(text, 0), protagonistPath(protagonist)), slot);
  return text.slice(range.start, range.end);
}
