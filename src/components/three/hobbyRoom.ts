/**
 * Interactive hobby room, built entirely in code (no model files).
 *
 * Framework-agnostic: pass three.js and three addons in, get a small controller
 * back. Used by the React hero (HobbyRoom.tsx) and by the preview artifact.
 *
 * - Orbit: drag to turn (limited to the open side of the room); click inside,
 *   then scroll to zoom; right-drag to pan. Touch: two fingers turn and zoom,
 *   one finger keeps scrolling the page.
 * - Objects carry `userData.hobby` ids: hover lifts them, click flies the camera
 *   to them (you can orbit around the object) and fires easter eggs.
 */
import type * as THREE_NS from "three";

type Three = typeof THREE_NS;
type V3 = [number, number, number];
type Mat = THREE_NS.Material;
type Obj = THREE_NS.Object3D;

export type HobbyId =
  | "triban" | "scott" | "orbea" | "jersey" | "medals" | "ball" | "tent"
  | "camera" | "instax" | "fuji" | "monitors" | "music" | "speakers" | "mic"
  | "scarlett" | "streamdeck" | "pi" | "prints" | "nanoleaf" | "printer" | "badminton";

/* Minimal shapes of the addons we use, so callers can pass them from any build. */
interface OrbitLike {
  target: THREE_NS.Vector3;
  enableDamping: boolean;
  dampingFactor: number;
  enableZoom: boolean;
  enablePan: boolean;
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  minAzimuthAngle: number;
  maxAzimuthAngle: number;
  rotateSpeed: number;
  zoomSpeed: number;
  touches: { ONE?: number | null; TWO?: number | null };
  update(): boolean;
  dispose(): void;
  addEventListener(type: string, fn: () => void): void;
}
export interface RoomAddons {
  OrbitControls: new (camera: THREE_NS.Camera, dom: HTMLElement) => OrbitLike;
  RoundedBoxGeometry: new (w: number, h: number, d: number, segments?: number, radius?: number) => THREE_NS.BufferGeometry;
  RoomEnvironment: new () => THREE_NS.Scene;
}

export interface RoomOptions {
  addons: RoomAddons;
  /** URL of the Mount Fuji photo for the frame and the Instax print. */
  fujiUrl?: string;
  dark?: boolean;
  reducedMotion?: boolean;
  onHover?: (id: HobbyId | null, x: number, y: number) => void;
  onSelect?: (id: HobbyId | null) => void;
  onScore?: (made: number, shots: number) => void;
  onSong?: (index: number) => void;
  /** Fires when the view leaves / returns to the default framing. */
  onMoved?: (moved: boolean) => void;
}

export interface RoomController {
  setDark(dark: boolean): void;
  focus(id: HobbyId | null): void;
  reset(): void;
  dispose(): void;
}

export const SONGS = [
  { artist: "凤凰传奇 Phoenix Legend", title: "月亮之上" },
  { artist: "周杰伦 Jay Chou", title: "晴天" },
  { artist: "陈奕迅 Eason Chan", title: "十年" },
  { artist: "王菲 Faye Wong", title: "红豆" },
];

const BIKE_Y = { triban: 0.95, scott: 2.35, orbea: 3.75 } as const;
const BIKE_Z = { triban: -1.75, scott: -1.45, orbea: -1.75 } as const;

/** Camera position + orbit target per object when focused (all on the open side of the room). */
const VIEWS: Record<HobbyId, { pos: V3; look: V3 }> = {
  triban: { pos: [-1.2, 1.35, 1.5], look: [-4.9, 1.05, BIKE_Z.triban] },
  scott: { pos: [-1.2, 2.75, 1.8], look: [-4.9, 2.45, BIKE_Z.scott] },
  orbea: { pos: [-1.2, 4.15, 1.5], look: [-4.9, 3.85, BIKE_Z.orbea] },
  jersey: { pos: [-0.65, 3.25, 1.4], look: [-0.65, 3.25, -4.0] },
  medals: { pos: [0.85, 3.9, 0.4], look: [0.85, 3.95, -4.0] },
  ball: { pos: [1.2, 2.8, 4.6], look: [-1.9, 2.2, -2.0] },
  tent: { pos: [0.3, 2.5, 4.6], look: [-3.05, 0.35, 0.75] },
  camera: { pos: [4.6, 2.1, 5.0], look: [2.9, 1.45, 2.6] },
  instax: { pos: [1.1, 2.0, 4.6], look: [-0.25, 0.75, 2.7] },
  fuji: { pos: [-2.65, 3.45, 1.2], look: [-2.65, 3.45, -4.0] },
  monitors: { pos: [2.4, 3.1, 0.6], look: [2.4, 2.2, -3.5] },
  music: { pos: [3.6, 2.9, 0.0], look: [3.45, 2.2, -3.5] },
  speakers: { pos: [2.6, 3.3, 0.6], look: [2.6, 1.6, -3.5] },
  mic: { pos: [1.9, 2.5, 0.2], look: [0.95, 2.2, -2.9] },
  scarlett: { pos: [2.75, 2.3, -1.35], look: [2.66, 1.65, -3.32] },
  streamdeck: { pos: [3.8, 2.25, -0.9], look: [3.68, 1.62, -2.6] },
  pi: { pos: [4.6, 2.2, -0.9], look: [4.3, 1.68, -2.85] },
  prints: { pos: [2.9, 4.6, 0.4], look: [2.8, 4.45, -3.8] },
  nanoleaf: { pos: [2.75, 3.6, 0.2], look: [2.75, 3.45, -4.0] },
  badminton: { pos: [1.95, 1.65, 3.3], look: [0.95, 0.2, 1.8] },
  printer: { pos: [0.7, 1.7, -0.6], look: [-0.45, 0.45, -3.5] },
};
const HOME = { pos: [11.0, 7.0, 12.4] as V3, look: [0.4, 2.0, -0.8] as V3 };

