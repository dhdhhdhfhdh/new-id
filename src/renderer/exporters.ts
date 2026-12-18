import JSZip from "jszip";
import { parseJsav, roundTripJsav } from "../../core/src/index.js";

export interface Exporter {
  readonly id: string;
  readonly label: string;
  exportCopy(originalName: string, originalBytes: Uint8Array): Promise<Uint8Array>;
}

export class StandardJsavZipExporter implements Exporter {
  readonly id = "standard-jsav";
  readonly label = "Standard JSAV ZIP";

  async exportCopy(originalName: string, originalBytes: Uint8Array): Promise<Uint8Array> {
    const parsed = parseJsav(originalBytes);
    const copy = roundTripJsav(parsed.bytes);
    const zip = new JSZip();
    zip.file(originalName, copy);
    zip.file("EXPORT-NOTES.txt", [
      "Originals are never changed.",
      "Story mode only.",
      "No character or model hash edits were applied.",
      "Keep a backup before loading.",
    ].join("\n"));
    return await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  }
}
