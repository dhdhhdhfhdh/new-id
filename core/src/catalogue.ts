export type Part = "face" | "hair" | "body";
export type Protagonist = "jason" | "lucia";
export type BodyType = "female" | "male" | "other";

export interface Confirmation {
  protagonist: Protagonist;
  parts: readonly Part[];
  platform: string;
}

export interface CharacterRecord {
  name: string;
  internalModelName: string;
  hash: string;
  bodyType: BodyType;
  modelType: string;
  source: string;
  availableParts: readonly Part[];
  confirmations?: readonly Confirmation[];
}

export interface CatalogueValidation {
  records: CharacterRecord[];
  mismatches: { name: string; declared: string; recomputed: string }[];
}

export function jenkinsOneAtATime(input: string): number {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash += input.charCodeAt(index);
    hash += hash << 10;
    hash ^= hash >>> 6;
  }
  hash += hash << 3;
  hash ^= hash >>> 11;
  hash += hash << 15;
  return hash >>> 0;
}

export function validateCatalogue(value: unknown): CatalogueValidation {
  if (!Array.isArray(value)) throw new Error("Catalogue must be a JSON array.");
  const records: CharacterRecord[] = [];
  const mismatches: CatalogueValidation["mismatches"] = [];

  for (const item of value) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Every catalogue record must be a JSON object.");
    }
    const record = item as Record<string, unknown>;
    const name = record.name;
    const internalModelName = record.internalModelName;
    const hash = record.hash;
    const bodyType = record.bodyType;
    const modelType = record.modelType;
    const source = record.source;
    const availableParts = record.availableParts;
    if (
      typeof name !== "string" ||
      typeof internalModelName !== "string" ||
      typeof hash !== "string" ||
      !["female", "male", "other"].includes(String(bodyType)) ||
      typeof modelType !== "string" ||
      typeof source !== "string" ||
      !Array.isArray(availableParts)
    ) {
      throw new Error("A catalogue record has a missing or invalid field.");
    }
    if (!availableParts.every((part) => part === "face" || part === "hair" || part === "body")) {
      throw new Error("Available parts must be face, hair, or body.");
    }

    const confirmations = Array.isArray(record.confirmations)
      ? record.confirmations.map((confirmation) => {
          if (confirmation === null || typeof confirmation !== "object" || Array.isArray(confirmation)) {
            throw new Error("A confirmation must be a JSON object.");
          }
          const data = confirmation as Record<string, unknown>;
          if (
            (data.protagonist !== "jason" && data.protagonist !== "lucia") ||
            !Array.isArray(data.parts) ||
            typeof data.platform !== "string"
          ) {
            throw new Error("A confirmation has a missing or invalid field.");
          }
          return {
            protagonist: data.protagonist as Protagonist,
            parts: data.parts as readonly Part[],
            platform: data.platform,
          };
        })
      : undefined;

    const normalizedHash = hash.replace(/^0x/i, "").toLowerCase().padStart(8, "0");
    const recomputed = jenkinsOneAtATime(internalModelName.toLowerCase()).toString(16).padStart(8, "0");
    if (normalizedHash !== recomputed) {
      mismatches.push({ name, declared: normalizedHash, recomputed });
    }
    records.push({
      name,
      internalModelName,
      hash: normalizedHash,
      bodyType: bodyType as BodyType,
      modelType,
      source,
      availableParts: availableParts as readonly Part[],
      confirmations,
    });
  }
  return { records, mismatches };
}
