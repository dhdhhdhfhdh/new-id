import { useMemo, useRef, useState } from "react";
import { saveFixtures, type SaveRow } from "./fixtures";
import { Viewer3D } from "./Viewer3D";
import { StandardJsavZipExporter } from "./exporters";
import { validateCatalogue, type CharacterRecord } from "../../core/src/index.js";
import { useVirtualizer } from "@tanstack/react-virtual";

type Step = 0 | 1 | 2 | 3;
type Protagonist = "Lucia" | "Jason";
type AppearanceMode = "Keep" | "Change" | "Restore";

interface QueuedEdit {
  character: string;
  parts: string[];
  type: "change" | "restore";
}

const steps = ["Source", "Appearance", "Export", "Review"];

export function App() {
  const [step, setStep] = useState<Step>(0);
  const [selectedSave, setSelectedSave] = useState<SaveRow>(saveFixtures[0]!);
  const [activeProtagonist, setActiveProtagonist] = useState<Protagonist>("Lucia");
  const [mode, setMode] = useState<AppearanceMode>("Change");
  const [queue, setQueue] = useState<Record<Protagonist, QueuedEdit | null>>({
    Lucia: null,
    Jason: null,
  });
  const [partSelection, setPartSelection] = useState<Record<"Face" | "Hair" | "Body", boolean>>({
    Face: true,
    Hair: false,
    Body: true,
  });
  const [search, setSearch] = useState("");
  const [complexion, setComplexion] = useState(4);
  const [exporter, setExporter] = useState("Standard JSAV ZIP");
  const [exportStatus, setExportStatus] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [catalogStatus, setCatalogStatus] = useState("No catalog loaded");
  const [catalogue, setCatalogue] = useState<CharacterRecord[]>([]);
  const [modelFolderStatus, setModelFolderStatus] = useState("Procedural mannequin");

  const editCount = Object.values(queue).filter(Boolean).length;
  const summaryParts = useMemo(
    () => Array.from(new Set(Object.values(queue).flatMap((edit) => edit?.parts ?? []))).join(", "),
    [queue],
  );

  async function chooseSource() {
    const paths = await window.saveLooks?.chooseSource();
    if (!paths?.length) return;
    let bytes: number[] | undefined;
    try {
      bytes = await window.saveLooks?.readFile(paths[0]!);
    } catch {
      bytes = undefined;
    }
    setSelectedSave({
      name: paths[0]!.split(/[\\/]/).pop() ?? "Chosen save",
      slot: "SARC0014",
      type: "Manual save",
      saved: "Selected now",
      progress: 67,
      status: "Ready",
      bytes,
    });
  }

  async function loadCatalogue() {
    const filePath = await window.saveLooks?.chooseCatalogue();
    if (!filePath) return;
    try {
      const bytes = await window.saveLooks?.readFile(filePath);
      const parsed = JSON.parse(new TextDecoder().decode(Uint8Array.from(bytes ?? []))) as unknown;
      const result = validateCatalogue(parsed);
      setCatalogue(result.records);
      setCatalogStatus(result.mismatches.length
        ? `${result.records.length} records · ${result.mismatches.length} hash mismatch(es)`
        : `${result.records.length} records loaded`);
    } catch (error) {
      setCatalogStatus(error instanceof Error ? error.message : "Catalogue could not be loaded");
    }
  }

  async function chooseModelFolder() {
    const folder = await window.saveLooks?.chooseModelFolder();
    if (folder) setModelFolderStatus(folder);
  }

  function queueCharacter(character: string) {
    const parts = (["Face", "Hair", "Body"] as const).filter((part) => partSelection[part]);
    if (!parts.length) return;
    setQueue((current) => ({
      ...current,
      [activeProtagonist]: { character, parts, type: "change" },
    }));
  }

  function restoreNormal() {
    setQueue((current) => ({
      ...current,
      [activeProtagonist]: { character: `${activeProtagonist} normal`, parts: ["Face", "Hair", "Body"], type: "restore" },
    }));
  }

  function removeQueued(protagonist: Protagonist) {
    setQueue((current) => ({ ...current, [protagonist]: null }));
  }

  async function exportCopy() {
    setExportStatus("Validating and writing copy...");
    const destination = await window.saveLooks?.chooseSaveDestination(
      `${selectedSave.slot}-save-where-looks.zip`,
    );
    if (!destination) {
      setExportStatus("Export cancelled.");
      return;
    }
    if (!selectedSave.bytes?.length) {
      setExportStatus("No source save bytes loaded. Choose a single decrypted save file first.");
      return;
    }
    try {
      const zipBytes = await new StandardJsavZipExporter().exportCopy(
        selectedSave.name,
        Uint8Array.from(selectedSave.bytes),
      );
      await window.saveLooks?.writeFile(destination, Array.from(zipBytes));
      setExportStatus(`Copy written to ${destination}`);
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : "Export refused.");
    }
  }

  return (
    <main className="app-shell">
      <aside className="step-rail">
        <div className="brand">
          <div className="brand-mark">SL</div>
          <div>
            <strong>Save-where Looks</strong>
            <span>Appearance editor</span>
          </div>
        </div>
        <nav aria-label="Wizard steps">
          {steps.map((label, index) => (
            <button
              key={label}
              className={`step-item ${step === index ? "active" : ""} ${index < step ? "complete" : ""}`}
              onClick={() => setStep(index as Step)}
            >
              <span className="step-number">{index < step ? "✓" : index + 1}</span>
              <span>
                <strong>{label}</strong>
                {index === 0 && <small>{selectedSave.slot}</small>}
                {index === 1 && <small>{editCount} edits queued</small>}
              </span>
            </button>
          ))}
        </nav>
        <div className="rail-warning">
          <span>Experimental</span>
          Story-mode appearance swaps
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">GTA VI · STORY MODE</p>
            <h1>{steps[step]}</h1>
          </div>
          {step === 1 && (
            <button className="outline-button" onClick={() => alert("Check queued looks: no player-model hashes are known yet.")}>
              Check queued looks
            </button>
          )}
        </header>

        <div className="content">
          {step === 0 && (
            <SourceScreen
              selectedSave={selectedSave}
              onChoose={chooseSource}
              onSelect={setSelectedSave}
            />
          )}
          {step === 1 && (
            <AppearanceScreen
              active={activeProtagonist}
              setActive={setActiveProtagonist}
              mode={mode}
              setMode={setMode}
              queue={queue}
              removeQueued={removeQueued}
              restoreNormal={restoreNormal}
              partSelection={partSelection}
              setPartSelection={setPartSelection}
              search={search}
              setSearch={setSearch}
              queueCharacter={queueCharacter}
              complexion={complexion}
              setComplexion={setComplexion}
              openViewer={() => setViewerOpen(true)}
              catalogStatus={catalogStatus}
              catalogue={catalogue}
              loadCatalogue={loadCatalogue}
              chooseModelFolder={chooseModelFolder}
              modelFolderStatus={modelFolderStatus}
            />
          )}
          {step === 2 && (
            <ExportScreen
              exporter={exporter}
              setExporter={setExporter}
              selectedSave={selectedSave}
              editCount={editCount}
              exportStatus={exportStatus}
            />
          )}
          {step === 3 && (
            <ReviewScreen queue={queue} selectedSave={selectedSave} />
          )}
        </div>

        <footer className="summary-bar">
          <div className="queue-summary">
            <span className="queue-count">{editCount} edits queued</span>
            {summaryParts && <span>{summaryParts}</span>}
          </div>
          <div className="footer-actions">
            <button className="ghost-button" disabled={step === 0} onClick={() => setStep((step - 1) as Step)}>
              Back
            </button>
            {step < 3 ? (
              <button className="primary-button" onClick={() => setStep((step + 1) as Step)}>
                Next
              </button>
            ) : (
              <button className="primary-button" onClick={exportCopy}>
                Export copy
              </button>
            )}
          </div>
        </footer>
      </section>
      {viewerOpen && (
        <Viewer3D
          protagonist={activeProtagonist}
          onClose={() => setViewerOpen(false)}
          onQueue={() => {
            queueCharacter("Selected style");
            setViewerOpen(false);
          }}
        />
      )}
    </main>
  );
}

