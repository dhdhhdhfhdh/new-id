import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

interface Viewer3DProps {
  protagonist: "Lucia" | "Jason";
  onClose: () => void;
  onQueue: () => void;
}

export function Viewer3D({ protagonist, onClose, onQueue }: Viewer3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const [pose, setPose] = useState("Idle");
  const [background, setBackground] = useState("Studio");
  const [styleSearch, setStyleSearch] = useState("");
  const [outfitSlot, setOutfitSlot] = useState("Slot 1");

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(background === "Dark" ? "#090b10" : "#151a20");

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(2.7, 1.7, 4.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    rendererRef.current = renderer;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 1.15, 0);
    controls.minDistance = 2.5;
    controls.maxDistance = 8;

    scene.add(new THREE.HemisphereLight("#d9f4ef", "#23304a", 2));
    const key = new THREE.DirectionalLight("#fff1dc", 3);
    key.position.set(3, 5, 4);
    scene.add(key);

    const mannequin = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: "#a58e7b", roughness: 0.82 });
    const cloth = new THREE.MeshStandardMaterial({ color: "#3a5561", roughness: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: "#17191d", roughness: 0.75 });

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 28, 18), skin);
    head.position.y = 2.15;
    mannequin.add(head);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.75, 8, 16), cloth);
    torso.position.y = 1.35;
    mannequin.add(torso);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.75, 6, 10), skin);
      arm.position.set(side * 0.58, 1.28, 0);
      arm.rotation.z = side * 0.09;
      mannequin.add(arm);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.78, 6, 10), dark);
      leg.position.set(side * 0.18, 0.43, 0);
      mannequin.add(leg);
    }
    if (pose === "Relaxed") mannequin.rotation.z = -0.025;
    scene.add(mannequin);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 48),
      new THREE.MeshStandardMaterial({ color: "#10151a", roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    scene.add(floor);

    const resize = () => {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [background, pose]);

  function savePicture() {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const link = document.createElement("a");
    link.download = `${protagonist.toLowerCase()}-appearance.png`;
    link.href = renderer.domElement.toDataURL("image/png");
    link.click();
  }

  return (
    <div className="viewer-overlay" role="dialog" aria-modal="true" aria-label="3D appearance viewer">
      <header className="viewer-header">
        <button className="characters-back" onClick={onClose}>‹ Characters</button>
        <div>
          <span>MODEL &amp; STYLES</span>
          <strong>{protagonist}</strong>
        </div>
        <div className="viewer-actions">
          <button className="outline-button" onClick={savePicture}>Save picture (PNG)</button>
          <button className="primary-button" onClick={onQueue}>Queue this appearance</button>
        </div>
      </header>

      <div className="viewer-layout">
        <aside className="styles-panel">
          <div className="styles-title">
            <strong>Styles</strong>
            <span>0 loaded</span>
          </div>
          <input
            className="style-search"
            aria-label="Search styles"
            placeholder="Search styles"
            value={styleSearch}
            onChange={(event) => setStyleSearch(event.target.value)}
          />
          <div className="style-list-empty">
            <strong>No styles loaded</strong>
            <span>Add a local GLB model folder in setup.</span>
          </div>
          <div className="worn-section">
            <h4>Worn in this style</h4>
            <p>Unknown until a save and catalog are loaded.</p>
          </div>
        </aside>

        <div className="canvas-column">
          <div className="canvas-toolbar">
            <label>Pose
              <select value={pose} onChange={(event) => setPose(event.target.value)}>
                <option>Idle</option>
                <option>Relaxed</option>
              </select>
            </label>
            <label>Background
              <select value={background} onChange={(event) => setBackground(event.target.value)}>
                <option>Studio</option>
                <option>Dark</option>
              </select>
            </label>
          </div>
          <div ref={mountRef} className="three-mount" />
        </div>

        <aside className="clothing-panel">
          <h3>Clothing</h3>
          <table>
            <thead><tr><th>Source clothing</th><th>Save status</th></tr></thead>
            <tbody><tr><td>Unknown</td><td>Not loaded</td></tr></tbody>
          </table>
          <label>Saved outfit slot
            <select value={outfitSlot} onChange={(event) => setOutfitSlot(event.target.value)}>
              {Array.from({ length: 31 }, (_, index) => (
                <option key={index}>Slot {index + 1}</option>
              ))}
            </select>
          </label>
          <button className="outline-button" onClick={onQueue}>Queue selected clothing</button>
        </aside>
      </div>
    </div>
  );
}
