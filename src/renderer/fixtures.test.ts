import { describe, expect, it } from "vitest";
import { saveFixtures } from "./fixtures";

describe("wizard save fixtures", () => {
  it("orders the newest source first and leaves real-save fields as fixture-only", () => {
    expect(saveFixtures[0]!.slot).toBe("SARC0014");
    expect(saveFixtures[0]!.status).toBe("Ready");
    expect(saveFixtures.map((save) => save.saved)).toEqual([
      "2026-12-17 22:14",
      "2026-12-16 19:42",
      "2026-12-16 18:03",
    ]);
  });
});