function VirtualCatalogue({ records, search, active, onChoose }: {
  records: CharacterRecord[];
  search: string;
  active: Protagonist;
  onChoose: (character: string) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("save-where-looks:favorites") ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      if (active === "Lucia" && record.bodyType === "male") return false;
      if (active === "Jason" && record.bodyType === "female") return false;
      return !query || record.name.toLowerCase().includes(query);
    }).sort((left, right) => left.name.localeCompare(right.name));
  }, [records, search, active]);
  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 48,
    overscan: 8,
  });

  function toggleFavorite(name: string) {
    setFavorites((current) => {
      const next = current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name];
      localStorage.setItem("save-where-looks:favorites", JSON.stringify(next));
      return next;
    });
  }

  return (
    <div className="virtual-catalog" ref={parentRef}>
      <div className="virtual-catalog-spacer" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const record = filtered[virtualRow.index]!;
          return (
            <div
              className="catalog-row"
              key={record.name}
              style={{ transform: `translateY(${virtualRow.start}px)` }}
              role="button"
              tabIndex={0}
              onClick={() => onChoose(record.name)}
              onKeyDown={(event) => { if (event.key === "Enter") onChoose(record.name); }}
            >
              <span className="catalog-character">{record.name}</span>
              <button
                className={`favorite-star ${favorites.includes(record.name) ? "active" : ""}`}
                aria-label={`Favorite ${record.name}`}
                onClick={(event) => { event.stopPropagation(); toggleFavorite(record.name); }}
              >★</button>
              <span>{record.availableParts.map((part) => part[0]?.toUpperCase()).join(" / ")}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SourceScreen({ selectedSave, onChoose, onSelect }: {
  selectedSave: SaveRow;
  onChoose: () => void;
  onSelect: (save: SaveRow) => void;
}) {
  return (
    <div className="source-grid">
      <section>
        <div className="section-heading">
          <div>
            <p className="eyebrow">SOURCE</p>
            <h2>Choose a save</h2>
          </div>
          <button className="outline-button" onClick={onChoose}>Open ZIP / save / folder</button>
        </div>
        <div className="save-table">
          <div className="save-head"><span>Save</span><span>Slot</span><span>Type</span><span>Saved</span><span>Story</span><span>Status</span></div>
          {saveFixtures.map((save) => (
            <button className={`save-row ${selectedSave.slot === save.slot ? "selected" : ""}`} key={save.slot} onClick={() => onSelect(save)}>
              <strong>{save.name}</strong><span>{save.slot}</span><span>{save.type}</span><span>{save.saved}</span><span>{save.progress}%</span>
              <span className={`pill ${save.status.toLowerCase()}`}>{save.status}</span>
            </button>
          ))}
        </div>
      </section>
      <aside className="in-save">
        <p className="eyebrow">IN THIS SAVE</p>
        <h3>{selectedSave.slot}</h3>
        <div className="model-preview"><div className="model-head" /><div className="model-body" /></div>
        <dl>
          <div><dt>Player model</dt><dd>Unknown</dd></div>
          <div><dt>Lucia</dt><dd>Current look unknown · no swap detected</dd></div>
          <div><dt>Jason</dt><dd>Current look unknown · no swap detected</dd></div>
        </dl>
      </aside>
    </div>
  );
}

function AppearanceScreen(props: {
  active: Protagonist;
  setActive: (value: Protagonist) => void;
  mode: AppearanceMode;
  setMode: (value: AppearanceMode) => void;
  queue: Record<Protagonist, QueuedEdit | null>;
  removeQueued: (value: Protagonist) => void;
  restoreNormal: () => void;
  partSelection: Record<"Face" | "Hair" | "Body", boolean>;
  setPartSelection: (value: Record<"Face" | "Hair" | "Body", boolean>) => void;
  search: string;
  setSearch: (value: string) => void;
  queueCharacter: (character: string) => void;
  complexion: number;
  setComplexion: (value: number) => void;
  openViewer: () => void;
  catalogStatus: string;
  catalogue: CharacterRecord[];
  loadCatalogue: () => void;
  chooseModelFolder: () => void;
  modelFolderStatus: string;
}) {
  const modeLabels: { key: AppearanceMode; label: string }[] = [
    { key: "Keep", label: "Keep current look" },
    { key: "Change", label: "Change character" },
    { key: "Restore", label: "Restore normal" },
  ];
  const appearances = ["Unknown", "Unknown"];
  return (
    <div className="appearance-layout">
      <section className="protagonist-grid">
        {(["Lucia", "Jason"] as Protagonist[]).map((protagonist, index) => (
          <article
            className={`protagonist-card ${props.active === protagonist ? "editing" : ""}`}
            key={protagonist}
            onClick={() => props.setActive(protagonist)}
          >
            {props.active === protagonist && <span className="editing-badge">EDITING</span>}
            <div className="portrait"><span>{protagonist[0]}</span></div>
            <div>
              <h3>{protagonist}</h3>
              <p>Now: {appearances[index]} <span>· parts swapped: Unknown</span></p>
              <p className="model-line">Player model: {protagonist} (normal, last played)</p>
              <div className="queued-label">QUEUED CHANGES</div>
              {props.queue[protagonist] ? (
                <div className="queued-row">
                  <span>{props.queue[protagonist]!.character}</span>
                  <span>· {props.queue[protagonist]!.parts.join(", ").toLowerCase()} </span>
                  <button aria-label={`Remove ${protagonist} edit`} onClick={(event) => { event.stopPropagation(); props.removeQueued(protagonist); }}>×</button>
                </div>
              ) : <div className="empty-queue">No changes queued</div>}
            </div>
          </article>
        ))}
      </section>

      <section className="appearance-tools">
        <div className="mode-tabs">
          {modeLabels.map((item) => (
            <button key={item.key} className={props.mode === item.key ? "active" : ""} onClick={() => props.setMode(item.key)}>
              {item.label}
            </button>
          ))}
        </div>

        {props.mode === "Change" ? (
          <div className="catalog-browser">
            <div className="catalog-list">
              <div className="catalog-controls">
                <input aria-label="Search characters" placeholder="Search characters" value={props.search} onChange={(event) => props.setSearch(event.target.value)} />
                <button>Sort A-Z</button><button className="star-button">☆ Favorites</button>
                <label><input type="checkbox" /> Catalog only</label>
                <button onClick={props.loadCatalogue}>Load catalogue</button>
              </div>
              <div className="filter-row">
                <select aria-label="Model type"><option>Model type</option></select>
                <select aria-label="Parts"><option>Parts</option></select>
                <select aria-label="Status"><option>Status</option></select>
                <select aria-label="Source"><option>Source</option></select>
                <button>Reset</button>
              </div>
              <div className="shown-count">0 / 0 shown</div>
              <label className="body-toggle"><input type="checkbox" /> {props.active === "Jason" ? "Female characters for Jason" : "Male characters for Lucia"}</label>
              <label className="body-toggle"><input type="checkbox" /> Enable Animals</label>
              {props.catalogue.length ? (
                <VirtualCatalogue
                  records={props.catalogue}
                  search={props.search}
                  active={props.active}
                  onChoose={props.queueCharacter}
                />
              ) : (
                <div className="catalog-empty">
                  <strong>{props.catalogStatus}</strong>
                  <span>Choose a user-supplied catalogue JSON.</span>
                </div>
              )}
              <button className="setup-model-button" onClick={props.chooseModelFolder}>Local GLB folder: {props.modelFolderStatus}</button>
            </div>
            <aside className="character-detail">
              <div className="initial-avatar">--</div>
              <p className="detail-status">UNVERIFIED</p>
              <h3>No character selected</h3>
              <p>{props.active} · internal model name unknown</p>
              <div className="hash-row"><span>name | hash</span><code>Unknown</code></div>
              <p className="confirmation">No confirmations loaded.</p>
              <h4>PARTS TO APPLY</h4>
              <div className="part-buttons">
                {(["Face", "Hair", "Body"] as const).map((part) => (
                  <button
                    key={part}
                    className={props.partSelection[part] ? "selected" : ""}
                    onClick={() => props.setPartSelection({ ...props.partSelection, [part]: !props.partSelection[part] })}
                  >
                    {part}
                  </button>
                ))}
              </div>
              <p className="helper">Unselected parts keep the save&apos;s current look. Available parts are unknown until a catalog is loaded.</p>
              <button className="outline-button" onClick={props.openViewer}>Model &amp; styles</button>
            </aside>
          </div>
        ) : props.mode === "Restore" ? (
          <div className="restore-panel">
            <h3>Restore {props.active}&apos;s normal look</h3>
            <p>Queue the protagonist&apos;s own look back. Missing player-model hashes will prevent unsafe changes.</p>
            <button className="primary-button" onClick={props.restoreNormal}>Queue restore normal</button>
          </div>
        ) : (
          <div className="restore-panel">
            <h3>Keep {props.active}&apos;s current look</h3>
            <p>No appearance change is queued for this protagonist.</p>
          </div>
        )}
      </section>

      <section className="complexion-panel">
        <div>
          <p className="eyebrow">FACE COMPLEXION</p>
          <h3>{props.active}</h3>
        </div>
        <div className="tone-list">
          {Array.from({ length: 9 }, (_, index) => (
            <button
              key={index}
              className={props.complexion === index ? "selected" : ""}
              aria-label={`Tone ${index + 1}`}
              onClick={() => props.setComplexion(index)}
            >
              <span style={{ background: `hsl(${24 + index * 2} ${35 + index * 3}% ${88 - index * 7}% )` }} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function ExportScreen({ exporter, setExporter, selectedSave, editCount, exportStatus }: {
  exporter: string;
  setExporter: (value: string) => void;
  selectedSave: SaveRow;
  editCount: number;
  exportStatus: string;
}) {
  return (
    <div className="export-layout">
      <section className="export-card">
        <p className="eyebrow">COPY FORMAT</p>
        <h2>Export an edited copy</h2>
        <label>Exporter
          <select value={exporter} onChange={(event) => setExporter(event.target.value)}>
            <option>Standard JSAV ZIP</option>
            <option>Xbox import ZIP (requires a supplied sample)</option>
          </select>
        </label>
        {exporter.includes("Xbox") && (
          <label>Sample Xbox import ZIP
            <button className="outline-button">Choose ZIP</button>
            <small>Xbox export stays disabled until a sample is supplied and verified.</small>
          </label>
        )}
        <div className="export-summary">
          <span>Source</span><strong>{selectedSave.name}</strong>
          <span>Changes</span><strong>{editCount}</strong>
        </div>
        {exportStatus && <p className="export-status">{exportStatus}</p>}
        <p className="safety-copy">Originals are never changed. Every file is checked after writing.</p>
      </section>
    </div>
  );
}

function ReviewScreen({ queue, selectedSave }: {
  queue: Record<Protagonist, QueuedEdit | null>;
  selectedSave: SaveRow;
}) {
  return (
    <div className="review-layout">
      <section>
        <p className="eyebrow">FINAL REVIEW</p>
        <h2>Every queued change</h2>
        {(["Lucia", "Jason"] as Protagonist[]).map((protagonist) => (
          <div className="review-row" key={protagonist}>
            <span className="review-avatar">{protagonist[0]}</span>
            <div><strong>{protagonist}</strong><small>{selectedSave.slot}</small></div>
            <div className="before-after">
              <span>Before: Unknown / normal</span>
              <span>After: {queue[protagonist]?.character ?? "Keep current"}</span>
            </div>
            <span className="review-parts">{queue[protagonist]?.parts.join(", ") ?? "—"}</span>
          </div>
        ))}
      </section>
      <aside className="review-safety">
        <strong>Before export</strong>
        <ul>
          <li>Original will not be modified</li>
          <li>Blocks must reparse</li>
          <li>Untouched blocks must remain byte-identical</li>
          <li>Layout mismatch refuses export</li>
        </ul>
      </aside>
    </div>
  );
}
