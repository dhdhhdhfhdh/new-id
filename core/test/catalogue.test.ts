import { describe, expect, it } from "vitest";
import { jenkinsOneAtATime, validateCatalogue } from "../src/index.js";

describe("catalogue loader", () => {
  it("computes the checked sc_alien Jenkins hash", () => {
    expect(jenkinsOneAtATime("sc_alien").toString(16).padStart(8, "0")).toBe("c17299e9");
  });

  it("accepts an empty catalogue", () => {
    expect(validateCatalogue([])).toEqual({ records: [], mismatches: [] });
  });

  it("flags a mismatched catalogue hash instead of trusting it", () => {
    const result = validateCatalogue([{
      name: "Test",
      internalModelName: "sc_alien",
      hash: "00000000",
      bodyType: "female",
      modelType: "story",
      source: "user",
      availableParts: ["face", "body"],
      confirmations: [],
    }]);
    expect(result.records).toHaveLength(1);
    expect(result.mismatches).toEqual([{
      name: "Test",
      declared: "00000000",
      recomputed: "c17299e9",
    }]);
  });
});
