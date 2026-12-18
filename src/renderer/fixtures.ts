export interface SaveRow {
  name: string;
  slot: string;
  type: "Manual save" | "Autosave";
  saved: string;
  progress: number;
  status: "Ready" | "Autosave" | "Unsupported";
  bytes?: number[];
}

export const saveFixtures: SaveRow[] = [
  { name: "SARC0014 - Story progress", slot: "SARC0014", type: "Manual save", saved: "2026-12-17 22:14", progress: 67, status: "Ready" },
  { name: "SARC0013 - West Leonida", slot: "SARC0013", type: "Manual save", saved: "2026-12-16 19:42", progress: 62, status: "Ready" },
  { name: "Autosave - Chapter 5", slot: "SARC0012", type: "Autosave", saved: "2026-12-16 18:03", progress: 61, status: "Autosave" },
];