export function createHobbyRoom(T: Three, host: HTMLElement, opts: RoomOptions): RoomController {
  const { OrbitControls, RoundedBoxGeometry, RoomEnvironment } = opts.addons;
  const reduced = !!opts.reducedMotion;
  let dark = !!opts.dark;

  // ─── renderer, scene, camera ───────────────────────────────────
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.prepend(renderer.domElement);

  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  (scene as unknown as { environmentIntensity: number }).environmentIntensity = 0.8;

  const camera = new T.PerspectiveCamera(32, 1, 0.05, 120);
  camera.position.set(...HOME.pos);
  const disposables: { dispose(): void }[] = [envTex, pmrem];

  // ─── helpers ───────────────────────────────────────────────────
  const mats = new Map<string, THREE_NS.MeshStandardMaterial>();
  const mat = (color: string, extra: Partial<THREE_NS.MeshStandardMaterialParameters> = {}) => {
    const key = color + JSON.stringify(extra);
    let m = mats.get(key);
    if (!m) {
      m = new T.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...extra });
      mats.set(key, m);
      disposables.push(m);
    }
    return m;
  };
  const metal = (color: string, rough = 0.35) => mat(color, { metalness: 0.85, roughness: rough });
  const plastic = (color: string, rough = 0.45) => mat(color, { roughness: rough });
  const M = (c: string | Mat) => (typeof c === "string" ? mat(c) : c);
  const mesh = (geo: THREE_NS.BufferGeometry, m: Mat | Mat[], parent: Obj, p: V3 = [0, 0, 0], shadow = true) => {
    const o = new T.Mesh(geo, m);
    o.position.set(p[0], p[1], p[2]);
    o.castShadow = shadow;
    o.receiveShadow = true;
    parent.add(o);
    disposables.push(geo);
    return o;
  };
  const box = (w: number, h: number, d: number, c: string | Mat, parent: Obj, p: V3 = [0, 0, 0]) => mesh(new T.BoxGeometry(w, h, d), M(c), parent, p);
  const rbox = (w: number, h: number, d: number, r: number, c: string | Mat, parent: Obj, p: V3 = [0, 0, 0]) =>
    mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) * 0.999), M(c), parent, p);
  const cyl = (rt: number, rb: number, h: number, c: string | Mat, parent: Obj, p: V3 = [0, 0, 0], seg = 24) =>
    mesh(new T.CylinderGeometry(rt, rb, h, seg), M(c), parent, p);
  const disc = (r: number, h: number, c: string | Mat, parent: Obj, p: V3 = [0, 0, 0], seg = 28) => {
    const o = cyl(r, r, h, c, parent, p, seg);
    o.rotation.x = Math.PI / 2;
    return o;
  };
  const sphere = (r: number, c: string | Mat, parent: Obj, p: V3 = [0, 0, 0], seg = 24) => mesh(new T.SphereGeometry(r, seg, Math.max(8, seg * 0.6)), M(c), parent, p);
  const torus = (r: number, t: number, c: string | Mat, parent: Obj, p: V3 = [0, 0, 0], seg = 48, arc = Math.PI * 2) =>
    mesh(new T.TorusGeometry(r, t, 10, seg, arc), M(c), parent, p);
  const UP = new T.Vector3(0, 1, 0);
  const tube = (a: V3, b: V3, r: number, c: string | Mat, parent: Obj, rb = r) => {
    const va = new T.Vector3(...a), vb = new T.Vector3(...b);
    const o = cyl(rb, r, va.distanceTo(vb), c, parent, [0, 0, 0], 14);
    o.position.copy(va).add(vb).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(UP, vb.clone().sub(va).normalize());
    return o;
  };
  const curve = (pts: V3[], r: number, c: string | Mat, parent: Obj, closed = false, seg = 48) =>
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), closed), seg, r, 10, closed), M(c), parent);
  const group = (parent: Obj, p: V3 = [0, 0, 0], id?: HobbyId) => {
    const g = new T.Group();
    g.position.set(p[0], p[1], p[2]);
    if (id) g.userData.hobby = id;
    parent.add(g);
    return g;
  };
  const srgb = (tex: THREE_NS.Texture) => {
    const t = tex as unknown as { colorSpace?: string };
    if ("colorSpace" in tex) t.colorSpace = (T as unknown as { SRGBColorSpace: string }).SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };
  const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d")!;
    draw(ctx);
    const tex = srgb(new T.CanvasTexture(cv));
    disposables.push(tex);
    return { tex, ctx, redraw: (fn: (c: CanvasRenderingContext2D) => void) => { fn(ctx); tex.needsUpdate = true; } };
  };
  const decal = (tex: THREE_NS.Texture, w: number, h: number, parent: Obj, p: V3, rot: V3 = [0, 0, 0]) => {
    const m = new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    disposables.push(m);
    const o = mesh(new T.PlaneGeometry(w, h), m, parent, p, false);
    o.rotation.set(...rot);
    return o;
  };
  const textTex = (text: string, color: string, font: string, w = 512, h = 128, bg?: string) =>
    canvasTex(w, h, (c) => {
      c.clearRect(0, 0, w, h);
      if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
      c.fillStyle = color; c.font = font; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(text, w / 2, h / 2);
    }).tex;
  const noise = (c: CanvasRenderingContext2D, w: number, h: number, alpha: number, n = 9000) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = `rgba(0,0,0,${Math.random() * alpha})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
  };

  // ─── room shell: plaster walls, oak floor, window ──────────────
  const room = group(scene);
  const plaster = canvasTex(256, 256, (c) => { c.fillStyle = "#ffffff"; c.fillRect(0, 0, 256, 256); noise(c, 256, 256, 0.035, 6000); });
  plaster.tex.wrapS = plaster.tex.wrapT = T.RepeatWrapping;
  plaster.tex.repeat.set(4, 3);
  const plankTex = canvasTex(1024, 1024, (c) => {
    const rows = 8;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -180;
      while (x < 1024) {
        const len = 260 + Math.random() * 240;
        const tone = 165 + Math.random() * 30;
        c.fillStyle = `rgb(${tone + 40},${tone + 6},${tone - 45})`;
        c.fillRect(x, r * 128, len, 128);
        for (let g = 0; g < 14; g++) {
          c.strokeStyle = `rgba(110,70,35,${0.05 + Math.random() * 0.08})`;
          c.lineWidth = 1 + Math.random() * 2;
          c.beginPath();
          const y = r * 128 + Math.random() * 128;
          c.moveTo(x, y);
          c.bezierCurveTo(x + len * 0.3, y + 6, x + len * 0.6, y - 6, x + len, y + 2);
          c.stroke();
        }
        c.fillStyle = "rgba(70,45,25,.55)";
        c.fillRect(x, r * 128, 3, 128);
        x += len;
      }
      c.fillStyle = "rgba(70,45,25,.5)";
      c.fillRect(0, r * 128, 1024, 3);
    }
  });
  plankTex.tex.wrapS = plankTex.tex.wrapT = T.RepeatWrapping;
  plankTex.tex.repeat.set(2.2, 2.2);
  const wallMat = new T.MeshStandardMaterial({ color: "#ECE5D3", map: plaster.tex, roughness: 0.95 });
  const wall2Mat = new T.MeshStandardMaterial({ color: "#E2D9C2", map: plaster.tex, roughness: 0.95 });
  const floorMat = new T.MeshStandardMaterial({ color: "#FFFFFF", map: plankTex.tex, roughness: 0.55, metalness: 0 });
  disposables.push(wallMat, wall2Mat, floorMat);
  mesh(new T.BoxGeometry(10.4, 0.3, 8.4), floorMat, room, [0, -0.15, 0], false);
  mesh(new T.BoxGeometry(10.4, 6.4, 0.25), wallMat, room, [0, 3.2, -4.32], false);
  mesh(new T.BoxGeometry(0.25, 6.4, 8.4), wall2Mat, room, [-5.32, 3.2, 0], false);
  rbox(10.4, 0.24, 0.06, 0.02, plastic("#F7F3E8"), room, [0, 0.12, -4.17]);
  rbox(0.06, 0.24, 8.4, 0.02, plastic("#F7F3E8"), room, [-5.17, 0.12, 0]);
  // window on the left wall, front part, with daylight
  const win = group(room, [-5.15, 3.0, 2.6]);
  const frameM = plastic("#F7F3E8", 0.4);
  rbox(0.12, 2.4, 0.12, 0.03, frameM, win, [0, 0, -1.0]);
  rbox(0.12, 2.4, 0.12, 0.03, frameM, win, [0, 0, 1.0]);
  rbox(0.12, 0.12, 2.12, 0.03, frameM, win, [0, 1.2, 0]);
  rbox(0.2, 0.12, 2.3, 0.03, frameM, win, [0.05, -1.2, 0]);
  rbox(0.08, 2.3, 0.06, 0.02, frameM, win, [0, 0, 0]);
  const skyMat = new T.MeshBasicMaterial({ color: "#CFE3F2" });
  disposables.push(skyMat);
  const sky = mesh(new T.PlaneGeometry(2.0, 2.3), skyMat, win, [-0.04, 0, 0], false);
  sky.rotation.y = Math.PI / 2;
  // rug
  const rugTex = canvasTex(512, 512, (c) => {
    const rings: [number, string][] = [[256, "#1F3A2E"], [244, "#C9A15A"], [236, "#ECE5D3"], [150, "#DED3B8"], [142, "#ECE5D3"]];
    for (const [r, col] of rings) { c.fillStyle = col; c.beginPath(); c.arc(256, 256, r, 0, Math.PI * 2); c.fill(); }
    noise(c, 512, 512, 0.08, 14000);
  });
  const rugMat = new T.MeshStandardMaterial({ map: rugTex.tex, roughness: 1, transparent: true, alphaTest: 0.5 });
  disposables.push(rugMat);
  const rug = mesh(new T.CircleGeometry(1.7, 64), rugMat, room, [-0.6, 0.012, 1.7], false);
  rug.rotation.x = -Math.PI / 2;
  rug.scale.set(1.25, 0.88, 1);

  // ─── bikes (left wall) ─────────────────────────────────────────
  const wheels: Obj[] = [];
  const spinning = new Map<Obj, number>();
  const bikeGroups: Record<string, Obj> = {};
  interface BikeSpec { frame: Mat; logo: string; brand: string; road: boolean; tan: boolean; detail?: Mat }
  function bike(id: "triban" | "scott" | "orbea", spec: BikeSpec) {
    const { frame: fm, logo, brand, road, tan } = spec;
    const U = 1.3; // metres → room units
    const g = group(room, [-4.92, BIKE_Y[id], BIKE_Z[id]], id);
    g.rotation.y = Math.PI / 2;
    bikeGroups[id] = g;
    const P = (x: number, y: number, z = 0): V3 => [x * U, y * U, z * U];
    const blk = plastic("#17191F", 0.5);
    const alu = metal("#B9BEC6", 0.3);
    const bb = P(0, 0), rear = P(-0.42, 0.07), front = P(0.6, 0.07);
    const seatTop = P(-0.17, road ? 0.5 : 0.52), headTop = P(0.4, road ? 0.55 : 0.58), headLow = P(0.45, 0.4);
    const r = 0.018 * U;
    tube(bb, seatTop, r * 1.05, fm, g);
    tube(seatTop, headTop, r, fm, g);
    tube(bb, headLow, r * 1.3, fm, g, r * 1.4);
    tube(headLow, headTop, r * 1.45, spec.detail ?? fm, g, r * 1.6);
    for (const z of [-0.035, 0.035]) {
      tube(bb, [rear[0], rear[1], z * U], r * 0.6, fm, g, r * 0.8);
      tube([seatTop[0], seatTop[1] - 0.03 * U, 0], [rear[0], rear[1], z * U], r * 0.5, fm, g, r * 0.6);
      curve([headLow, [0.5 * U, 0.25 * U, z * 0.7 * U], [front[0] - 0.01 * U, front[1] + 0.02 * U, z * U], [front[0], front[1], z * U]], r * 0.62, fm, g, false, 16);
    }
    // seatpost, saddle
    tube(seatTop, P(-0.22, 0.69), r * 0.75, blk, g);
    const saddle = sphere(1, plastic("#111318", 0.6), g, P(-0.22, 0.715), 20);
    saddle.scale.set(0.15 * U, 0.025 * U, 0.06 * U);
    // stem + drop bars + hoods
    tube(headTop, P(0.42, 0.61), r * 0.9, blk, g);
    tube(P(0.42, 0.61), P(0.52, 0.63), r * 0.8, blk, g);
    curve([P(0.52, 0.63, -0.21), P(0.52, 0.63, 0.21)], r * 0.6, blk, g, false, 6);
    for (const s of [-1, 1]) {
      curve([P(0.52, 0.63, 0.21 * s), P(0.6, 0.62, 0.215 * s), P(0.63, 0.54, 0.22 * s), P(0.58, 0.47, 0.225 * s), P(0.5, 0.48, 0.225 * s)], r * 0.6, blk, g, false, 24);
      rbox(0.07 * U, 0.04 * U, 0.03 * U, 0.01, blk, g, P(0.6, 0.64, 0.215 * s));
    }
    // drivetrain: chainring, cranks, pedals, cassette, chain, derailleur
    const ring = torus(0.1 * U, 0.006 * U, alu, g, P(0, 0, 0.05), 40);
    ring.rotation.z = 0.3;
    disc(0.095 * U, 0.004 * U, metal("#2A2E36", 0.4), g, P(0, 0, 0.05), 32);
    for (const [s, z] of [[1, 0.07], [-1, -0.07]] as const) {
      const arm = tube(P(0, 0, z), P(0.06 * s, -0.16 * s, z), r * 0.7, blk, g);
      arm.castShadow = true;
      rbox(0.09 * U, 0.015 * U, 0.06 * U, 0.008, blk, g, P(0.06 * s, -0.16 * s, z + 0.03 * Math.sign(z)));
    }
    for (let k = 0; k < 6; k++) disc((0.05 - k * 0.006) * U, 0.003 * U, alu, g, P(-0.42, 0.07, 0.03 + k * 0.006), 24);
    curve([P(0, 0.1, 0.05), P(-0.42, 0.12, 0.04), P(-0.47, 0.07, 0.04), P(-0.42, 0.02, 0.04), P(0, -0.1, 0.05), P(0.1, 0, 0.05)], 0.005 * U, metal("#6B7078", 0.5), g, true, 80);
    rbox(0.04 * U, 0.09 * U, 0.02 * U, 0.008, blk, g, P(-0.42, 0.0, 0.06));
    // wheels: tyre (tan wall on gravel), rim, spokes, hub, rotor
    for (const c of [rear, front]) {
      const w = group(g, c);
      const tyreR = road ? 0.335 : 0.345, tyreT = road ? 0.014 : 0.022;
      torus(tyreR * U, tyreT * U, plastic("#141518", 0.85), w, [0, 0, 0], 64);
      if (tan) torus((tyreR - 0.012) * U, tyreT * 0.75 * U, plastic("#BC9566", 0.85), w, [0, 0, 0], 64);
      const rim = torus((road ? 0.29 : 0.312) * U, (road ? 0.03 : 0.012) * U, road ? plastic("#16171B", 0.35) : alu, w, [0, 0, 0], 64);
      rim.scale.z = road ? 0.45 : 1;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const side = k % 2 ? 0.025 : -0.025;
        tube([0, 0, side * U], [Math.cos(a) * 0.3 * U, Math.sin(a) * 0.3 * U, 0], 0.0018 * U, metal("#C9CDD3", 0.3), w);
      }
      disc(0.025 * U, 0.1 * U, alu, w, [0, 0, 0], 20);
      disc(0.08 * U, 0.003 * U, metal("#A3A8B0", 0.25), w, [0, 0, -0.045 * U], 32);
      wheels.push(w);
    }
    // brand decal on both sides of the down tube
    const dt = new T.Vector3(...headLow).sub(new T.Vector3(...bb));
    const ang = Math.atan2(dt.y, dt.x);
    const tex = textTex(brand, logo, "italic 900 92px Archivo, Arial, sans-serif");
    for (const s of [1, -1]) decal(tex, 0.26 * U, 0.06 * U, g, [dt.x * 0.48, dt.y * 0.48, s * (r * 1.32)], [0, s > 0 ? 0 : Math.PI, s > 0 ? ang : -ang]);
    // wall hooks
    const hook = metal("#30343E", 0.4);
    // two short arms out of the wall, cradling the top tube
    for (const dz of [0.12, -0.38]) {
      const wy = BIKE_Y[id] + 0.66 + (dz < 0 ? 0.05 : 0);
      rbox(0.04, 0.12, 0.1, 0.015, hook, room, [-5.17, wy, BIKE_Z[id] + dz]);
      const arm = cyl(0.016, 0.016, 0.3, hook, room, [-5.02, wy - 0.035, BIKE_Z[id] + dz], 10);
      arm.rotation.z = Math.PI / 2;
      cyl(0.022, 0.022, 0.06, plastic("#111318", 0.9), room, [-4.86, wy - 0.01, BIKE_Z[id] + dz], 10);
    }
  }
  // Colourways: Triban GRVL 520 Subcompact (red), Scott Addict Gravel 30 (white / splatter blue),
  // Orbea Orca M30iLTD PWR 2024 (Orange Cloud matt / Stone Blue).
  const splatter = canvasTex(512, 512, (c) => {
    c.fillStyle = "#F6F6F3"; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      // tubes stretch the texture ~14x along their length, so dots are drawn wide to read as round
      const x = Math.random() * 512, y = Math.random() * 512, rr = Math.pow(Math.random(), 2.5) * 5 + 1;
      c.fillStyle = Math.random() > 0.3 ? "#2F64C8" : "#16357A";
      c.beginPath(); c.ellipse(x, y, rr * 14, rr * (0.7 + Math.random() * 0.5), 0, 0, Math.PI * 2); c.fill();
    }
  });
  splatter.tex.wrapS = splatter.tex.wrapT = T.RepeatWrapping;
  splatter.tex.repeat.set(1, 0.8);
  const scottMat = new T.MeshStandardMaterial({ map: splatter.tex, roughness: 0.3, metalness: 0.05 });
  disposables.push(scottMat);
  bike("triban", { frame: mat("#B71F2A", { roughness: 0.3, metalness: 0.2 }), logo: "#FFFFFF", brand: "TRIBAN", road: false, tan: false });
  bike("scott", { frame: scottMat, logo: "#2453A6", brand: "SCOTT", road: false, tan: false });
  bike("orbea", { frame: mat("#D24E1C", { roughness: 0.55, metalness: 0.05 }), logo: "#5C7488", brand: "ORBEA", road: true, tan: false, detail: mat("#5C7488", { roughness: 0.55 }) });

  // ─── back wall: Fuji frame, jersey shadow box, medals, hoop, shelf ─
  const glassMat = new T.MeshStandardMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.08, roughness: 0.05, metalness: 0.2 });
  disposables.push(glassMat);
  const fujiFrame = group(room, [-2.65, 3.45, -4.13], "fuji");
  rbox(1.8, 1.3, 0.08, 0.02, plastic("#1F3A2E", 0.4), fujiFrame);
  box(1.58, 1.08, 0.02, "#F7F3E8", fujiFrame, [0, 0, 0.045]);
  const photoMat = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5 });
  disposables.push(photoMat);
  mesh(new T.PlaneGeometry(1.42, 0.8), photoMat, fujiFrame, [0, 0.02, 0.058], false);
  mesh(new T.PlaneGeometry(1.7, 1.2), glassMat, fujiFrame, [0, 0, 0.07], false);

  const jersey = group(room, [-0.65, 3.25, -4.13], "jersey");
  rbox(1.9, 2.25, 0.18, 0.03, plastic("#1F3A2E", 0.4), jersey, [0, 0, 0]);
  box(1.72, 2.07, 0.02, plastic("#F3EBDD", 0.9), jersey, [0, 0, 0.08]);
  const jShape = new T.Shape();
  jShape.moveTo(-0.32, -0.46);
  jShape.lineTo(0.32, -0.46);
  jShape.lineTo(0.3, 0.16);
  jShape.quadraticCurveTo(0.17, 0.2, 0.16, 0.42);
  jShape.lineTo(0.085, 0.45);
  jShape.quadraticCurveTo(0, 0.3, -0.085, 0.45);
  jShape.lineTo(-0.16, 0.42);
  jShape.quadraticCurveTo(-0.17, 0.2, -0.3, 0.16);
  jShape.closePath();
  const jerseyTex = canvasTex(512, 720, (c) => {
    c.fillStyle = "#1D428A"; c.fillRect(0, 0, 512, 720);
    for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; c.fillRect(Math.random() * 512, Math.random() * 720, 2, 2); }
    c.strokeStyle = "#FFC72C"; c.lineWidth = 18;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(512, 0); c.stroke();
    c.textAlign = "center"; c.fillStyle = "#FFC72C";
    c.font = "900 68px Archivo, Arial, sans-serif"; c.fillText("CURRY", 256, 300);
    c.lineWidth = 8; c.strokeStyle = "#FFFFFF";
    c.font = "900 260px Archivo, Arial, sans-serif"; c.strokeText("30", 256, 560); c.fillText("30", 256, 560);
  });
  jerseyTex.tex.repeat.set(1 / 0.64, 1 / 0.91);
  jerseyTex.tex.offset.set(0.5, 0.505);
  const jm = new T.MeshStandardMaterial({ map: jerseyTex.tex, roughness: 0.75 });
  disposables.push(jm);
  const jGeo = new T.ExtrudeGeometry(jShape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 16 });
  const jMesh = mesh(jGeo, jm, jersey, [0, -0.05, 0.1]);
  jMesh.scale.set(2.2, 2.0, 1);
  // gold trim on neck and arm holes
  const trim = plastic("#FFC72C", 0.5);
  curve([[-0.085 * 2.2, 0.4, 0.15], [0, 0.55 * 0.55, 0.15], [0.085 * 2.2, 0.4, 0.15]], 0.012, trim, jersey, false, 16);
  for (const s of [-1, 1]) curve([[s * 0.16 * 2.2, 0.79, 0.15], [s * 0.17 * 2.2, 0.36, 0.15], [s * 0.3 * 2.2, 0.27, 0.15]], 0.012, trim, jersey, false, 16);
  box(0.5, 0.05, 0.03, metal("#C9CDD2"), jersey, [0, 0.98, 0.12]);
  mesh(new T.PlaneGeometry(1.8, 2.15), glassMat, jersey, [0, 0, 0.1], false);

  const medals = group(room, [0.85, 4.55, -4.13], "medals");
  rbox(0.95, 0.06, 0.08, 0.02, metal("#30343E", 0.4), medals);
  const medalSwing: Obj[] = [];
  const medalFace = canvasTex(256, 256, (c) => {
    const g2 = c.createRadialGradient(110, 100, 10, 128, 128, 128);
    g2.addColorStop(0, "#F3D27A"); g2.addColorStop(1, "#B8862F");
    c.fillStyle = g2; c.beginPath(); c.arc(128, 128, 126, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "rgba(90,60,10,.6)"; c.lineWidth = 6; c.beginPath(); c.arc(128, 128, 104, 0, Math.PI * 2); c.stroke();
    c.fillStyle = "rgba(70,45,5,.85)"; c.textAlign = "center"; c.font = "900 40px Archivo, Arial"; c.fillText("HALF", 128, 118); c.font = "800 34px Archivo, Arial"; c.fillText("21.1 K", 128, 162);
  });
  const medalFaceMat = new T.MeshStandardMaterial({ map: medalFace.tex, metalness: 0.7, roughness: 0.35 });
  disposables.push(medalFaceMat);
  [["#B8862B", "#FFFFFF", -0.3, 0.5], ["#1F3A2E", "#B8862B", 0.03, 0.44], ["#4E7D63", "#1F3A2E", 0.33, 0.52]].forEach(([c1, c2, x, len]) => {
    const m = group(medals, [x as number, 0, 0.06]);
    const ribTex = canvasTex(64, 256, (c) => { c.fillStyle = c1 as string; c.fillRect(0, 0, 64, 256); c.fillStyle = c2 as string; c.fillRect(26, 0, 12, 256); });
    const ribMat = new T.MeshStandardMaterial({ map: ribTex.tex, roughness: 0.8, side: T.DoubleSide });
    disposables.push(ribMat);
    for (const s of [-1, 1]) {
      const rib = mesh(new T.PlaneGeometry(0.07, len as number), ribMat, m, [s * 0.05, -(len as number) / 2, 0]);
      rib.rotation.z = s * 0.12;
    }
    const y = -(len as number) - 0.13;
    const prof = [new T.Vector2(0, -0.012), new T.Vector2(0.15, -0.012), new T.Vector2(0.165, 0), new T.Vector2(0.15, 0.012), new T.Vector2(0, 0.012)];
    const body = mesh(new T.LatheGeometry(prof, 40), metal("#C9A04A", 0.3), m, [0, y, 0]);
    body.rotation.x = Math.PI / 2;
    mesh(new T.CircleGeometry(0.148, 40), medalFaceMat, m, [0, y, 0.0135], false);
    torus(0.025, 0.006, metal("#C9A04A"), m, [0, y + 0.17, 0], 16);
    medalSwing.push(m);
  });

  // mini hoop with a real net
  const hoop = group(room, [-4.1, 4.75, -4.13]);
  rbox(1.25, 0.82, 0.05, 0.02, plastic("#FAFAFA", 0.3), hoop);
  const sq = plastic("#B8862B", 0.4);
  box(0.46, 0.03, 0.056, sq, hoop, [0, 0.02, 0]); box(0.46, 0.03, 0.056, sq, hoop, [0, -0.28, 0]);
  box(0.03, 0.33, 0.056, sq, hoop, [-0.215, -0.13, 0]); box(0.03, 0.33, 0.056, sq, hoop, [0.215, -0.13, 0]);
  box(1.25, 0.03, 0.056, sq, hoop, [0, 0.4, 0]); box(1.25, 0.03, 0.056, sq, hoop, [0, -0.4, 0]);
  const rim = torus(0.24, 0.018, metal("#B8862B", 0.45), hoop, [0, -0.36, 0.3], 40);
  rim.rotation.x = Math.PI / 2;
  rbox(0.12, 0.08, 0.3, 0.02, metal("#B8862B", 0.45), hoop, [0, -0.38, 0.13]);
  const netM = plastic("#FFFFFF", 0.9);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, b = ((k + 1.5) / 12) * Math.PI * 2;
    tube([Math.cos(a) * 0.24, -0.36, 0.3 + Math.sin(a) * 0.24], [Math.cos(b) * 0.15, -0.68, 0.3 + Math.sin(b) * 0.15], 0.004, netM, hoop);
    tube([Math.cos(a) * 0.24, -0.36, 0.3 + Math.sin(a) * 0.24], [Math.cos(a - 1.5 * Math.PI / 6) * 0.15, -0.68, 0.3 + Math.sin(a - 1.5 * Math.PI / 6) * 0.15], 0.004, netM, hoop);
  }
  const rimWorld = new T.Vector3(-4.1, 4.75 - 0.36, -4.13 + 0.3);

  // basketball with real seams
  const ballTex = canvasTex(1024, 512, (c) => {
    c.fillStyle = "#C9612A"; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 26000; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? "0,0,0" : "255,190,140"},${Math.random() * 0.08})`; c.fillRect(Math.random() * 1024, Math.random() * 512, 2, 2); }
    c.strokeStyle = "#1E140E"; c.lineWidth = 7;
    c.beginPath(); c.moveTo(0, 256); c.lineTo(1024, 256); c.stroke();
    for (const x of [256, 768]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 512); c.stroke(); }
    for (const x0 of [0, 512]) {
      c.beginPath();
      for (let y = 0; y <= 512; y += 4) { const x = x0 + 128 + Math.sin((y / 512) * Math.PI) * 110 * (x0 ? -1 : 1) + (x0 ? 256 : 0); if (y === 0) c.moveTo(x, y); else c.lineTo(x, y); }
      c.stroke();
    }
  });
  const ballMat = new T.MeshStandardMaterial({ map: ballTex.tex, roughness: 0.75 });
  disposables.push(ballMat);
  const ballG = group(room, [0.1, 0.3, 1.0], "ball");
  const ball = mesh(new T.SphereGeometry(0.3, 40, 28), ballMat, ballG);
  const ballHome = ballG.position.clone();

  // shelf with 3D prints
  const prints = group(room, [2.8, 4.3, -4.0], "prints");
  rbox(2.7, 0.07, 0.5, 0.02, mat("#BFA57A", { map: plankTex.tex, roughness: 0.6 }), prints);
  for (const x of [-1.1, 1.1]) rbox(0.05, 0.28, 0.42, 0.01, metal("#30343E", 0.4), prints, [x, -0.16, -0.02]);
  const pla = (c: string) => mat(c, { roughness: 0.55 });
  // Benchy: hull + cabin + chimney
  const hull = new T.Shape();
  hull.moveTo(-0.24, 0); hull.lineTo(0.16, 0); hull.quadraticCurveTo(0.3, 0.02, 0.32, 0.14); hull.lineTo(-0.26, 0.14); hull.closePath();
  const benchy = group(prints, [-0.85, 0.04, 0]);
  const hullMesh = mesh(new T.ExtrudeGeometry(hull, { depth: 0.2, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), pla("#B8862B"), benchy, [0, 0, -0.1]);
  hullMesh.castShadow = true;
  rbox(0.2, 0.16, 0.16, 0.02, pla("#B8862B"), benchy, [-0.06, 0.24, 0]);
  rbox(0.24, 0.03, 0.2, 0.01, pla("#B8862B"), benchy, [-0.06, 0.33, 0]);
  cyl(0.03, 0.035, 0.12, pla("#B8862B"), benchy, [-0.12, 0.4, 0], 16);
  // twisted vase
  const vasePts: THREE_NS.Vector2[] = [];
  for (let i = 0; i <= 16; i++) vasePts.push(new T.Vector2(0.07 + Math.sin((i / 16) * Math.PI) * 0.09 + (i === 0 ? -0.02 : 0), i * 0.03));
  const vaseGeo = new T.LatheGeometry(vasePts, 9);
  const vp = vaseGeo.attributes.position;
  for (let i = 0; i < vp.count; i++) {
    const y = vp.getY(i), a = y * 4, x = vp.getX(i), z = vp.getZ(i);
    vp.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
  }
  vaseGeo.computeVertexNormals();
  mesh(vaseGeo, pla("#1F3A2E"), prints, [-0.1, 0.035, 0]);
  // little planet with ring
  sphere(0.15, pla("#4E7D63"), prints, [0.55, 0.22, 0], 28);
  const pr = torus(0.24, 0.012, pla("#C9A15A"), prints, [0.55, 0.22, 0], 48);
  pr.rotation.x = 1.25;
  // low-poly fox
  const fox = group(prints, [1.0, 0.04, 0]);
  mesh(new T.IcosahedronGeometry(0.1, 0), pla("#F26A1B"), fox, [0, 0.12, 0]).scale.set(1.3, 0.9, 0.8);
  mesh(new T.ConeGeometry(0.07, 0.14, 4), pla("#F26A1B"), fox, [0.15, 0.2, 0]).rotation.z = -1.2;
  for (const s of [-1, 1]) mesh(new T.ConeGeometry(0.025, 0.06, 4), pla("#F26A1B"), fox, [0.13, 0.28, s * 0.03]);
  mesh(new T.ConeGeometry(0.05, 0.2, 5), pla("#F7F3E8"), fox, [-0.18, 0.12, 0]).rotation.z = 1.9;

  // ─── desk setup (back wall, right) ─────────────────────────────
  const desk = group(room, [2.6, 0, -3.2]);
  const oak = mat("#E0C29C", { map: plankTex.tex, roughness: 0.5 });
  rbox(4.3, 0.09, 1.6, 0.03, oak, desk, [0, 1.5, 0]);
  const legM = metal("#1C2233", 0.45);
  for (const sx of [-1.9, 1.9]) {
    rbox(0.08, 1.45, 0.08, 0.02, legM, desk, [sx, 0.73, 0]);
    rbox(0.1, 0.05, 1.3, 0.02, legM, desk, [sx, 0.03, 0]);
  }
  rbox(3.7, 0.08, 0.06, 0.02, legM, desk, [0, 1.36, -0.55]);
  rbox(2.6, 0.01, 0.75, 0.01, plastic("#2A3042", 0.95), desk, [0.1, 1.55, 0.4]);
  // keyboard + mouse
  rbox(1.05, 0.045, 0.34, 0.02, plastic("#2A2E38", 0.4), desk, [0, 1.58, 0.38]);
  for (let rr = 0; rr < 5; rr++) for (let k = 0; k < 14; k++) rbox(0.06, 0.025, 0.055, 0.008, plastic(rr === 4 && k > 3 && k < 10 ? "#DED3B8" : "#ECE5D3", 0.5), desk, [-0.46 + k * 0.071, 1.61, 0.26 + rr * 0.062]);
  const mouse = sphere(1, plastic("#2A2E38", 0.35), desk, [0.72, 1.58, 0.4], 20);
  mouse.scale.set(0.06, 0.035, 0.1);
  // monitors (BenQ PD2706U + second screen)
  const screenL = canvasTex(1024, 600, (c) => drawKdrama(c));
  const screenR = canvasTex(1024, 600, (c) => drawPlayer(c, 0));
  const monitors = group(desk, [-0.82, 0, -0.32], "monitors");
  const music = group(desk, [0.9, 0, -0.32], "music");
  const screenMats: THREE_NS.MeshBasicMaterial[] = [];
  function monitor(parent: THREE_NS.Group, tex: THREE_NS.Texture, rotY: number, label: string) {
    parent.rotation.y = rotY;
    rbox(1.66, 0.98, 0.05, 0.02, plastic("#1B1E25", 0.35), parent, [0, 2.45, 0]);
    rbox(1.2, 0.6, 0.12, 0.05, plastic("#2A2E38", 0.4), parent, [0, 2.42, -0.07]);
    const sm = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
    screenMats.push(sm);
    disposables.push(sm);
    mesh(new T.PlaneGeometry(1.6, 0.9), sm, parent, [0, 2.47, 0.027], false);
    rbox(0.12, 0.6, 0.06, 0.02, metal("#5A5F68", 0.4), parent, [0, 1.85, -0.12]);
    rbox(0.55, 0.025, 0.32, 0.02, metal("#5A5F68", 0.4), parent, [0, 1.565, -0.05]);
    if (label) decal(textTex(label, "#9AA0A8", "700 40px Arial", 512, 64), 0.36, 0.045, parent, [0, 1.975, 0.027]);
  }
  monitor(monitors, screenL.tex, 0.1, "BenQ PD2706U");
  monitor(music, screenR.tex, -0.1, "");
  // PreSonus Eris 4.5
  const speakers = group(desk, [0, 0, -0.32], "speakers");
  const cones: Obj[] = [];
  for (const sx of [-1.94, 1.94]) {
    const sp = group(speakers, [sx, 1.545, 0]);
    sp.rotation.y = sx < 0 ? 0.28 : -0.28;
    rbox(0.42, 0.64, 0.44, 0.03, plastic("#24272F", 0.55), sp, [0, 0.32, 0]);
    rbox(0.4, 0.62, 0.02, 0.02, plastic("#30343E", 0.5), sp, [0, 0.32, 0.215]);
    const coneProf = [new T.Vector2(0.02, -0.02), new T.Vector2(0.06, 0.0), new T.Vector2(0.13, 0.03), new T.Vector2(0.14, 0.035)];
    const cone = mesh(new T.LatheGeometry(coneProf, 32), plastic("#1B1E25", 0.7), sp, [0, 0.23, 0.215]);
    cone.rotation.x = -Math.PI / 2;
    torus(0.14, 0.012, metal("#7A808A", 0.3), sp, [0, 0.23, 0.225], 40);
    sphere(0.035, metal("#C9CDD2", 0.2), sp, [0, 0.23, 0.215], 16);
    sphere(0.03, metal("#C9CDD2", 0.2), sp, [0, 0.49, 0.222], 16).scale.z = 0.5;
    const led = new T.MeshStandardMaterial({ color: "#1A1F2E", emissive: "#4B8CFF", emissiveIntensity: 1.5 });
    disposables.push(led);
    sphere(0.01, led, sp, [0.14, 0.07, 0.228], 8);
    cones.push(cone);
  }
  // Focusrite Scarlett 2i2
  const scarlett = group(desk, [0.06, 1.545, -0.12], "scarlett"); // under the screens
  rbox(0.52, 0.12, 0.3, 0.025, metal("#C8232C", 0.35), scarlett, [0, 0.06, 0]);
  const halos: THREE_NS.MeshStandardMaterial[] = [];
  for (const kx of [-0.17, -0.03]) {
    disc(0.025, 0.02, plastic("#1B1E25"), scarlett, [kx, 0.07, 0.152], 20);
    const hm = new T.MeshStandardMaterial({ color: "#2A2E38", emissive: "#3BD16F", emissiveIntensity: 0.8 });
    halos.push(hm);
    disposables.push(hm);
    torus(0.042, 0.006, hm, scarlett, [kx, 0.07, 0.151], 24);
  }
  disc(0.04, 0.03, metal("#2A2E36", 0.3), scarlett, [0.12, 0.07, 0.152], 24);
  disc(0.012, 0.02, metal("#C9CDD2", 0.2), scarlett, [0.21, 0.04, 0.152], 12);
  decal(textTex("Focusrite", "#FFFFFF", "700 60px Arial", 512, 96), 0.16, 0.03, scarlett, [-0.1, 0.121, 0.03], [-Math.PI / 2, 0, 0]);
  // Stream Deck with icon keys
  const deck = group(desk, [1.08, 1.545, 0.62], "streamdeck");
  rbox(0.2, 0.04, 0.14, 0.015, plastic("#1B1E25"), deck, [0, 0.02, -0.03]);
  const deckBody = group(deck, [0, 0.08, 0]);
  deckBody.rotation.x = -0.55;
  rbox(0.48, 0.05, 0.3, 0.02, plastic("#16181D", 0.4), deckBody);
  const keyMats: THREE_NS.MeshStandardMaterial[] = [];
  const keyColors = ["#B8862B", "#4E7D63", "#C9A15A", "#4B8CFF", "#C8232C", "#F26A1B", "#F7F3E8", "#3BD16F"];
  const glyphs = ["▶", "●", "♪", "✂", "⏸", "★", "◐", "⌂", "✉", "⚙", "◼", "♥", "↺", "☀", "⏭"];
  for (let rr = 0; rr < 3; rr++) for (let k = 0; k < 5; k++) {
    const idx = rr * 5 + k;
    const kt = canvasTex(64, 64, (c) => {
      c.fillStyle = "#0E1014"; c.fillRect(0, 0, 64, 64);
      c.fillStyle = keyColors[idx % keyColors.length]; c.font = "700 36px Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(glyphs[idx], 32, 34);
    });
    const km = new T.MeshStandardMaterial({ map: kt.tex, emissive: "#FFFFFF", emissiveMap: kt.tex, emissiveIntensity: 0.25, roughness: 0.3 });
    keyMats.push(km);
    disposables.push(km);
    rbox(0.075, 0.02, 0.075, 0.01, km, deckBody, [-0.18 + k * 0.09, 0.033, -0.09 + rr * 0.09]).castShadow = false;
  }
  // Shure MV7X on a spring boom arm
  const mic = group(desk, [-2.08, 1.545, -0.73], "mic");
  rbox(0.14, 0.18, 0.14, 0.02, metal("#1C1F26", 0.4), mic, [0, 0.09, 0]);
  const armM = metal("#17191E", 0.4);
  const A1: V3 = [0, 0.18, 0], A2: V3 = [0.2, 1.05, 0.32], A3: V3 = [0.58, 0.9, 1.05];
  for (const off of [-0.025, 0.025]) {
    tube([A1[0] + off, A1[1], A1[2]], [A2[0] + off, A2[1], A2[2]], 0.012, armM, mic);
    tube([A2[0] + off, A2[1], A2[2]], [A3[0] + off, A3[1], A3[2]], 0.011, armM, mic);
  }
  const helix: V3[] = [];
  for (let i = 0; i <= 60; i++) { const tt = i / 60, a = tt * Math.PI * 16; helix.push([0.08 + tt * 0.12 + Math.cos(a) * 0.015, 0.4 + tt * 0.35 + Math.sin(a) * 0.015, 0.1 + tt * 0.15]); }
  curve(helix, 0.004, metal("#8A9099", 0.3), mic, false, 240);
  sphere(0.03, armM, mic, A2, 12);
  const micBody = group(mic, [A3[0] + 0.02, A3[1] - 0.2, A3[2] + 0.05]);
  micBody.rotation.x = -0.35;
  rbox(0.15, 0.3, 0.12, 0.05, plastic("#16181D", 0.35), micBody);
  const grille = canvasTex(128, 128, (c) => { c.fillStyle = "#2B2E36"; c.fillRect(0, 0, 128, 128); c.fillStyle = "#0E1014"; for (let y = 4; y < 128; y += 8) for (let x = 4 + ((y / 8) % 2) * 4; x < 128; x += 8) { c.beginPath(); c.arc(x, y, 2.4, 0, Math.PI * 2); c.fill(); } });
  const grilleMat = new T.MeshStandardMaterial({ map: grille.tex, metalness: 0.6, roughness: 0.4 });
  disposables.push(grilleMat);
  mesh(new T.PlaneGeometry(0.12, 0.16), grilleMat, micBody, [0, 0.05, 0.061], false);
  torus(0.11, 0.012, armM, micBody, [0, -0.04, 0], 24, Math.PI).rotation.y = Math.PI / 2;
  const onAirMat = new T.MeshStandardMaterial({ color: "#20242C", emissive: "#B8862B", emissiveIntensity: 0.2 });
  disposables.push(onAirMat);
  rbox(0.07, 0.012, 0.01, 0.004, onAirMat, micBody, [0, -0.06, 0.062]);
  // Raspberry Pi 5 in its cage
  const pi = group(desk, [1.78, 1.545, 0.36], "pi");
  rbox(0.46, 0.025, 0.32, 0.01, plastic("#2C7A47", 0.5), pi, [0, 0.07, 0]);
  rbox(0.1, 0.012, 0.1, 0.005, plastic("#111214", 0.4), pi, [0.02, 0.09, 0.02]);
  rbox(0.06, 0.01, 0.06, 0.004, plastic("#111214", 0.4), pi, [-0.1, 0.09, -0.05]);
  for (let k = 0; k < 2; k++) rbox(0.07, 0.07, 0.07, 0.008, metal("#C9CDD2", 0.25), pi, [0.19, 0.12, -0.1 + k * 0.09]);
  rbox(0.08, 0.075, 0.08, 0.008, metal("#C9CDD2", 0.25), pi, [0.19, 0.12, 0.1]);
  const fan = group(pi, [-0.04, 0.12, 0.03]);
  rbox(0.14, 0.03, 0.14, 0.01, metal("#2A2E36", 0.35), fan);
  const blades = group(fan, [0, 0.018, 0]);
  for (let k = 0; k < 7; k++) { const bl = rbox(0.055, 0.004, 0.018, 0.002, plastic("#16181D"), blades, [Math.cos((k / 7) * 6.28) * 0.03, 0, Math.sin((k / 7) * 6.28) * 0.03]); bl.rotation.y = -(k / 7) * 6.28; }
  const cageM = metal("#9AA0A8", 0.3);
  for (const cx of [-0.25, 0.25]) for (const cz of [-0.18, 0.18]) cyl(0.012, 0.012, 0.34, cageM, pi, [cx, 0.17, cz], 10);
  for (const cy of [0.005, 0.34]) {
    for (const cz of [-0.18, 0.18]) rbox(0.52, 0.018, 0.018, 0.006, cageM, pi, [0, cy, cz]);
    for (const cx of [-0.25, 0.25]) rbox(0.018, 0.018, 0.38, 0.006, cageM, pi, [cx, cy, 0]);
  }
  for (let k = -2; k <= 2; k++) rbox(0.008, 0.008, 0.36, 0.003, cageM, pi, [k * 0.08, 0.34, 0]);
  const ledMat = new T.MeshStandardMaterial({ color: "#20242C", emissive: "#3BD16F", emissiveIntensity: 1 });
  disposables.push(ledMat);
  sphere(0.01, ledMat, pi, [-0.2, 0.09, 0.14], 8);
  // Nanoleaf Shapes triangles above the desk (between the screens and the shelf)
  const nanoleaf = group(room, [2.75, 3.04, -4.17], "nanoleaf");
  const NS = 0.36, NH = (NS * Math.sqrt(3)) / 2;
  const triShape = new T.Shape();
  const ts = NS - 0.035, th = (ts * Math.sqrt(3)) / 2;
  triShape.moveTo(-ts / 2, -th / 3); triShape.lineTo(ts / 2, -th / 3); triShape.lineTo(0, (2 * th) / 3); triShape.closePath();
  const triGeo = new T.ExtrudeGeometry(triShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 2 });
  disposables.push(triGeo);
  const nanoPanels: { m: THREE_NS.MeshStandardMaterial; u: number; v: number }[] = [];
  const cells: [number, number][] = [];
  for (let i = 0; i <= 7; i++) cells.push([i, 0]);
  for (let i = 1; i <= 6; i++) cells.push([i, 1]);
  for (let i = 3; i <= 4; i++) cells.push([i, 2]);
  for (const [i, row] of cells) {
    const up = (i + row) % 2 === 0;
    const m = new T.MeshStandardMaterial({ color: "#F4F1EA", roughness: 0.9, emissive: "#000000", emissiveIntensity: 1, envMapIntensity: 0.2 });
    disposables.push(m);
    const x = (i - 3.5) * (NS / 2), y = row * NH + (up ? NH / 3 : (2 * NH) / 3);
    const o = new T.Mesh(triGeo, m);
    o.position.set(x, y, 0);
    if (!up) o.rotation.z = Math.PI;
    nanoleaf.add(o);
    nanoPanels.push({ m, u: (i - 3.5) / 7, v: row / 2 });
  }
  const nanoGlow = new T.PointLight("#FFB070", 0, 4.5, 2);
  nanoGlow.position.set(0, 0.45, 0.35);
  nanoleaf.add(nanoGlow);
  let nanoMode = 0; // 0 flow · 1 sunset · 2 off
  const tmpC = new T.Color();
  // ergonomic chair
  const chair = group(room, [2.5, 0, -1.55]);
  chair.rotation.y = 0.25;
  const fabric = plastic("#1E2A44", 0.85);
  rbox(0.78, 0.12, 0.72, 0.06, fabric, chair, [0, 0.98, 0]);
  rbox(0.72, 0.95, 0.09, 0.08, fabric, chair, [0, 1.6, 0.36]).rotation.x = -0.12;
  rbox(0.4, 0.18, 0.08, 0.05, fabric, chair, [0, 2.2, 0.43]).rotation.x = -0.12;
  for (const s of [-1, 1]) { tube([s * 0.36, 0.95, 0.15], [s * 0.38, 1.25, 0.1], 0.02, metal("#30343E"), chair); rbox(0.08, 0.04, 0.32, 0.02, plastic("#1B1E25"), chair, [s * 0.38, 1.27, 0.05]); }
  cyl(0.035, 0.045, 0.75, metal("#8A9099", 0.25), chair, [0, 0.55, 0], 16);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    tube([0, 0.16, 0], [Math.cos(a) * 0.42, 0.1, Math.sin(a) * 0.42], 0.03, plastic("#1B1E25"), chair);
    sphere(0.05, plastic("#16181D"), chair, [Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42], 12);
  }
  // plant in the corner
  const plant = group(room, [4.6, 0, -1.55]);
  cyl(0.28, 0.22, 0.55, mat("#DED3B8", { roughness: 0.8 }), plant, [0, 0.275, 0], 28);
  cyl(0.26, 0.26, 0.02, "#4A3A2A", plant, [0, 0.54, 0], 28);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2, h = 0.9 + (k % 3) * 0.35;
    tube([0, 0.55, 0], [Math.cos(a) * 0.35, h, Math.sin(a) * 0.35], 0.012, "#3E6B3A", plant);
    const leaf = sphere(1, mat("#4E8A47", { roughness: 0.6, side: T.DoubleSide }), plant, [Math.cos(a) * 0.45, h + 0.05, Math.sin(a) * 0.45], 14);
    leaf.scale.set(0.2, 0.03, 0.12);
    leaf.rotation.set(0.3, -a, 0.4);
  }

  // ─── floor: tent, tripod + A6600, Instax on a crate ────────────
  // Freestanding two-pole trekking tent: crossing poles, sagging panels, an open side door
  // (cut out of the shell so the inside shows), bathtub floor, guy lines, pegs and boots.
  const tent = group(room, [-3.05, 0, 0.75], "tent");
  tent.rotation.y = 0.82;
  {
    const W = 1.25, D = 0.82, H = 1.12;
    const tentH = (x: number, z: number) => {
      const ax = Math.abs(x) / W, az = Math.abs(z) / D, m = Math.min(1, Math.max(ax, az));
      const ridge = Math.abs(ax - az) / Math.max(1e-3, Math.max(ax, az));
      return Math.max(0, H * (1 - Math.pow(m, 2.1)) - 0.09 * H * Math.sin(Math.PI * (1 - m)) * ridge);
    };
    const geo = new T.PlaneGeometry(2 * W, 2 * D, 56, 40);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cols: number[] = [];
    const fly = new T.Color("#5C7A4E"), flyTop = new T.Color("#6E8E5C"), tub = new T.Color("#3A3F4A");
    const inDoor: boolean[] = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = tentH(x, z);
      pos.setY(i, h);
      const front = z > 0 && z / D >= Math.abs(x) / W - 0.02;
      inDoor.push(front && Math.pow(x / (0.56 * W), 2) + Math.pow(h / (0.84 * H), 2) < 1 && h > 0.07);
      const c = h < 0.1 ? tub : h > 0.8 * H ? flyTop : fly;
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
    const idx = geo.index!.array;
    const keep: number[] = [];
    for (let i = 0; i < idx.length; i += 3) if (!(inDoor[idx[i]] && inDoor[idx[i + 1]] && inDoor[idx[i + 2]])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    geo.setIndex(keep);
    geo.computeVertexNormals();
    const shellMat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.82 });
    disposables.push(shellMat);
    mesh(geo, shellMat, tent);
    // poles along both diagonals
    const poleM = metal("#C9CDD2", 0.3);
    for (const sgn of [1, -1]) {
      const pts: V3[] = [];
      for (let k = 0; k <= 24; k++) { const t = -1 + (k / 24) * 2; const x = t * W * 0.99, z = sgn * t * D * 0.99; pts.push([x, tentH(x, z) + 0.022, z]); }
      curve(pts, 0.013, poleM, tent, false, 64);
    }
    // door edge with zipper + rolled-up door panel at the top of the opening
    const edge: V3[] = [];
    for (let k = 0; k <= 20; k++) {
      const a = Math.PI * (k / 20);
      const x = Math.cos(a) * 0.56 * W, hh = Math.max(0.07, Math.sin(a) * 0.84 * H);
      let z = 0; for (let zz = D; zz > 0; zz -= 0.01) { if (tentH(x, zz) >= hh) { z = zz; break; } }
      edge.push([x, hh, z + 0.01]);
    }
    curve(edge, 0.012, plastic("#B8862B", 0.5), tent, false, 60);
    const roll = cyl(0.06, 0.06, 0.62 * W, plastic("#4C6842", 0.85), tent, [0, 0.86 * H, 0.33], 16);
    roll.rotation.z = Math.PI / 2;
    // inside: floor, sleeping pad, sleeping bag
    rbox(2 * W - 0.2, 0.02, 2 * D - 0.2, 0.01, plastic("#2E333C", 0.9), tent, [0, 0.02, 0]);
    rbox(1.55, 0.06, 0.5, 0.03, plastic("#2E5C8A", 0.6), tent, [0, 0.06, -0.12]);
    const bag = rbox(1.35, 0.14, 0.44, 0.07, plastic("#D9682E", 0.7), tent, [0.08, 0.15, -0.12]);
    bag.rotation.z = 0.03;
    // guy lines + pegs
    const guy = plastic("#B8862B", 0.6);
    for (const [gx, gz, px, pz] of [[0, D * 0.55, 0, D + 0.75], [0, -D * 0.55, 0, -D - 0.75], [W * 0.6, 0, W + 0.7, 0], [-W * 0.6, 0, -W - 0.7, 0]] as const) {
      tube([gx, tentH(gx, gz) + 0.02, gz], [px, 0.03, pz], 0.005, guy, tent);
      cyl(0.012, 0.004, 0.14, metal("#9AA0A8"), tent, [px, 0.05, pz], 6);
    }
    for (const [cx, cz] of [[W, D], [-W, D], [W, -D], [-W, -D]] as const) cyl(0.01, 0.004, 0.12, metal("#9AA0A8"), tent, [cx * 1.02, 0.05, cz * 1.02], 6);
  }
  // mountain boots by the door
  function boot(parent: Obj, p: V3, rotY: number) {
    const b = group(parent, p);
    b.rotation.y = rotY;
    const leather = plastic("#7A4E2D", 0.7), suede = plastic("#5A3B24", 0.85), rubber = plastic("#25221F", 0.9);
    rbox(0.19, 0.05, 0.42, 0.025, rubber, b, [0, 0.025, 0]);
    for (let k = 0; k < 6; k++) rbox(0.17, 0.012, 0.025, 0.005, rubber, b, [0, 0.004, -0.17 + k * 0.068]);
    rbox(0.17, 0.13, 0.36, 0.06, leather, b, [0, 0.11, -0.01]);
    const toe = sphere(1, rubber, b, [0, 0.085, 0.15], 16);
    toe.scale.set(0.088, 0.06, 0.07);
    cyl(0.078, 0.085, 0.2, suede, b, [0, 0.25, -0.1], 18);
    torus(0.074, 0.018, plastic("#3A2A1E", 0.8), b, [0, 0.35, -0.1], 18).rotation.x = Math.PI / 2;
    rbox(0.08, 0.2, 0.04, 0.02, suede, b, [0, 0.24, 0.0]).rotation.x = -0.35;
    const lace = plastic("#C8232C", 0.6);
    for (let k = 0; k < 5; k++) { const y = 0.17 + k * 0.04, z = 0.08 - k * 0.035; tube([-0.07, y, z], [0.07, y, z], 0.006, lace, b); }
  }
  boot(tent, [0.42, 0, 1.18], 0.25);
  boot(tent, [0.7, 0, 1.05], -0.2);
  const lanternMat = new T.MeshStandardMaterial({ color: "#FFF4D6", emissive: "#FFC56A", emissiveIntensity: 0 });
  disposables.push(lanternMat);
  cyl(0.06, 0.06, 0.14, lanternMat, tent, [-0.5, 0.1, 0.25], 16).castShadow = false;
  const lanternLight = new T.PointLight("#FFC56A", 0, 3.5, 2);
  lanternLight.position.set(-0.5, 0.4, 0.35);
  tent.add(lanternLight);

  // Badminton: one Yonex Astrox 77 (red / black, 3U-G4) on the rug, one tube of Yonex Aerosensa 50
  // shuttles and one racket bag
  const badminton = group(room, [0.75, 0, 2.05], "badminton");
  // Yonex Astrox 77 builder (red / black, 3U-G4): lies along +x, flat in its own group
  const RU = 1.3;
  const racketRed = mat("#C8102E", { roughness: 0.3, metalness: 0.25 }), racketBlk = mat("#141519", { roughness: 0.35, metalness: 0.2 });
  const strings = canvasTex(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256);
    c.strokeStyle = "rgba(120,122,128,1)"; c.lineWidth = 3;
    for (let k = 6; k < 256; k += 12) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, 256); c.stroke(); c.beginPath(); c.moveTo(0, k); c.lineTo(256, k); c.stroke(); }
  });
  const strMat = new T.MeshStandardMaterial({ map: strings.tex, transparent: true, alphaTest: 0.3, side: T.DoubleSide, roughness: 0.6 });
  const gripTex = canvasTex(64, 256, (c) => { c.fillStyle = "#16171B"; c.fillRect(0, 0, 64, 256); c.strokeStyle = "#2C2E34"; c.lineWidth = 6; for (let y = -64; y < 320; y += 22) { c.beginPath(); c.moveTo(0, y); c.lineTo(64, y + 30); c.stroke(); } });
  const gripMat = new T.MeshStandardMaterial({ map: gripTex.tex, roughness: 0.9 });
  const shaftLogo = textTex("YONEX ASTROX 77", "#C8102E", "800 52px Arial", 512, 64);
  disposables.push(strMat, gripMat);
  function racketAt(parent: Obj, p: V3, rot: V3) {
    const racket = group(parent, p);
    racket.rotation.set(...rot);
    const U = RU, red = racketRed, blk = racketBlk;
    const hx = 0.555 * U, ax = 0.125 * U, az = 0.1 * U;
    const ring: V3[] = [];
    for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2; ring.push([hx + Math.cos(a) * ax, 0.008, Math.sin(a) * az]); }
    curve(ring, 0.0065 * U, red, racket, true, 120);
    const topArc: V3[] = [];
    for (let k = -6; k <= 6; k++) { const a = (k / 48) * Math.PI * 2; topArc.push([hx + Math.cos(a) * ax, 0.0085, Math.sin(a) * az]); }
    curve(topArc, 0.0068 * U, blk, racket, false, 30);
    const bedM = mesh(new T.CircleGeometry(1, 48), strMat, racket, [hx, 0.008, 0], false);
    bedM.rotation.x = -Math.PI / 2;
    bedM.scale.set(ax * 0.98, az * 0.98, 1);
    tube([0.43 * U, 0.008, 0], [hx - ax + 0.004, 0.008, 0], 0.006 * U, red, racket);
    tube([0.2 * U, 0.008, 0], [0.43 * U, 0.008, 0], 0.0045 * U, blk, racket);
    decal(shaftLogo, 0.17 * U, 0.012, racket, [0.31 * U, 0.0145, 0], [-Math.PI / 2, 0, 0]);
    const grip = cyl(0.0135 * U, 0.0125 * U, 0.2 * U, gripMat, racket, [0.1 * U, 0.008, 0], 12);
    grip.rotation.z = Math.PI / 2;
    const cap = disc(0.0145 * U, 0.01, red, racket, [0.003, 0.008, 0], 16);
    cap.rotation.set(0, Math.PI / 2, 0);
    return racket;
  }
  {
    racketAt(badminton, [0, 0.012 * RU, 0], [0, 0.95, 0]);
    // Yonex Aerosensa 50: white tube, navy end bands and a navy label running along the tube
    const tubeTex = canvasTex(256, 512, (c) => {
      c.fillStyle = "#F4F4F1"; c.fillRect(0, 0, 256, 512);
      c.fillStyle = "#0E2A66"; c.fillRect(0, 0, 256, 34); c.fillRect(0, 478, 256, 34);
      c.fillRect(60, 110, 136, 292);
      c.save(); c.translate(128, 256); c.rotate(Math.PI / 2);
      c.fillStyle = "#FFFFFF"; c.textAlign = "center"; c.textBaseline = "middle";
      c.font = "italic 900 44px Arial"; c.fillText("YONEX", 0, -18);
      c.font = "800 24px Arial"; c.fillText("AEROSENSA 50", 0, 24);
      c.restore();
    });
    const tubeMat = new T.MeshStandardMaterial({ map: tubeTex.tex, roughness: 0.45 });
    disposables.push(tubeMat);
    const tubeG = group(badminton, [-0.3, 0.058, 0.32]);
    tubeG.rotation.y = 0.35;
    const shell = cyl(0.058, 0.058, 0.52, tubeMat, tubeG, [0, 0, 0], 28);
    shell.rotation.set(2.36, 0, Math.PI / 2); // label faces up toward the viewer
    for (const x of [-0.265, 0.265]) { const cp = cyl(0.061, 0.061, 0.03, plastic("#0E2A66", 0.4), tubeG, [x, 0, 0], 28); cp.rotation.z = Math.PI / 2; }
  }
  // feather shuttles: cork base + scalloped feather skirt
  const featherTex = canvasTex(256, 128, (c) => {
    c.clearRect(0, 0, 256, 128);
    for (let k = 0; k < 16; k++) {
      const x0 = k * 16;
      c.fillStyle = "rgba(250,250,247,.97)";
      c.beginPath(); c.moveTo(x0 + 2, 128); c.lineTo(x0 + 2, 26); c.quadraticCurveTo(x0 + 8, 2, x0 + 14, 26); c.lineTo(x0 + 14, 128); c.fill();
      c.strokeStyle = "rgba(150,150,140,.7)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x0 + 8, 128); c.lineTo(x0 + 8, 14); c.stroke();
    }
  });
  const featherMat = new T.MeshStandardMaterial({ map: featherTex.tex, transparent: true, alphaTest: 0.4, side: T.DoubleSide, roughness: 0.8 });
  disposables.push(featherMat);
  function shuttle(parent: Obj, p: V3) {
    const sh = group(parent, p);
    const k = 1.3;
    const cork = sphere(0.0135 * k, plastic("#F7F5EE", 0.6), sh, [0, 0.0135 * k, 0], 16);
    cork.scale.y = 0.95;
    mesh(new T.CylinderGeometry(0.033 * k, 0.0135 * k, 0.065 * k, 32, 1, true), featherMat, sh, [0, 0.0135 * k + 0.0325 * k + 0.008, 0]);
    torus(0.019 * k, 0.0012, plastic("#0E2A66", 0.6), sh, [0, 0.032 * k, 0], 24).rotation.x = Math.PI / 2;
    torus(0.026 * k, 0.0012, plastic("#0E2A66", 0.6), sh, [0, 0.05 * k, 0], 24).rotation.x = Math.PI / 2;
    return sh;
  }
  const flyer = shuttle(badminton, [0.05, 0, -0.18]);
  let serve = -1;
  const serveFrom = new T.Vector3(0.05, 0, -0.18), serveTo = new T.Vector3(1.0, 0, 0.6);

  // Yonex racket bag on the floor, zipped shut
  const bag = group(room, [1.95, 0, 0.45], "badminton");
  bag.rotation.y = 0.55;
  {
    const nylon = plastic("#17181C", 0.75), panel = plastic("#C8102E", 0.6), trimM = plastic("#2C2E34", 0.7);
    rbox(1.02, 0.36, 0.42, 0.16, nylon, bag, [0, 0.18, 0]);
    rbox(0.7, 0.24, 0.02, 0.06, panel, bag, [0.05, 0.19, 0.205]);
    rbox(0.7, 0.24, 0.02, 0.06, panel, bag, [0.05, 0.19, -0.205]);
    curve([[-0.46, 0.355, 0], [0, 0.365, 0], [0.4, 0.355, 0]], 0.008, metal("#B9BEC6", 0.3), bag, false, 20);
    const yx = textTex("YONEX", "#FFFFFF", "italic 900 80px Arial", 256, 96);
    decal(yx, 0.24, 0.07, bag, [0.05, 0.2, 0.217]);
    for (const z of [-0.12, 0.12]) curve([[-0.3, 0.33, z], [-0.15, 0.48, z * 1.1], [0.15, 0.48, z * 1.1], [0.3, 0.33, z]], 0.014, trimM, bag, false, 24);
  }

  // Low bookcase under the Fuji frame, full of books
  const books = group(room, [-2.65, 0, -3.98]);
  books.rotation.y = -Math.PI / 2;
  {
    const wood = mat("#D9BE98", { map: plankTex.tex, roughness: 0.6 });
    const BW = 1.8, BH = 1.2, BD = 0.4;
    rbox(BD, 0.04, BW, 0.01, wood, books, [0, BH, 0]);
    rbox(BD, 0.06, BW, 0.01, wood, books, [0, 0.03, 0]);
    for (const z of [-BW / 2, BW / 2]) rbox(BD, BH, 0.04, 0.01, wood, books, [0, BH / 2, z]);
    rbox(0.02, BH, BW, 0.005, plastic("#E9DFCB", 0.9), books, [-BD / 2 + 0.01, BH / 2, 0]);
    const shelves = [0.06, 0.45, 0.84];
    for (const y of shelves.slice(1)) rbox(BD, 0.035, BW - 0.04, 0.008, wood, books, [0, y, 0]);
    const spine = ["#1F3A2E", "#B8862B", "#4E7D63", "#C9A15A", "#7A4E2D", "#33473D", "#8C3B2E", "#ECE5D3", "#4F6B4A", "#5A1F2B", "#1D2433", "#B8862B"];
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    shelves.forEach((y0, si) => {
      let z = -BW / 2 + 0.06;
      const end = BW / 2 - 0.06;
      while (z < end - 0.05) {
        if (rnd() < 0.08 && si !== 1) { // a small flat stack
          for (let k = 0; k < 3; k++) rbox(0.26, 0.04, 0.2 - k * 0.02, 0.006, plastic(spine[(k + si * 3) % spine.length], 0.7), books, [0.02, y0 + 0.02 + k * 0.042, z + 0.11]);
          z += 0.26;
          continue;
        }
        const w = 0.035 + rnd() * 0.05, h = 0.24 + rnd() * 0.1, d = 0.24 + rnd() * 0.08;
        const b = rbox(d, h, w, 0.006, plastic(spine[Math.floor(rnd() * spine.length)], 0.65), books, [0.03 + (0.32 - d) / 2, y0 + h / 2 + 0.005, z + w / 2]);
        if (rnd() < 0.06) b.rotation.x = 0.18;
        if (rnd() < 0.35) rbox(0.004, 0.012, w * 0.7, 0.002, plastic("#F4EBD8", 0.5), books, [0.03 + (0.32 - d) / 2 + d / 2 + 0.001, y0 + h * 0.72, z + w / 2]);
        z += w + 0.004;
      }
    });
    // on top: a small plant and a framed photo
    cyl(0.07, 0.06, 0.12, mat("#DED3B8", { roughness: 0.8 }), books, [0.02, BH + 0.08, -0.62], 20);
    sphere(0.11, mat("#4E8A47", { roughness: 0.7 }), books, [0.02, BH + 0.22, -0.62], 14).scale.set(1, 0.8, 1);
    const ph2 = rbox(0.03, 0.22, 0.17, 0.006, plastic("#1F3A2E", 0.4), books, [-0.08, BH + 0.13, 0.55]);
    ph2.rotation.z = 0.12;
  }

  // Two NY caps on the bookcase (decor only, not clickable)
  const capsG = group(room);
  const nyTex = (color: string) =>
    canvasTex(256, 256, (c) => {
      c.clearRect(0, 0, 256, 256);
      c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle";
      c.font = "900 150px Georgia, 'Times New Roman', serif";
      c.fillText("N", 104, 118);
      c.fillText("Y", 150, 150);
    }).tex;
  function cap(p: V3, rotY: number, color: string, logoColor: string) {
    const g = group(capsG, p);
    g.rotation.y = rotY;
    g.scale.setScalar(1.5);
    const cloth = plastic(color, 0.9);
    const RX = 0.1, RZ = 0.108;
    // crown: six-panel dome with seams and a button
    const crown = mesh(new T.SphereGeometry(0.1, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), cloth, g);
    crown.scale.set(1, 0.78, 1.08);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const pts: V3[] = [];
      for (let j = 0; j <= 10; j++) { const t = (j / 10) * (Math.PI / 2); pts.push([Math.sin(a) * Math.cos(t) * RX * 1.005, Math.sin(t) * 0.078 + 0.001, Math.cos(a) * Math.cos(t) * RZ * 1.005]); }
      curve(pts, 0.0012, plastic(color, 0.7), g, false, 16);
    }
    sphere(0.009, cloth, g, [0, 0.079, 0], 12).scale.y = 0.6;
    // curved bill following the crown's front edge
    const shape = new T.Shape();
    const A = 1.12, N = 24;
    for (let i = 0; i <= N; i++) { const a = -A + (2 * A * i) / N; const r = Math.pow(Math.cos((a / A) * (Math.PI / 2)), 0.6); shape[i ? "lineTo" : "moveTo"](RX * Math.sin(a) * 1.04, RZ * Math.cos(a) + 0.085 * r); }
    for (let i = N; i >= 0; i--) { const a = -A + (2 * A * i) / N; shape.lineTo(RX * Math.sin(a), RZ * Math.cos(a) - 0.004); }
    const billGeo = new T.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 4 });
    billGeo.rotateX(Math.PI / 2);
    const bp = billGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i); bp.setY(i, bp.getY(i) + 0.008 - 0.9 * x * x - 0.12 * Math.max(0, z - RZ)); }
    billGeo.computeVertexNormals();
    mesh(billGeo, cloth, g);
    // embroidered NY on the front panel
    decal(nyTex(logoColor), 0.075, 0.075, g, [0, 0.042, 0.094], [-0.5, 0, 0]);
    return g;
  }
  {
    const top = 1.22; // bookcase top, between the plant and the framed photo
    cap([-2.45, top, -4.0], 0.35, "#1C2841", "#F4F2EC");
    cap([-2.95, top, -4.0], -0.25, "#161719", "#F4F2EC");
  }

  // IKEA Skådis pegboard (back wall, under the hoop) with tools
  const skadis = group(room, [-4.3, 2.35, -4.16]);
  {
    const SW = 0.74, SH = 1.0;
    const peg = canvasTex(256, 352, (c) => {
      c.fillStyle = "#F3F2EE"; c.fillRect(0, 0, 256, 352);
      c.fillStyle = "#BDBAB1";
      for (let r = 0; r < 22; r++) for (let k = 0; k < 9; k++) {
        const x = 18 + k * 28 + (r % 2) * 14, y = 12 + r * 15.5;
        if (x > 244) continue;
        c.beginPath(); c.roundRect(x - 2.5, y - 6, 5, 12, 2.5); c.fill();
      }
    });
    const pegMat = new T.MeshStandardMaterial({ map: peg.tex, roughness: 0.8 });
    disposables.push(pegMat);
    rbox(SW, SH, 0.02, 0.012, pegMat, skadis, [0, 0, 0.01]);
    const steel = metal("#B9BEC6", 0.3);
    // screwdrivers
    [["#C8102E", -0.27], ["#C9A15A", -0.21], ["#2E5E8C", -0.15]].forEach(([c, x]) => {
      cyl(0.016, 0.014, 0.1, plastic(c as string, 0.45), skadis, [x as number, 0.32, 0.06], 12);
      cyl(0.004, 0.004, 0.14, steel, skadis, [x as number, 0.2, 0.06], 8);
    });
    rbox(0.2, 0.012, 0.05, 0.004, metal("#8A9099", 0.3), skadis, [-0.21, 0.37, 0.045]);
    // pliers
    const pl = group(skadis, [0.0, 0.28, 0.05]);
    for (const s2 of [-1, 1]) { const h = rbox(0.022, 0.16, 0.012, 0.008, plastic("#B8862B", 0.5), pl, [s2 * 0.025, -0.06, 0]); h.rotation.z = s2 * 0.18; }
    rbox(0.03, 0.07, 0.014, 0.006, steel, pl, [0, 0.05, 0]);
    // scissors
    const sc = group(skadis, [0.2, 0.3, 0.05]);
    for (const s2 of [-1, 1]) { torus(0.022, 0.006, plastic("#4E7D63", 0.5), sc, [s2 * 0.024, -0.05, 0], 16); const bl = rbox(0.012, 0.11, 0.004, 0.003, steel, sc, [s2 * 0.006, 0.04, 0]); bl.rotation.z = -s2 * 0.08; }
    // hook + tape measure
    rbox(0.07, 0.07, 0.035, 0.012, plastic("#F2C230", 0.45), skadis, [0.24, 0.02, 0.05]);
    disc(0.018, 0.04, plastic("#1B1E25", 0.5), skadis, [0.24, 0.02, 0.07], 16);
    // hex keys fan
    for (let k = 0; k < 6; k++) { const hk = rbox(0.006, 0.12 - k * 0.012, 0.006, 0.002, metal("#2A2E36", 0.3), skadis, [-0.22 + k * 0.016, -0.04 + k * 0.006, 0.05]); hk.rotation.z = 0.05 * k; }
    // small shelf with a filament spool and a cup of pens
    rbox(0.36, 0.015, 0.12, 0.005, plastic("#F3F2EE", 0.6), skadis, [0.08, -0.22, 0.07]);
    const sp = group(skadis, [0.0, -0.13, 0.08]);
    disc(0.075, 0.05, pla("#4E7D63"), sp, [0, 0, 0], 28);
    disc(0.082, 0.006, plastic("#1B1E25", 0.5), sp, [0, 0, 0.028], 28);
    disc(0.082, 0.006, plastic("#1B1E25", 0.5), sp, [0, 0, -0.028], 28);
    cyl(0.03, 0.026, 0.08, plastic("#1F3A2E", 0.5), skadis, [0.19, -0.17, 0.08], 16);
    for (const [dx, c] of [[-0.01, "#B8862B"], [0.008, "#4E7D63"], [0.0, "#C9A15A"]] as const) cyl(0.004, 0.004, 0.1, plastic(c, 0.5), skadis, [0.19 + dx, -0.12, 0.08 + dx], 6);
    // side cutters + headphones hook (bottom)
    const ct = group(skadis, [-0.18, -0.34, 0.05]);
    for (const s2 of [-1, 1]) { const h = rbox(0.018, 0.12, 0.01, 0.007, plastic("#2E5E8C", 0.5), ct, [s2 * 0.02, -0.04, 0]); h.rotation.z = s2 * 0.2; }
    rbox(0.024, 0.05, 0.012, 0.005, steel, ct, [0, 0.04, 0]);
    rbox(0.012, 0.012, 0.06, 0.004, steel, skadis, [0.18, -0.3, 0.04]);
  }

  // Creality SparkX i7 on the floor: open gantry, moving bed, toolhead, CFS Lite spool box
  const printer = group(room, [-0.2, 0, -3.55], "printer");
  printer.rotation.y = 0.3;
  const pWhite = plastic("#EDEDEB", 0.4), pGrey = plastic("#B9BDC3", 0.4), pDark = plastic("#1E2127", 0.45);
  rbox(0.68, 0.16, 0.72, 0.04, pWhite, printer, [0, 0.08, 0]);
  const screenTex = canvasTex(256, 160, (c) => { c.fillStyle = "#0F1A2A"; c.fillRect(0, 0, 256, 160); c.fillStyle = "#3BD16F"; c.font = "700 26px Arial"; c.fillText("SPARKX i7", 24, 52); c.fillStyle = "#9AA6B8"; c.font = "500 20px Arial"; c.fillText("Ready · PLA 210°C", 24, 96); });
  const pScreen = new T.MeshBasicMaterial({ map: screenTex.tex, toneMapped: false });
  disposables.push(pScreen);
  const ps = mesh(new T.PlaneGeometry(0.2, 0.12), pScreen, printer, [0.18, 0.1, 0.362], false);
  ps.rotation.x = -0.2;
  rbox(0.08, 0.03, 0.6, 0.01, metal("#9AA0A8", 0.3), printer, [0, 0.175, 0]);
  const bed = group(printer, [0, 0.2, 0]);
  rbox(0.56, 0.025, 0.56, 0.01, metal("#2A2E36", 0.5), bed);
  const pei = canvasTex(128, 128, (c) => { c.fillStyle = "#1A1C20"; c.fillRect(0, 0, 128, 128); noise(c, 128, 128, 0.6, 3000); c.strokeStyle = "rgba(255,255,255,.18)"; c.strokeRect(8, 8, 112, 112); });
  const peiMat = new T.MeshStandardMaterial({ map: pei.tex, roughness: 0.7, metalness: 0.2 });
  disposables.push(peiMat);
  const peiTop = mesh(new T.PlaneGeometry(0.54, 0.54), peiMat, bed, [0, 0.014, 0], false);
  peiTop.rotation.x = -Math.PI / 2;
  const vasePts2: THREE_NS.Vector2[] = [];
  for (let i = 0; i <= 12; i++) vasePts2.push(new T.Vector2(0.05 + Math.sin((i / 12) * Math.PI) * 0.05, i * 0.018));
  const printed = mesh(new T.LatheGeometry(vasePts2, 24), pla("#4E7D63"), bed, [0.04, 0.014, 0.02]);
  printed.scale.y = 0.001;
  printed.visible = false;
  for (const x of [-0.32, 0.32]) rbox(0.05, 0.72, 0.07, 0.01, pGrey, printer, [x, 0.52, -0.12]);
  rbox(0.7, 0.07, 0.09, 0.02, pWhite, printer, [0, 0.9, -0.12]);
  const xBeam = group(printer, [0, 0.52, -0.08]);
  rbox(0.62, 0.035, 0.05, 0.008, metal("#9AA0A8", 0.3), xBeam);
  const head = group(xBeam, [0, 0, 0.05]);
  rbox(0.11, 0.14, 0.09, 0.025, pWhite, head, [0, 0.0, 0]);
  disc(0.03, 0.01, pDark, head, [0, 0.01, 0.048], 20);
  cyl(0.008, 0.002, 0.03, metal("#C9A15A", 0.3), head, [0, -0.085, 0.0], 10);
  const rgbMat = new T.MeshStandardMaterial({ color: "#20242C", emissive: "#4B8CFF", emissiveIntensity: 0.6 });
  disposables.push(rgbMat);
  rbox(0.1, 0.008, 0.01, 0.003, rgbMat, head, [0, -0.06, 0.047]);
  curve([[0, 0.07, 0], [0.05, 0.3, -0.08], [-0.45, 0.42, -0.25]], 0.008, pDark, head, false, 20);
  // CFS Lite spool box beside the printer
  const cfs = group(printer, [-0.68, 0, 0.0]);
  cfs.rotation.y = 0.15;
  rbox(0.5, 0.26, 0.4, 0.03, pWhite, cfs, [0, 0.13, 0]);
  const lid = new T.MeshStandardMaterial({ color: "#C9D6E2", transparent: true, opacity: 0.35, roughness: 0.1 });
  disposables.push(lid);
  rbox(0.5, 0.06, 0.4, 0.03, lid, cfs, [0, 0.29, 0]).castShadow = false;
  ["#B8862B", "#4E7D63", "#F7F3E8", "#1F3A2E"].forEach((c, i) => {
    const sp = group(cfs, [-0.18 + i * 0.12, 0.19, 0]);
    sp.rotation.y = Math.PI / 2;
    disc(0.09, 0.07, pla(c), sp, [0, 0, 0], 28);
    disc(0.1, 0.008, pDark, sp, [0, 0, 0.038], 28);
    disc(0.1, 0.008, pDark, sp, [0, 0, -0.038], 28);
  });

  const camG = group(room, [2.9, 0, 2.6], "camera");
  camG.rotation.y = 0.64; // lens looks at the visitor
  const legBlack = metal("#1B1E25", 0.4);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    const foot: V3 = [Math.cos(a) * 0.6, 0.02, Math.sin(a) * 0.6], top: V3 = [Math.cos(a) * 0.07, 1.16, Math.sin(a) * 0.07];
    const mid1: V3 = [foot[0] * 0.66 + top[0] * 0.34, foot[1] * 0.66 + top[1] * 0.34, foot[2] * 0.66 + top[2] * 0.34];
    const mid2: V3 = [foot[0] * 0.33 + top[0] * 0.67, foot[1] * 0.33 + top[1] * 0.67, foot[2] * 0.33 + top[2] * 0.67];
    tube(top, mid2, 0.028, legBlack, camG);
    tube(mid2, mid1, 0.022, legBlack, camG);
    tube(mid1, foot, 0.017, legBlack, camG);
    for (const m of [mid2, mid1]) cyl(0.034, 0.034, 0.05, metal("#B8862B", 0.4), camG, m, 16);
    sphere(0.025, plastic("#111"), camG, foot, 10);
  }
  cyl(0.11, 0.09, 0.08, metal("#2A2E36", 0.35), camG, [0, 1.18, 0], 28);
  cyl(0.025, 0.025, 0.24, metal("#2A2E36", 0.35), camG, [0, 1.3, 0], 16);
  sphere(0.06, metal("#2A2E36", 0.3), camG, [0, 1.45, 0], 20);
  rbox(0.12, 0.025, 0.1, 0.008, metal("#2A2E36", 0.3), camG, [0, 1.515, 0]);
  const body = group(camG, [0, 1.65, 0]);
  rbox(0.4, 0.24, 0.12, 0.03, plastic("#1A1C21", 0.45), body);
  rbox(0.13, 0.28, 0.17, 0.05, plastic("#121317", 0.7), body, [0.15, -0.01, 0.03]);
  rbox(0.11, 0.07, 0.1, 0.02, plastic("#1A1C21", 0.45), body, [-0.12, 0.14, -0.01]);
  disc(0.035, 0.03, metal("#2A2E36", 0.3), body, [0.1, 0.13, 0], 20).rotation.x = 0;
  const lens = group(body, [-0.03, -0.005, 0.06]);
  disc(0.075, 0.06, metal("#22252B", 0.35), lens, [0, 0, 0.03], 32);
  const zoomRing = canvasTex(256, 32, (c) => { c.fillStyle = "#15171B"; c.fillRect(0, 0, 256, 32); c.fillStyle = "#2B2E35"; for (let x = 0; x < 256; x += 6) c.fillRect(x, 0, 3, 32); });
  zoomRing.tex.wrapS = T.RepeatWrapping;
  zoomRing.tex.repeat.set(4, 1);
  const ringMat = new T.MeshStandardMaterial({ map: zoomRing.tex, roughness: 0.8 });
  disposables.push(ringMat);
  disc(0.08, 0.1, ringMat, lens, [0, 0, 0.11], 32);
  disc(0.077, 0.05, metal("#1E2026", 0.3), lens, [0, 0, 0.185], 32);
  const glass = new T.MeshStandardMaterial({ color: "#1A2B45", metalness: 1, roughness: 0.05 });
  disposables.push(glass);
  disc(0.06, 0.005, glass, lens, [0, 0, 0.212], 32);
  rbox(0.22, 0.14, 0.01, 0.01, plastic("#0D0E11", 0.2), body, [-0.03, 0.0, -0.065]);
  decal(textTex("SONY", "#E9E9EC", "700 80px Arial", 256, 96), 0.09, 0.03, body, [-0.04, 0.085, 0.0615]);
  const recMat = new T.MeshStandardMaterial({ color: "#20242C", emissive: "#E02020", emissiveIntensity: 0 });
  disposables.push(recMat);
  sphere(0.012, recMat, body, [0.12, 0.08, -0.065], 8);
  const flash = new T.PointLight("#FFFFFF", 0, 9, 2);
  flash.position.set(-0.03, 0, 0.6);
  body.add(flash);

  const crate = group(room, [-0.25, 0, 2.7]);
  const crateWood = mat("#B98A5A", { map: plankTex.tex, roughness: 0.75 });
  for (const y of [0.1, 0.32, 0.54]) for (const z of [-0.29, 0.29]) rbox(0.84, 0.16, 0.04, 0.01, crateWood, crate, [0, y, z]);
  for (const y of [0.1, 0.32, 0.54]) for (const x of [-0.4, 0.4]) rbox(0.04, 0.16, 0.6, 0.01, crateWood, crate, [x, y, 0]);
  rbox(0.84, 0.04, 0.62, 0.01, crateWood, crate, [0, 0.64, 0]);
  const instax = group(crate, [0, 0.66, 0], "instax");
  instax.rotation.y = 0.55;
  rbox(0.4, 0.44, 0.24, 0.07, plastic("#A9D6E5", 0.55), instax, [0, 0.22, 0]);
  disc(0.12, 0.08, plastic("#F4F4F2", 0.4), instax, [0, 0.2, 0.14], 32);
  disc(0.085, 0.02, plastic("#1B1E25", 0.4), instax, [0, 0.2, 0.18], 32);
  disc(0.05, 0.01, glass, instax, [0, 0.2, 0.192], 28);
  rbox(0.12, 0.07, 0.02, 0.01, plastic("#E8EEF2", 0.2), instax, [0.12, 0.35, 0.125]);
  rbox(0.06, 0.05, 0.02, 0.01, plastic("#1B1E25", 0.2), instax, [-0.12, 0.36, 0.125]);
  decal(textTex("instax", "#FFFFFF", "italic 700 80px Arial", 256, 96), 0.11, 0.035, instax, [-0.1, 0.05, 0.121]);
  const print = group(instax, [0, 0.44, -0.02]);
  rbox(0.22, 0.005, 0.3, 0.003, plastic("#F7F3E8", 0.6), print, [0, 0, 0]);
  const instaxPhotoMat = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
  disposables.push(instaxPhotoMat);
  const ph = mesh(new T.PlaneGeometry(0.18, 0.2), instaxPhotoMat, print, [0, 0.004, -0.03], false);
  ph.rotation.x = -Math.PI / 2;
  print.visible = false;

  if (opts.fujiUrl) {
    new T.TextureLoader().load(opts.fujiUrl, (tx) => {
      srgb(tx);
      photoMat.map = tx; photoMat.needsUpdate = true;
      instaxPhotoMat.map = tx; instaxPhotoMat.needsUpdate = true;
      disposables.push(tx);
    });
  }

  // ─── lights ────────────────────────────────────────────────────
  const hemi = new T.HemisphereLight("#FFF6E6", "#BFA57A", 1.9);
  scene.add(hemi);
  // soft ceiling fill so the room reads as a lit bedroom, not a box in daylight
  const ceiling = [[-1.6, 5.9, 0.6], [2.6, 5.9, -1.2]].map(([x, y, z]) => {
    const l = new T.PointLight("#FFF3E0", 22, 0, 2);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  });
  const sun = new T.DirectionalLight("#FFF1DA", 3.2);
  sun.position.set(7, 11, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const windowLight = new T.SpotLight("#DDEBFF", 6, 14, 0.75, 0.8, 1.2);
  windowLight.position.set(-6.5, 4.2, 2.6);
  windowLight.target.position.set(0, 0, 1.5);
  scene.add(windowLight, windowLight.target);

  // ─── screens ───────────────────────────────────────────────────
  function drawKdrama(c: CanvasRenderingContext2D) {
    const W = 1024, H = 600;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#2C4A3C"); g.addColorStop(1, "#12241C");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = "#B8862B"; c.beginPath(); c.arc(760, 220, 110, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#12241C";
    for (let i = 0; i < 14; i++) c.fillRect(30 + i * 72, 260 - (i % 4) * 40, 56, 140 + (i % 4) * 40);
    c.fillRect(0, 380, W, 220);
    c.fillStyle = "#F7F3E8"; c.font = "800 52px Archivo, Arial"; c.fillText("K-DRAMA NIGHT", 48, 470);
    c.font = "500 30px Arial"; c.fillStyle = "#C9CDD2"; c.fillText("Episode 7 · 46:12 / 68:00", 48, 520);
    c.fillStyle = "#30343E"; c.fillRect(48, 556, 928, 10); c.fillStyle = "#B8862B"; c.fillRect(48, 556, 630, 10);
  }
  function drawPlayer(c: CanvasRenderingContext2D, i: number) {
    const s = SONGS[i % SONGS.length];
    c.fillStyle = "#F7F3E8"; c.fillRect(0, 0, 1024, 600);
    c.fillStyle = "#1F3A2E"; c.fillRect(48, 48, 300, 300);
    c.fillStyle = "#B8862B"; c.beginPath(); c.arc(198, 198, 92, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#1F3A2E"; c.beginPath(); c.arc(198, 198, 20, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#1F3A2E"; c.font = "800 64px 'PingFang SC','Noto Sans SC',Arial"; c.fillText(s.title, 392, 160);
    c.font = "600 36px 'PingFang SC','Noto Sans SC',Arial"; c.fillStyle = "#4A5266"; c.fillText(s.artist, 392, 224);
    c.font = "700 28px Arial"; c.fillStyle = "#B8862B"; c.fillText("NOW PLAYING · C-POP", 392, 300);
    for (let b = 0; b < 26; b++) { const h = 20 + ((b * 37 + i * 13) % 100); c.fillStyle = b % 2 ? "#1F3A2E" : "#B8862B"; c.fillRect(48 + b * 36, 540 - h, 20, h); }
  }

  // ─── picking (with invisible hit boxes for thin objects) ───────
  const pickables: Obj[] = [];
  room.traverse((o) => { if (o.userData.hobby) pickables.push(o); });
  const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  disposables.push(hitMat);
  scene.updateMatrixWorld(true);
  {
    const bbox = new T.Box3(), inv = new T.Matrix4(), size = new T.Vector3(), center = new T.Vector3(), mw = new T.Matrix4();
    for (const g of pickables) {
      if (["jersey", "fuji", "tent", "ball", "monitors", "music"].includes(g.userData.hobby)) continue;
      inv.copy(g.matrixWorld).invert();
      bbox.makeEmpty();
      g.traverse((o) => {
        const m = o as THREE_NS.Mesh;
        if (!m.isMesh || !m.geometry) return;
        m.geometry.computeBoundingBox();
        bbox.union(m.geometry.boundingBox!.clone().applyMatrix4(mw.multiplyMatrices(inv, m.matrixWorld)));
      });
      bbox.getSize(size);
      bbox.getCenter(center);
      const hit = new T.Mesh(new T.BoxGeometry(size.x + 0.04, size.y + 0.04, size.z + 0.04), hitMat);
      hit.position.copy(center);
      g.add(hit);
      disposables.push(hit.geometry);
    }
  }
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  let hovered: Obj | null = null;
  const lift = new Map<Obj, number>();
  const hobbyOf = (o: Obj | null): Obj | null => { while (o) { if (o.userData.hobby) return o; o = o.parent; } return null; };
  function pick(clientX: number, clientY: number) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, true)[0];
    return { obj: hit ? hobbyOf(hit.object) : null, x: clientX - r.left, y: clientY - r.top };
  }

  // ─── orbit controls ────────────────────────────────────────────
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...HOME.look);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.7;
  controls.zoomSpeed = 0.8;
  controls.minDistance = 1.2;
  controls.maxDistance = 22;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = 1.53;
  controls.minAzimuthAngle = -0.12;
  controls.maxAzimuthAngle = 1.62;
  controls.enableZoom = false; // enabled once the visitor clicks into the room (keeps page scroll free)
  controls.touches = { ONE: -1, TWO: 3 /* TOUCH.DOLLY_ROTATE */ };
  renderer.domElement.style.touchAction = "pan-y";
  controls.update();

  let tween: { t: number; fromP: THREE_NS.Vector3; toP: THREE_NS.Vector3; fromT: THREE_NS.Vector3; toT: THREE_NS.Vector3 } | null = null;
  let moved = false;
  function flyTo(pos: V3, look: V3) {
    const toP = new T.Vector3(...pos), toT = new T.Vector3(...look);
    if (reduced) { camera.position.copy(toP); controls.target.copy(toT); controls.update(); return; }
    tween = { t: 0, fromP: camera.position.clone(), toP, fromT: controls.target.clone(), toT };
  }
  function homeView(): { pos: V3; look: V3 } {
    const w = host.clientWidth, h = host.clientHeight;
    const portrait = h > 0 && w / h < 0.95;
    if (!portrait) return HOME;
    const p = new T.Vector3(...HOME.pos).sub(new T.Vector3(...HOME.look)).multiplyScalar(0.8).add(new T.Vector3(...HOME.look));
    return { pos: [p.x, p.y, p.z], look: HOME.look };
  }
  function setMoved(m: boolean) { if (m !== moved) { moved = m; opts.onMoved?.(m); } }
  controls.addEventListener("start", () => { tween = null; setMoved(true); });
  // keep the orbit target inside the room
  controls.addEventListener("change", () => {
    const tg = controls.target;
    tg.set(Math.min(4.6, Math.max(-4.6, tg.x)), Math.min(5.2, Math.max(0.2, tg.y)), Math.min(3.8, Math.max(-3.8, tg.z)));
  });

  // pointer: hover (rAF-throttled raycasting), click-vs-drag, zoom activation
  let downAt: { x: number; y: number } | null = null;
  let hoverRaf = 0;
  let pendingMove: { x: number; y: number } | null = null;
  const onDown = (ev: PointerEvent) => { downAt = { x: ev.clientX, y: ev.clientY }; controls.enableZoom = true; };
  const flushMove = () => {
    hoverRaf = 0;
    if (!pendingMove) return;
    const { x: cx, y: cy } = pendingMove;
    pendingMove = null;
    const { obj, x, y } = pick(cx, cy);
    if (obj !== hovered) { hovered = obj; renderer.domElement.style.cursor = obj ? "pointer" : "grab"; }
    opts.onHover?.((obj?.userData.hobby as HobbyId) ?? null, x, y);
  };
  const onMove = (ev: PointerEvent) => {
    if (ev.pointerType !== "mouse" || ev.buttons) return;
    pendingMove = { x: ev.clientX, y: ev.clientY };
    if (!hoverRaf) hoverRaf = requestAnimationFrame(flushMove);
  };
  const onLeave = () => {
    if (hoverRaf) { cancelAnimationFrame(hoverRaf); hoverRaf = 0; }
    pendingMove = null;
    hovered = null;
    controls.enableZoom = false;
    opts.onHover?.(null, 0, 0);
  };
  const onUp = (ev: PointerEvent) => {
    if (!downAt) return;
    const d = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y);
    downAt = null;
    if (d > 6 || ev.button !== 0) return;
    const { obj } = pick(ev.clientX, ev.clientY);
    const id = (obj?.userData.hobby as HobbyId) ?? null;
    if (!id) return;
    easter(id);
    focus(id);
    opts.onSelect?.(id);
  };
  renderer.domElement.style.cursor = "grab";
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointermove", onMove);
  renderer.domElement.addEventListener("pointerleave", onLeave);
  renderer.domElement.addEventListener("pointerup", onUp);

  // ─── easter eggs ───────────────────────────────────────────────
  let shots = 0, made = 0, song = 0;
  let shot: { t: number; from: THREE_NS.Vector3; miss: boolean } | null = null;
  let flashT = -1, recT = -1, onAirT = -1, printT = -1;
  const keyFlash = new Map<number, number>();
  let lanternOn = false;
  let printJob = -1;
  function easter(id: HobbyId) {
    switch (id) {
      case "ball":
        if (!shot) { shots++; shot = { t: 0, from: ballG.position.clone(), miss: shots % 4 === 0 }; }
        break;
      case "triban": case "scott": case "orbea":
        bikeGroups[id].traverse((o) => { if (wheels.includes(o)) spinning.set(o, 14); });
        break;
      case "medals": medalSwing.forEach((m, i) => (m.userData.swing = 0.5 + i * 0.12)); break;
      case "nanoleaf": nanoMode = (nanoMode + 1) % 3; break;
      case "badminton": if (serve < 0) serve = 0; break;
      case "tent": lanternOn = !lanternOn; break;
      case "printer": printJob = 0; printed.visible = true; printed.scale.y = 0.001; break;
      case "camera": flashT = 0; recT = 0; break;
      case "mic": onAirT = 0; break;
      case "instax": printT = 0; print.visible = true; break;
      case "streamdeck": for (let k = 0; k < 15; k++) keyFlash.set(k, Math.random() * 0.6); break;
      case "music": case "speakers":
        song = (song + 1) % SONGS.length;
        screenR.redraw((c) => drawPlayer(c, song));
        opts.onSong?.(song);
        break;
      default: break;
    }
  }

  function focus(id: HobbyId | null) {
    if (!id) { const hv = homeView(); flyTo(hv.pos, hv.look); setMoved(false); return; }
    const v = VIEWS[id];
    flyTo(v.pos, v.look);
    setMoved(true);
  }

  // ─── theme ─────────────────────────────────────────────────────
  function setDark(d: boolean) {
    dark = d;
    wallMat.color.set(d ? "#1F3A2E" : "#C9D3C8");
    wall2Mat.color.set(d ? "#1A3027" : "#B4C2B3");
    floorMat.color.set(d ? "#6E5A48" : "#D8C3A5");
    skyMat.color.set(d ? "#183226" : "#CFE3F2");
    rugMat.color.set(d ? "#7E8F84" : "#F5F0E3");
    hemi.intensity = d ? 0.5 : 1.25;
    ceiling.forEach((l) => { l.intensity = d ? 5 : 14; l.color.set(d ? "#FFC98A" : "#FFF3E0"); });
    hemi.color.set(d ? "#9FB8A8" : "#FFF6E6");
    sun.intensity = d ? 0.25 : 2.4;
    sun.color.set(d ? "#B5CBBE" : "#FFF1DA");
    windowLight.intensity = d ? 2.5 : 7.5;
    windowLight.color.set(d ? "#A8C2B2" : "#DDEBFF");
    (scene as unknown as { environmentIntensity: number }).environmentIntensity = d ? 0.2 : 0.65;
  }
  setDark(dark);

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.95 ? 40 : 32;
    camera.updateProjectionMatrix();
    if (!moved) { const hv = homeView(); camera.position.set(...hv.pos); controls.target.set(...hv.look); controls.update(); }
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  // ─── loop ──────────────────────────────────────────────────────
  let raf = 0, visible = true, scrolling = false, interacting = false;
  let scrollTimer: ReturnType<typeof setTimeout> | null = null;
  let last = performance.now(), lastDraw = 0, time = 0;
  let drawnFrames = 0, slowIdleFrames = 0, idleSleep = false;
  const tmp = new T.Vector3();
  const ease = (x: number) => 1 - Math.pow(1 - x, 3);
  function frame(now: number) {
    raf = 0;
    if (!visible || document.hidden || scrolling) return;
    const activeAnim =
      interacting || !!tween || !!shot || flashT >= 0 || printT >= 0 || printJob >= 0 || serve >= 0 || !!hovered;
    // Cap idle animation (fan/LEDs) at ~24fps; run full framerate during interaction/easter eggs.
    if (!activeAnim && lastDraw && now - lastDraw < 41) {
      if (!reduced && !idleSleep) raf = requestAnimationFrame(frame);
      return;
    }
    const elapsed = lastDraw ? now - lastDraw : 0;
    if (!activeAnim && drawnFrames >= 2 && elapsed > 120) {
      slowIdleFrames += 1;
      if (slowIdleFrames >= 3) {
        idleSleep = true;
        return;
      }
    } else if (!activeAnim) {
      slowIdleFrames = 0;
    }

    const raw = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.05, raw);
    last = Math.max(last, now);
    lastDraw = now;
    time += dt;

    if (tween) {
      tween.t = Math.min(1, tween.t + Math.min(0.2, raw) / 1.2);
      const e = ease(tween.t);
      camera.position.lerpVectors(tween.fromP, tween.toP, e);
      controls.target.lerpVectors(tween.fromT, tween.toT, e);
      if (tween.t >= 1) tween = null;
    }
    controls.update();

    for (const o of pickables) {
      const target = o === hovered ? 1 : 0;
      const cur = lift.get(o) ?? 0;
      const nv = cur + (target - cur) * Math.min(1, dt * 10);
      lift.set(o, nv);
      if (o.userData.baseY === undefined) o.userData.baseY = o.position.y;
      if (o !== ballG || !shot) o.position.y = (o.userData.baseY as number) + nv * 0.05;
    }
    spinning.forEach((v, w) => { w.rotation.z -= v * dt; const nv = v * Math.pow(0.35, dt); if (nv < 0.05) spinning.delete(w); else spinning.set(w, nv); });
    medalSwing.forEach((m, i) => {
      const sw = (m.userData.swing as number) || (hovered?.userData.hobby === "medals" ? 0.1 : 0);
      m.rotation.z = Math.sin(time * 3 + i) * sw;
      if (m.userData.swing) m.userData.swing = Math.max(0, (m.userData.swing as number) - dt * 0.25);
    });
    if (shot) {
      shot.t += dt / 1.1;
      const t = Math.min(1, shot.t);
      const to = rimWorld.clone().add(new T.Vector3(shot.miss ? 0.32 : 0, 0.06, shot.miss ? 0.1 : 0));
      if (t < 1) {
        tmp.lerpVectors(shot.from, to, t);
        tmp.y += Math.sin(t * Math.PI) * 2.0;
        ballG.position.copy(tmp);
        ball.rotation.x -= dt * 8;
      } else {
        const t2 = shot.t - 1;
        if (t2 < 0.9) {
          const f = Math.min(1, t2 / 0.9);
          ballG.position.set(to.x + (shot.miss ? f * 0.9 : 0), to.y - f * (to.y - 0.3) + Math.abs(Math.sin(f * Math.PI * 2)) * 0.6 * (1 - f), to.z + f * 1.4);
        } else {
          if (!shot.miss) made++;
          opts.onScore?.(made, shots);
          shot = null;
          ballG.userData.baseY = ballHome.y;
          ballG.position.copy(ballHome);
        }
      }
    }
    {
      const on = nanoMode !== 2, base = dark ? 1.6 : 0.75;
      let sr = 0, sg = 0, sb = 0;
      for (const pnl of nanoPanels) {
        if (!on) { pnl.m.emissive.setRGB(0, 0, 0); pnl.m.color.set("#F4F1EA"); continue; }
        if (nanoMode === 0) tmpC.setHSL((pnl.u * 0.35 + pnl.v * 0.15 + time * (reduced ? 0 : 0.05)) % 1, 0.95, 0.45);
        else tmpC.setHSL(0.02 + pnl.v * 0.05 + pnl.u * 0.03, 0.95, 0.45 + pnl.v * 0.06);
        pnl.m.emissive.copy(tmpC).multiplyScalar(base);
        pnl.m.color.copy(tmpC).multiplyScalar(0.22);
        sr += tmpC.r; sg += tmpC.g; sb += tmpC.b;
      }
      const n = nanoPanels.length;
      if (on) nanoGlow.color.setRGB(sr / n, sg / n, sb / n);
      nanoGlow.intensity += ((on ? (dark ? 9 : 3) : 0) - nanoGlow.intensity) * Math.min(1, dt * 5);
    }
    if (serve >= 0) {
      serve += dt / 1.6;
      const t = Math.min(1, serve);
      flyer.position.set(serveFrom.x + (serveTo.x - serveFrom.x) * t, serveFrom.y + Math.sin(t * Math.PI) * 2.2, serveFrom.z + (serveTo.z - serveFrom.z) * t);
      flyer.rotation.set(t < 0.5 ? -t * 6 : Math.PI - 0.2, 0, t * 4);
      if (t >= 1) { serve = -1; serveFrom.copy(flyer.position).setY(0); serveTo.set(-0.6 + Math.random() * 1.8, 0, -1.0 + Math.random() * 1.8); flyer.rotation.set(0, 0, 0); flyer.position.y = 0; }
    }
    lanternLight.intensity += ((lanternOn ? 5 : 0) - lanternLight.intensity) * Math.min(1, dt * 6);
    lanternMat.emissiveIntensity = lanternOn ? 2 : 0;
    if (flashT >= 0) { flashT += dt; flash.intensity = flashT < 0.12 ? 30 : 0; if (flashT > 0.2) flashT = -1; }
    if (recT >= 0) { recT += dt; recMat.emissiveIntensity = Math.sin(recT * 8) > 0 ? 2 : 0.1; if (recT > 4) { recT = -1; recMat.emissiveIntensity = 0; } }
    if (onAirT >= 0) { onAirT += dt; onAirMat.emissiveIntensity = 2; if (onAirT > 3) { onAirT = -1; onAirMat.emissiveIntensity = 0.2; } }
    keyMats.forEach((m, i) => {
      const f = keyFlash.get(i);
      if (f !== undefined) { m.emissiveIntensity = f > 0 ? 0.25 : 1.6; const nf = f - dt; if (nf < -0.5) keyFlash.delete(i); else keyFlash.set(i, nf); }
      else m.emissiveIntensity = dark ? 0.6 : 0.25;
    });
    if (printT >= 0) { printT += dt; print.position.y = 0.44 + Math.min(1, printT / 1.2) * 0.22; if (printT > 6) { printT = -1; print.visible = false; print.position.y = 0.44; } }
    ledMat.emissiveIntensity = Math.sin(time * 6) > 0.3 ? 1.5 : 0.2;
    if (printJob >= 0) {
      printJob += dt;
      const k = Math.min(1, printJob / 7);
      printed.scale.y = Math.max(0.001, Math.floor(k * 40) / 40);
      head.position.x = Math.sin(time * 9) * 0.12 + 0.04;
      bed.position.z = Math.sin(time * 5.3) * 0.06;
      xBeam.position.y = 0.52 - 0.28 + k * 0.24;
      rgbMat.emissive.set("#3BD16F");
      if (k >= 1) { printJob = -1; head.position.x = 0; bed.position.z = 0; xBeam.position.y = 0.52; rgbMat.emissive.set("#4B8CFF"); }
    }
    halos.forEach((h, i) => (h.emissiveIntensity = 0.5 + Math.abs(Math.sin(time * (3 + i))) * 1.0));
    if (!reduced) blades.rotation.y += dt * 12;
    const beat = reduced ? 0 : Math.max(0, Math.sin(time * 7.5)) * 0.02;
    cones.forEach((c) => (c.position.z = 0.215 + beat));
    screenMats.forEach((m) => m.color.setScalar(dark ? 1 : 0.92));

    const shadowMoving = !!shot || printT >= 0 || printJob >= 0 || serve >= 0;
    if (shadowMoving) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    drawnFrames += 1;
    const busy = interacting || !!tween || shadowMoving || flashT >= 0 || !!hovered;
    if (visible && !document.hidden && !scrolling && ((!reduced && !idleSleep) || busy)) {
      raf = requestAnimationFrame(frame);
    }
  }
  const emitVisibility = (v: boolean) => {
    window.dispatchEvent(new CustomEvent("hobbyroom:visibility", { detail: { visible: v } }));
  };
  const start = () => {
    if (document.hidden || scrolling) return;
    cancelAnimationFrame(raf);
    last = performance.now();
    lastDraw = 0;
    raf = requestAnimationFrame(frame);
  };
  const kick = () => start();
  const onControlsStart = () => { interacting = true; kick(); };
  const onControlsEnd = () => { interacting = false; kick(); };
  const onScroll = () => {
    scrolling = true;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      scrolling = false;
      if (visible && (!reduced && !idleSleep)) start();
    }, 150);
  };
  const onVisibilityChange = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (visible) {
      start();
    }
  };
  controls.addEventListener("start", onControlsStart);
  controls.addEventListener("end", onControlsEnd);
  controls.addEventListener("change", () => { if (reduced || idleSleep) kick(); });
  renderer.domElement.addEventListener("pointerup", kick);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  emitVisibility(true);
  start();
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    emitVisibility(visible);
    if (!visible && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (visible) start();
  });
  io.observe(host);

  return {
    setDark: (d) => { setDark(d); renderer.shadowMap.needsUpdate = true; kick(); },
    focus: (id) => { focus(id); kick(); },
    reset: () => { focus(null); kick(); },
    dispose: () => {
      cancelAnimationFrame(raf);
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      if (scrollTimer) clearTimeout(scrollTimer);
      emitVisibility(false);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      io.disconnect();
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointerup", kick);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
