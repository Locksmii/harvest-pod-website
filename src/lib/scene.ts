/**
 * Harvest Pod: procedural 3D hydroponic system.
 *
 * Everything is built from code (no model files), so it loads instantly.
 * The page drives it through `state`:
 *   state.hero    0→1 while the hero section scrolls away (the water drop falls)
 *   state.story   0→1 across the pinned "How it works" section (5 build stages)
 *   state.pointerX / pointerY  -1→1 mouse position (parallax)
 *   state.paused  true when the 3D is fully covered by page content
 *
 * Story stages (each takes 1/5 of the story scroll):
 *   1. Water reservoir appears        2. Water begins circulating
 *   3. Nutrients enter the system     4. Plants develop
 *   5. Roots become visible beneath the channels
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { mulberry32 } from './random';
import type { QualityPreference, QualityTier } from './quality';
import {
  bottleLabelTexture, brushedMetalTexture, causticsMaterial, contactShadowTexture,
  glassSmudgeTexture, leafTextures, ledBoardTexture, netCupAlpha,
} from './sceneTextures';
// Studio lighting (HDRI) and floor textures: CC0, from Poly Haven (polyhaven.com).
import studioHdrUrl from '../assets/studio_small_09_1k.hdr?url';
import floorRoughUrl from '../assets/concrete_floor_01_rough_1k.jpg';
import floorNormalUrl from '../assets/concrete_floor_01_nor_gl_1k.jpg';

export interface SceneState {
  hero: number;
  story: number;
  pointerX: number;
  pointerY: number;
  paused: boolean;
}

export interface SceneHandle {
  state: SceneState;
  resize: () => void;
  dispose: () => void;
  /** Switch between automatic quality and a fixed level. */
  setQuality: (preference: QualityPreference) => void;
  /** Switch between the light look (white studio) and the dark look (forest green). */
  setTheme: (dark: boolean) => void;
}

export interface SceneOptions {
  quality?: QualityPreference;
  /** Start in the dark look (follows the system light/dark setting; see theme.ts). */
  dark?: boolean;
  /** Called whenever the level being rendered changes (including automatic step-downs). */
  onTierChange?: (tier: QualityTier) => void;
}

/** What each quality level turns on. Lower levels trade sharpness and effects for speed. */
const TIERS: Record<QualityTier, {
  pixelRatio: number;        // max render resolution relative to CSS pixels
  msaa: number;              // anti-aliasing samples
  shadows: boolean;
  shadowSize: number;
  transmissionScale: number; // resolution of the refraction pass (water, bottles, drop)
  bloom: boolean;            // the glow around bright parts
}> = {
  high: { pixelRatio: 2, msaa: 4, shadows: true, shadowSize: 2048, transmissionScale: 1, bloom: true },
  medium: { pixelRatio: 1, msaa: 0, shadows: true, shadowSize: 1024, transmissionScale: 0.5, bloom: true },
  low: { pixelRatio: 1, msaa: 0, shadows: false, shadowSize: 512, transmissionScale: 0.5, bloom: false },
};
const LOWER: Record<QualityTier, QualityTier | null> = { high: 'medium', medium: 'low', low: null };
// Auto mode steps down when the typical frame takes longer than this (≈ 35 frames per second).
const SLOW_FRAME_MS = 1000 / 35;

/** A starting level for auto mode, from what the browser tells us about the device. */
function guessTier(renderer: THREE.WebGLRenderer): QualityTier {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  if (/swiftshader|llvmpipe|software|microsoft basic render/i.test(gpu)) return 'low';
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (window.innerWidth <= 900) return 'medium';
  if ((nav.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4) return 'medium';
  return 'high';
}

type Vec3 = [number, number, number];

/* ---------- small math helpers ---------- */
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const range = (v: number, a: number, b: number) => clamp01((v - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutBack = (t: number) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c1 = 1.4, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const nz = (v: number) => Math.max(0.0001, v); // avoid zero scale
const wrap = (v: number, m: number) => ((v % m) + m) % m; // modulo that never goes negative

/* ---------- layout (world units, ~metres) ---------- */
const PLATE_TOP = 0.5;          // stand surface height
const GLASS_BOTTOM = 0.08;      // tank-local, above the plinth
const GLASS_TOP = 2.08;         // tank-local
const WATER_BOTTOM = 0.09;
const WATER_MAX = 1.62;         // full water height
const CUPS_X = [-1.5, -0.5, 0.5, 1.5];
const CUPS_Z = [-0.75, 0, 0.75];

/* Camera key-frames along the master timeline T (hero 0→1, then 5 stages 1→6). */
const CAM_KEYS: { T: number; p: Vec3; t: Vec3 }[] = [
  { T: 0.0, p: [0, 2.7, 12.5], t: [0, 2.45, 0] },
  { T: 1.5, p: [5.6, 5.3, 10.6], t: [0, 1.5, 0] },
  { T: 2.5, p: [8.6, 4.3, 5.6], t: [0.7, 1.7, 0] },
  { T: 3.5, p: [-8.4, 4.1, 6.6], t: [-0.8, 1.6, 0] },
  { T: 4.5, p: [1.6, 7.9, 9.6], t: [0, 2.8, 0] },
  { T: 5.5, p: [2.9, 1.55, 7.3], t: [0, 1.65, 0] },
  { T: 6.0, p: [2.3, 1.6, 6.8], t: [0, 1.65, 0] },
];

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A path of straight segments joined by smooth rounded corners (for pipes). */
function roundedPath(points: Vec3[], radius: number) {
  const pts = points.map((p) => new THREE.Vector3(...p));
  const path = new THREE.CurvePath<THREE.Vector3>();
  let prev = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], p = pts[i], b = pts[i + 1];
    const r = Math.min(radius, p.distanceTo(a) * 0.45, p.distanceTo(b) * 0.45);
    const d1 = p.clone().sub(a).normalize();
    const d2 = b.clone().sub(p).normalize();
    const s = p.clone().addScaledVector(d1, -r);
    const e = p.clone().addScaledVector(d2, r);
    path.add(new THREE.LineCurve3(prev, s));
    path.add(new THREE.QuadraticBezierCurve3(s, p.clone(), e));
    prev = e;
  }
  path.add(new THREE.LineCurve3(prev, pts[pts.length - 1]));
  return path;
}

/** Grow a tube along its length by limiting how many index triangles are drawn. */
function setTubeGrowth(mesh: THREE.Mesh, g: number) {
  const { tubular, radial } = mesh.userData as { tubular: number; radial: number };
  const perSeg = radial * 6;
  const segs = Math.floor(clamp01(g) * tubular);
  mesh.geometry.setDrawRange(0, segs * perSeg);
  mesh.visible = segs > 0;
}

function tube(curve: THREE.Curve<THREE.Vector3>, tubular: number, radius: number, radial: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, tubular, radius, radial, false), material);
  mesh.userData = { tubular, radial };
  return mesh;
}

/** A single lettuce-style leaf: curved, cupped, ruffled at the edges, with a colour gradient. */
function leafGeometry(seed: number, ruffle: number) {
  const r = mulberry32(seed);
  const SU = 24, SV = 12;
  const len = 1, wid = 0.46;
  const bend = 0.18 + r() * 0.18;
  const phase = r() * 10;
  const pos: number[] = [], col: number[] = [], uvs: number[] = [], idx: number[] = [];
  const base = new THREE.Color(0xd8f7a1), tip = new THREE.Color(0x3d9a3a), c = new THREE.Color();
  for (let i = 0; i <= SU; i++) {
    const u = i / SU;
    const w = wid * Math.sin(Math.PI * Math.pow(u, 1.35)) + 0.015 * (1 - u);
    for (let j = 0; j <= SV; j++) {
      const v = (j / SV) * 2 - 1;
      const x = v * w;
      const y = u * len;
      let z = bend * u * u * len;                 // droop outward
      z -= 0.28 * w * (1 - v * v);                // cup along the midrib
      z += ruffle * Math.pow(Math.abs(v), 3) * Math.sin(u * 26 + v * 4 + phase) * w; // frilly edge
      pos.push(x, y, z);
      uvs.push(j / SV, u); // across the leaf, base → tip
      c.copy(base).lerp(tip, Math.min(1, Math.pow(u, 0.7) + Math.abs(v) * 0.15));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < SU; i++) {
    for (let j = 0; j < SV; j++) {
      const a = i * (SV + 1) + j, b = a + SV + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** A box with no top face, so the separate rippling surface can sit on the water without flickering. */
function openTopBox(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const top = g.groups[2]; // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const idx = Array.from(g.index!.array);
  idx.splice(top.start, top.count);
  g.setIndex(idx);
  g.clearGroups();
  return g;
}

export function createScene(canvas: HTMLCanvasElement, options: SceneOptions = {}): SceneHandle {
  const state: SceneState = { hero: 0, story: 0, pointerX: 0, pointerY: 0, paused: false };
  const S = { hero: 0, story: 0, px: 0, py: 0 }; // smoothed copies

  /* ---------- renderer / scene / camera ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  // Two looks that follow the system light/dark setting (see setTheme below), each matching the page:
  //  - light: a white studio. The value is far above 1 because the filmic tone mapping only
  //    reaches pure white (#fff, the page background) for very bright input.
  //  - dark: forest green (#16300e, --bg in dark mode). The tone mapping darkens very dark
  //    colours, so the input is raised until the rendered backdrop matches the page.
  let dark = options.dark ?? false;
  const BG_LIGHT = new THREE.Color(14, 14, 14);
  const BG_DARK = new THREE.Color(0x16300e).multiply(new THREE.Color(2.75, 1.65, 2.5));
  const BG = (dark ? BG_DARK : BG_LIGHT).clone();
  const scene = new THREE.Scene();
  const fog = new THREE.Fog(BG, 16, 34);
  scene.background = BG;
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);

  /* ---------- textures (everything here is freed in dispose) ---------- */
  const textures: THREE.Texture[] = [];
  const keep = <T extends THREE.Texture>(t: T): T => { textures.push(t); return t; };
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();
  const loadTex = (url: string, color: boolean, repeat: number) => {
    const t = keep(texLoader.load(url));
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = maxAniso;
    return t;
  };
  const brushed = keep(brushedMetalTexture());
  const smudge = keep(glassSmudgeTexture());
  const leafTex = leafTextures();
  keep(leafTex.map); keep(leafTex.bumpMap);
  const netAlpha = keep(netCupAlpha());
  const ledTex = keep(ledBoardTexture());

  /* ---------- environment lighting ---------- */
  // A simple built-in room lights the scene straight away; the real studio HDRI replaces it once loaded.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  let studioEnv: THREE.WebGLRenderTarget | null = null;
  let disposed = false;
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.32;
  scene.environmentRotation.set(0, -0.6, 0);
  new HDRLoader().load(studioHdrUrl, (hdr) => {
    if (!disposed) {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      studioEnv = pmrem.fromEquirectangular(hdr);
      scene.environment = studioEnv.texture;
      scene.environmentIntensity = 0.3;
    }
    hdr.dispose();
  });

  // Rendered into a multisampled target (on higher quality levels) so edges stay smooth through the post-processing.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.45, 1.6);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const root = new THREE.Group();
  scene.add(root);
  const DOT = dotTexture();

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(); // colours and strength set by setTheme
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff6ea, 1.7);
  key.position.set(5, 9, 6);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key);
  // Brand colours from the logo: a warm gold rim light and leaf-green glow in the tank.
  const rim = new THREE.DirectionalLight(0xf3dca0, 1.2);
  rim.position.set(-6, 4, -6);
  scene.add(rim);
  const tankGlow = new THREE.PointLight(0x9ccf5a, 0, 7, 1.5);
  tankGlow.position.set(0, 0.35, 1.9);
  root.add(tankGlow);

  /* ---------- materials ---------- */
  const M = {
    // brushed aluminium (stand, frame, rig)
    metal: new THREE.MeshStandardMaterial({ color: 0xc9d1cf, metalness: 0.92, roughness: 0.55, roughnessMap: brushed }),
    // dark moulded plastic with a light sheen (pump, caps, LED housing)
    dark: new THREE.MeshPhysicalMaterial({ color: 0x1a201f, metalness: 0, roughness: 0.55, clearcoat: 0.12, clearcoatRoughness: 0.5 }),
    // white powder-coated / HDPE panels (plinth, lid)
    white: new THREE.MeshPhysicalMaterial({ color: 0xe4e9e6, metalness: 0, roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x101413, roughness: 0.85 }),
    glow: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xe2b04a, emissiveIntensity: 2.8 }),
    glowSoft: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xe2b04a, emissiveIntensity: 1.2 }),
    // polished gold, like the drop in the logo (floor rings in the light look)
    gold: new THREE.MeshStandardMaterial({ color: 0xc39b3e, metalness: 1, roughness: 0.3 }),
    cup: new THREE.MeshStandardMaterial({ color: 0x1e2423, roughness: 0.6, side: THREE.DoubleSide }),
    // slotted net pot: the alpha map cuts the slots out
    cupNet: new THREE.MeshStandardMaterial({ color: 0x1e2423, roughness: 0.6, side: THREE.DoubleSide, alphaMap: netAlpha, alphaTest: 0.5 }),
  };
  const shadow = <T extends THREE.Mesh>(m: T): T => { m.castShadow = true; m.receiveShadow = true; return m; };

  /* ---------- ground: polished concrete, light or dark green (colour set by setTheme) ---------- */
  // Plain colour (no speckled colour texture): only the surface relief and shine come from the scans.
  const groundMat = new THREE.MeshPhysicalMaterial({
    roughness: 1, metalness: 0,
    roughnessMap: loadTex(floorRoughUrl, false, 45),
    normalMap: loadTex(floorNormalUrl, false, 45),
    normalScale: new THREE.Vector2(0.6, 0.6),
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 64), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);
  // One floor grid per look (a grid's line colours are fixed when it is made); setTheme shows one.
  const makeGrid = (c1: number, c2: number, opacity: number) => {
    const g = new THREE.PolarGridHelper(10, 24, 8, 96, c1, c2);
    const mat = g.material as THREE.Material;
    mat.transparent = true;
    mat.opacity = opacity;
    g.position.y = 0.003;
    root.add(g);
    return g;
  };
  const gridLight = makeGrid(0x7fa860, 0xb7cba4, 0.3);
  const gridDark = makeGrid(0x3d6a1f, 0x1f3a10, 0.22);
  // Floor rings: polished gold in the light look, glowing gold in the dark look.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.018, 8, 220), M.glow);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  root.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.01, 8, 220), M.glowSoft);
  ring2.rotation.x = Math.PI / 2;
  ring2.position.y = 0.01;
  root.add(ring2);

  /* ---------- floating ambient particles ---------- */
  const AMB = 420;
  const ambPos = new Float32Array(AMB * 3);
  const ambSeed: { a: number; d: number; y: number; s: number; ph: number }[] = [];
  const ar = mulberry32(3);
  for (let i = 0; i < AMB; i++) {
    const a = ar() * Math.PI * 2, d = 2 + ar() * 11;
    ambSeed.push({ a, d, y: ar() * 8, s: 0.05 + ar() * 0.15, ph: ar() * 10 });
  }
  const ambient = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(ambPos, 3)),
    new THREE.PointsMaterial({ size: 0.05, map: DOT, color: 0xf2d58a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  root.add(ambient);

  /* ---------- stand ---------- */
  const stand = new THREE.Group();
  root.add(stand);
  const plate = shadow(new THREE.Mesh(new RoundedBoxGeometry(5.8, 0.08, 2.9, 3, 0.03), M.metal));
  plate.position.y = PLATE_TOP - 0.04;
  stand.add(plate);
  for (const x of [-2.75, 2.75]) {
    for (const z of [-1.3, 1.3]) {
      const leg = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 16), M.metal));
      leg.position.set(x, 0.23, z);
      const foot = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.03, 20), M.rubber));
      foot.position.set(x, 0.015, z);
      stand.add(leg, foot);
    }
  }
  // Soft darkening where the stand meets the floor.
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 4.6),
    new THREE.MeshBasicMaterial({ map: keep(contactShadowTexture()), transparent: true, opacity: 0.75, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.006;
  stand.add(contact);
  const standStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.018, 0.018), M.glow);
  standStrip.position.set(0, 0.42, 1.44);
  stand.add(standStrip);

  /* ---------- tank (glass reservoir + water) ---------- */
  const tank = new THREE.Group();
  tank.position.y = PLATE_TOP;
  root.add(tank);

  const plinth = shadow(new THREE.Mesh(new RoundedBoxGeometry(4.1, 0.08, 2.5, 3, 0.025), M.white));
  plinth.position.y = 0.04;
  tank.add(plinth);
  // Thin glowing strips along the plinth edges.
  const stripDefs: [number, number, number, number][] = [[4.12, 0.016, 0, 1.26], [4.12, 0.016, 0, -1.26], [0.016, 2.52, 2.06, 0], [0.016, 2.52, -2.06, 0]];
  for (const [w, d, x, z] of stripDefs) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.016, d), M.glow);
    strip.position.set(x, 0.07, z);
    tank.add(strip);
  }

  // Glass: four real panes. Face-on the glass is nearly clear; its cut edges show the
  // green tint of real glass. A faint smudge map breaks up the reflections.
  const GLASS_H = GLASS_TOP - GLASS_BOTTOM, GLASS_T = 0.025;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2fffb, metalness: 0, roughness: 1, roughnessMap: smudge, ior: 1.5, specularIntensity: 1,
    transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4,
  });
  const glassEdgeMat = new THREE.MeshPhysicalMaterial({
    color: 0x86d4bb, metalness: 0, roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const F = glassMat, E = glassEdgeMat;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const paneDefs: { w: number; d: number; x: number; z: number; mats: THREE.Material[] }[] = [
    { w: 4, d: GLASS_T, x: 0, z: 1.2 - GLASS_T / 2, mats: [E, E, E, E, F, F] },
    { w: 4, d: GLASS_T, x: 0, z: -1.2 + GLASS_T / 2, mats: [E, E, E, E, F, F] },
    { w: GLASS_T, d: 2.4 - GLASS_T * 2, x: 2 - GLASS_T / 2, z: 0, mats: [F, F, E, E, E, E] },
    { w: GLASS_T, d: 2.4 - GLASS_T * 2, x: -2 + GLASS_T / 2, z: 0, mats: [F, F, E, E, E, E] },
  ];
  for (const p of paneDefs) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(p.w, GLASS_H, p.d), p.mats);
    pane.position.set(p.x, (GLASS_TOP + GLASS_BOTTOM) / 2, p.z);
    pane.renderOrder = 10;
    tank.add(pane);
  }
  // Brushed aluminium corner frame.
  for (const x of [-2, 2]) {
    for (const z of [-1.2, 1.2]) {
      const post = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.06, GLASS_H, 0.06, 2, 0.012), M.metal));
      post.position.set(x, (GLASS_TOP + GLASS_BOTTOM) / 2, z);
      tank.add(post);
    }
  }

  // Water: physically refracts what is behind and inside it (roots, air stones, the
  // tank floor) and tints it with depth, like a real volume of water.
  const WATER_BLUE = new THREE.Color(0x58b8e6), WATER_AQUA = new THREE.Color(0x2ccdae);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfeeff, metalness: 0, roughness: 0.03, transmission: 1, ior: 1.33, thickness: 1.6,
    attenuationColor: WATER_BLUE.clone(), attenuationDistance: 1.0, specularIntensity: 1, depthWrite: false,
  });
  const waterGeo = openTopBox(3.92, 1, 2.32);
  waterGeo.translate(0, 0.5, 0);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = WATER_BOTTOM;
  water.renderOrder = 5;
  tank.add(water);

  const surfaceGeo = new THREE.PlaneGeometry(3.92, 2.32, 48, 28);
  surfaceGeo.rotateX(-Math.PI / 2);
  const surfaceBase = (surfaceGeo.attributes.position.array as Float32Array).slice();
  const surfaceMat = waterMat.clone();
  surfaceMat.side = THREE.DoubleSide;
  surfaceMat.specularIntensity = 0.5; // keeps studio-light glints on the ripples from flaring
  const surface = new THREE.Mesh(surfaceGeo, surfaceMat);
  surface.renderOrder = 6;
  tank.add(surface);

  // Caustics: the moving net of light on the tank floor.
  const caustics = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.3), causticsMaterial());
  caustics.rotation.x = -Math.PI / 2;
  caustics.position.y = GLASS_BOTTOM + 0.004;
  caustics.renderOrder = 6;
  tank.add(caustics);
  const causticsUniforms = (caustics.material as THREE.ShaderMaterial).uniforms;

  // Air stones + rising bubbles (stage 2)
  for (const x of [-1, 1]) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20), M.dark);
    stone.position.set(x, 0.115, 0);
    tank.add(stone);
  }
  const BUB = 150;
  const bubPos = new Float32Array(BUB * 3);
  const bubData: { x: number; z: number; y: number; v: number; ph: number }[] = [];
  const br = mulberry32(11);
  for (let i = 0; i < BUB; i++) {
    const sx = br() < 0.5 ? -1 : 1;
    bubData.push({
      x: sx + (br() - 0.5) * 0.35, z: (br() - 0.5) * 0.35,
      y: 0.15 + br() * WATER_MAX, v: 0.35 + br() * 0.5, ph: br() * 10,
    });
  }
  const bubbles = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(bubPos, 3)),
    new THREE.PointsMaterial({ size: 0.065, map: DOT, color: 0xdafff8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  bubbles.renderOrder = 7;
  tank.add(bubbles);

  /* ---------- pump + circulation pipes (stage 2) ---------- */
  const pump = new THREE.Group();
  pump.position.set(2.55, PLATE_TOP, 0.7);
  root.add(pump);
  const pumpBody = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.42, 24), M.dark));
  pumpBody.position.y = 0.21;
  pump.add(pumpBody);
  const pumpCap = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.06, 24), M.metal));
  pumpCap.position.y = 0.45;
  pump.add(pumpCap);
  const pumpLed = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 12), M.glow);
  pumpLed.position.set(0.12, 0.3, 0.16);
  pump.add(pumpLed);
  for (const y of [0.1, 0.16, 0.22]) {
    const grip = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.008, 8, 40), M.dark);
    grip.rotation.x = Math.PI / 2;
    grip.position.y = y;
    pump.add(grip);
  }
  const pumpFoot = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 32), M.rubber));
  pumpFoot.position.y = 0.01;
  pump.add(pumpFoot);
  // Power cable: off the back of the stand and away across the floor.
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.12, 0.06, -0.16), new THREE.Vector3(0.14, 0.02, -1.4), new THREE.Vector3(0.15, 0.02, -2.1),
      new THREE.Vector3(0.18, -0.25, -2.28), new THREE.Vector3(0.24, -0.48, -2.5), new THREE.Vector3(1.4, -0.488, -3.6),
    ]), 80, 0.014, 8, false),
    M.rubber
  );
  cable.castShadow = true;
  pump.add(cable);

  const pipeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8fffb, transparent: true, opacity: 0.32, roughness: 0.1, clearcoat: 1, depthWrite: false,
  });
  const inletCurve = roundedPath([[2.0, 0.85, 0.7], [2.36, 0.85, 0.7]], 0.2);
  const mainCurve = roundedPath([
    [2.55, 0.94, 0.7], [2.55, 2.9, 0.7], [2.55, 2.9, -1.45],
    [-2.45, 2.9, -1.45], [-2.45, 2.9, -0.4], [-2.45, 2.05, -0.4], [-1.92, 2.05, -0.4],
  ], 0.28);
  const inletPipe = tube(inletCurve, 8, 0.05, 12, pipeMat);
  const mainPipe = tube(mainCurve, 220, 0.05, 12, pipeMat);
  inletPipe.renderOrder = mainPipe.renderOrder = 8;
  root.add(inletPipe, mainPipe);

  // Pre-sample both pipes as one continuous path for the flow particles.
  const inLen = inletCurve.getLength(), mainLen = mainCurve.getLength();
  const flowTotal = inLen + mainLen;
  const FLOW_SAMPLES = 700;
  const flowPts: THREE.Vector3[] = [];
  for (let i = 0; i < FLOW_SAMPLES; i++) {
    const d = (i / (FLOW_SAMPLES - 1)) * flowTotal;
    flowPts.push(d <= inLen ? inletCurve.getPointAt(d / inLen) : mainCurve.getPointAt((d - inLen) / mainLen));
  }
  const FLOW = 260;
  const flowPos = new Float32Array(FLOW * 3);
  const flowData: { t: number; j: THREE.Vector3 }[] = [];
  const fr = mulberry32(21);
  for (let i = 0; i < FLOW; i++) {
    flowData.push({ t: fr(), j: new THREE.Vector3((fr() - 0.5) * 0.05, (fr() - 0.5) * 0.05, (fr() - 0.5) * 0.05) });
  }
  const FLOW_BLUE = new THREE.Color(0x7fe9ff), FLOW_GREEN = new THREE.Color(0xb9e07a);
  const flowMat = new THREE.PointsMaterial({
    size: 0.07, map: DOT, color: 0x7fe9ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const flow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flowPos, 3)), flowMat);
  flow.renderOrder = 9;
  root.add(flow);

  /* ---------- nutrient dosing (stage 3) ---------- */
  const doseDefs = [
    { z: 0.85, color: 0xffb547, title: 'GROW A', accent: '#e8962a' },
    { z: 0.3, color: 0x9bf25a, title: 'GROW B', accent: '#5fae3a' },
  ];
  const doses = doseDefs.map((def, k) => {
    const bottle = new THREE.Group();
    bottle.position.set(-2.5, PLATE_TOP, def.z);
    root.add(bottle);
    const liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.42, 32),
      new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.12, roughness: 0.3 })
    );
    liquid.position.y = 0.23;
    // Frosted plastic: blurs and lightens the liquid inside, like a real HDPE bottle.
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.56, 32),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.42, transmission: 1, thickness: 0.25, ior: 1.45 })
    );
    body.position.y = 0.28;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.06, 32), body.material);
    neck.position.y = 0.59;
    const cap = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 32), M.dark));
    cap.position.y = 0.66;
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.173, 0.173, 0.2, 48, 1, true),
      new THREE.MeshStandardMaterial({ map: keep(bottleLabelTexture(def.title, def.accent)), roughness: 0.55 })
    );
    label.position.y = 0.3;
    label.rotation.y = -Math.PI / 2 + 0.35; // turn the printed front towards the camera
    bottle.add(liquid, body, neck, cap, label);

    const curve = roundedPath([[-2.5, 1.2, def.z], [-2.5, 1.85, def.z], [-1.92, 1.85, def.z]], 0.15);
    const tubeMesh = tube(curve, 60, 0.018, 8, new THREE.MeshPhysicalMaterial({
      color: def.color, transparent: true, opacity: 0.5, roughness: 0.2, depthWrite: false,
    }));
    tubeMesh.renderOrder = 8;
    root.add(tubeMesh);

    const N = 80;
    const pos = new Float32Array(N * 3);
    const colAttr = new Float32Array(N * 3);
    const r = mulberry32(31 + k);
    const parts: { t: number; dir: THREE.Vector3; ph: number }[] = [];
    for (let i = 0; i < N; i++) {
      parts.push({
        t: r() * 1.8,
        dir: new THREE.Vector3(0.35 + r() * 0.9, -0.55 + r() * 0.5, (r() - 0.5) * 0.9),
        ph: r() * 10,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colAttr, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.075, map: DOT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    pts.renderOrder = 9;
    root.add(pts);
    const samples: THREE.Vector3[] = [];
    for (let i = 0; i < 120; i++) samples.push(curve.getPointAt(i / 119));
    return { bottle, tubeMesh, pts, pos, colAttr, parts, samples, color: new THREE.Color(def.color), outlet: samples[119].clone() };
  });

  /* ---------- grow-light rig (stage 4) ---------- */
  const rig = new THREE.Group();
  rig.position.y = PLATE_TOP;
  root.add(rig);
  const rigH = 4.3;
  for (const x of [-2.4, 2.4]) {
    const post = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, rigH, 12), M.metal));
    post.position.set(x, rigH / 2, -1.25);
    const arm = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.25), M.metal));
    arm.position.set(x, rigH, -0.625);
    rig.add(post, arm);
  }
  for (const z of [-1.25, 0]) {
    const bar = shadow(new THREE.Mesh(new THREE.BoxGeometry(4.87, 0.07, 0.07), M.metal));
    bar.position.set(0, rigH, z);
    rig.add(bar);
  }
  const panel = shadow(new THREE.Mesh(new RoundedBoxGeometry(4.3, 0.09, 0.9, 2, 0.02), M.dark));
  panel.position.set(0, rigH - 0.08, 0);
  rig.add(panel);
  // Black anodised heat-sink fins on top of the light.
  const finGeo = new THREE.BoxGeometry(0.012, 0.05, 0.82);
  const finMat = new THREE.MeshStandardMaterial({ color: 0x262b2a, metalness: 0.6, roughness: 0.45 });
  for (let i = 0; i < 56; i++) {
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(-2.06 + i * (4.12 / 55), rigH - 0.01, 0);
    fin.castShadow = true;
    rig.add(fin);
  }
  // Diode board: visible when off, glows when switched on.
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: ledTex, roughness: 0.4, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 0,
  });
  const ledGeo = new THREE.PlaneGeometry(4.1, 0.75);
  ledGeo.rotateX(Math.PI / 2); // face downwards
  const led = new THREE.Mesh(ledGeo, ledMat);
  led.position.set(0, rigH - 0.13, 0);
  rig.add(led);
  const growLight = new THREE.SpotLight(0xffeefc, 0, 9, 0.8, 0.9, 1);
  growLight.position.set(0, rigH - 0.2, 0);
  growLight.target.position.set(0, 1.9, 0);
  rig.add(growLight, growLight.target);

  /* ---------- lid, net cups, plants and roots (stages 4 & 5) ---------- */
  const lid = new THREE.Group();
  tank.add(lid);
  const lidBoard = shadow(new THREE.Mesh(new RoundedBoxGeometry(4.06, 0.1, 2.46, 3, 0.03), M.white));
  lidBoard.position.y = 0.05;
  lid.add(lidBoard);

  const leafGeos = [leafGeometry(1, 0.12), leafGeometry(2, 0.2), leafGeometry(3, 0.08), leafGeometry(4, 0.26)];
  const rootMat = new THREE.MeshPhysicalMaterial({
    color: 0xf3eedb, roughness: 0.5, sheen: 0.6, sheenColor: 0xffffff, sheenRoughness: 0.5,
    emissive: 0x6b5f35, emissiveIntensity: 0,
  });
  // Clay pebbles (expanded clay, the usual hydroponic growing medium) in every net cup.
  const pebbleMatrices: THREE.Matrix4[] = [];
  const pebbleColors: THREE.Color[] = [];
  const pr = mulberry32(500);
  const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pe = new THREE.Euler(), ps = new THREE.Vector3(), pp = new THREE.Vector3();
  interface Plant {
    plant: THREE.Group;
    leaves: { leaf: THREE.Mesh; tilt: number; ph: number }[];
    strands: { mesh: THREE.Mesh; delay: number }[];
    roots: THREE.Group;
    delay: number;
    size: number;
    ph: number;
  }
  const plants: Plant[] = [];
  let seed = 100;
  CUPS_X.forEach((x) => CUPS_Z.forEach((z) => {
    const r = mulberry32(seed++);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.32, 28, 1, true), M.cupNet);
    cup.position.set(x, 0.02, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 8, 32), M.cup);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.11, z);
    lid.add(cup, rim);
    for (let i = 0; i < 20; i++) {
      const a = pr() * Math.PI * 2, d = 0.03 + Math.sqrt(pr()) * 0.12;
      const s = 0.022 + pr() * 0.012;
      pp.set(x + Math.cos(a) * d, 0.105 + pr() * 0.035, z + Math.sin(a) * d);
      pq.setFromEuler(pe.set(pr() * 3, pr() * 3, pr() * 3));
      ps.set(s, s * (0.8 + pr() * 0.25), s * (0.9 + pr() * 0.2));
      pebbleMatrices.push(pm.compose(pp, pq, ps).clone());
      pebbleColors.push(new THREE.Color().setHSL(0.055 + pr() * 0.02, 0.55, 0.32 + pr() * 0.12));
    }

    // Plant: rosette of leaves in three rings.
    const plant = new THREE.Group();
    plant.position.set(x, 0.12, z);
    lid.add(plant);
    const red = r() < 0.25;
    const tint = red ? new THREE.Color(0xd79aa6) : new THREE.Color(1, 1, 1).lerp(new THREE.Color(0xb6ffb0), r() * 0.6);
    // Veined leaf texture, a soft velvety sheen, and a little self-glow so leaves don't go black in shade.
    const mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true, color: tint, map: leafTex.map, bumpMap: leafTex.bumpMap, bumpScale: 2,
      roughness: 0.55, sheen: 0.25, sheenColor: 0xb8f0a0, sheenRoughness: 0.6, side: THREE.DoubleSide,
      emissive: red ? 0x2a0c12 : 0x0c2a0c, emissiveMap: leafTex.map, emissiveIntensity: 0.4,
    });
    const leaves: Plant['leaves'] = [];
    const ringDefs: Vec3[] = [[4, 0.24, 0.3], [6, 0.4, 0.8], [7, 0.54, 1.15]];
    ringDefs.forEach(([count, len, tilt], ringIdx) => {
      for (let i = 0; i < count; i++) {
        const pivot = new THREE.Group();
        pivot.rotation.y = (i / count) * Math.PI * 2 + ringIdx * 0.5 + r() * 0.4;
        const leaf = new THREE.Mesh(leafGeos[Math.floor(r() * leafGeos.length)], mat);
        leaf.scale.setScalar(len * (0.85 + r() * 0.3));
        leaf.castShadow = true;
        pivot.add(leaf);
        plant.add(pivot);
        leaves.push({ leaf, tilt: tilt + (r() - 0.5) * 0.2, ph: r() * 10 });
      }
    });

    // Roots: thin tubes hanging from the cup down into the water.
    const roots = new THREE.Group();
    roots.position.set(x, -0.14, z);
    lid.add(roots);
    const strands: Plant['strands'] = [];
    for (let k = 0; k < 14; k++) {
      const ang = r() * Math.PI * 2;
      const spread = 0.08 + r() * 0.3;
      const len = 0.75 + r() * 0.75;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 6; s++) {
        const f = s / 6;
        const sp = spread * Math.pow(f, 1.2);
        pts.push(new THREE.Vector3(
          Math.cos(ang) * sp + (r() - 0.5) * 0.06 * f,
          -len * f,
          Math.sin(ang) * sp + (r() - 0.5) * 0.06 * f
        ));
      }
      const m = tube(new THREE.CatmullRomCurve3(pts), 24, 0.006 + r() * 0.008, 4, rootMat);
      m.visible = false;
      roots.add(m);
      strands.push({ mesh: m, delay: r() * 0.3 });
    }
    plants.push({ plant, leaves, strands, roots, delay: r(), size: 0.85 + r() * 0.3, ph: r() * 10 });
  }));
  const pebbles = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
    pebbleMatrices.length
  );
  pebbleMatrices.forEach((m, i) => { pebbles.setMatrixAt(i, m); pebbles.setColorAt(i, pebbleColors[i]); });
  pebbles.castShadow = pebbles.receiveShadow = true;
  lid.add(pebbles);

  /* ---------- the hero water drop ---------- */
  let dropGeo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 16);
  dropGeo.deleteAttribute('normal');
  dropGeo.deleteAttribute('uv');
  dropGeo = mergeVertices(dropGeo);
  dropGeo.computeVertexNormals();
  const dropBase = (dropGeo.attributes.position.array as Float32Array).slice();
  const drop = new THREE.Mesh(dropGeo, new THREE.MeshPhysicalMaterial({
    // Clear water tinted the light blue of the tank water. Its tint and glow differ between the
    // light and dark looks (see setTheme); a deeper, purer blue drifts toward purple in the
    // filmic tone mapping, so it stays light.
    color: 0xd4f0ff, metalness: 0, roughness: 0.03, transmission: 1, thickness: 1.35, ior: 1.33,
    attenuationColor: 0x9fd8f5, attenuationDistance: 1.6, clearcoat: 1, clearcoatRoughness: 0.03,
    emissive: 0x6cc4f2, emissiveIntensity: 0.5,
    specularIntensity: 1, envMapIntensity: 1.6,
  }));
  drop.position.set(0, 3.1, 0);
  root.add(drop);

  /* ---------- light and dark looks ---------- */
  // How strongly the roots glow: [base, extra at stage 5]. Set by setTheme, used in update().
  let rootGlow: [number, number] = [0.12, 0.3];
  const dropMat = drop.material;
  const particleMats = [ambient.material, bubbles.material, flowMat, ...doses.map((d) => d.pts.material)] as THREE.PointsMaterial[];
  /** Apply the light (white studio) or dark (forest green) look. Safe to call at any time. */
  function setTheme(next: boolean) {
    dark = next;
    BG.copy(dark ? BG_DARK : BG_LIGHT);
    fog.color.copy(BG);
    if (dark) {
      hemi.color.set(0xfff4dc); hemi.groundColor.set(0x16300e); hemi.intensity = 0.35;
      // dark polished floor with a green-tinted, softer shine so the warm lights don't turn it sandy
      groundMat.color.set(0x10240f); groundMat.envMapIntensity = 0.3;
      groundMat.specularColor.set(0x7fae6a); groundMat.specularIntensity = 0.6;
      M.glow.emissiveIntensity = 2.8;
      ring.material = M.glow; ring2.material = M.glowSoft;
      // added light: specks, bubbles and flow glow against the dark backdrop
      ambient.material.color.set(0xf2d58a); ambient.material.opacity = 0.55;
      bubbles.material.color.set(0xdafff8);
      FLOW_BLUE.set(0x7fe9ff); FLOW_GREEN.set(0xb9e07a);
      rootMat.color.set(0xf3eedb); rootMat.sheen = 0.6; rootGlow = [0.12, 0.3];
      // light blue tint and a faint glow of its own, or see-through water would look almost black
      dropMat.color.set(0xd4f0ff); dropMat.attenuationColor.set(0x9fd8f5); dropMat.attenuationDistance = 1.6;
      dropMat.emissive.set(0x6cc4f2); dropMat.emissiveIntensity = 0.5;
    } else {
      hemi.color.set(0xfffaf0); hemi.groundColor.set(0xe6e2d6); hemi.intensity = 0.6;
      // light polished concrete that fades into the white backdrop
      groundMat.color.set(0xf4f2ec); groundMat.envMapIntensity = 0.4;
      groundMat.specularColor.set(0xffffff); groundMat.specularIntensity = 0.5;
      M.glow.emissiveIntensity = 1.6;
      ring.material = M.gold; ring2.material = M.gold;
      // normal blending: added light would vanish on white
      ambient.material.color.set(0xc39b3e); ambient.material.opacity = 0.5;
      bubbles.material.color.set(0xffffff);
      FLOW_BLUE.set(0x2f8fd0); FLOW_GREEN.set(0x4f8f22);
      // warm cream, a little deeper than white so the roots stand out on the white page
      rootMat.color.set(0xe3d0a0); rootMat.sheen = 0.3; rootGlow = [0.04, 0.08];
      // the drop sits on a very bright backdrop, so it needs a stronger tint than the tank water
      dropMat.color.set(0xffffff); dropMat.attenuationColor.set(0x7c9fb6); dropMat.attenuationDistance = 0.42;
      dropMat.emissive.set(0x000000); dropMat.emissiveIntensity = 0;
    }
    gridLight.visible = !dark;
    gridDark.visible = dark;
    for (const m of particleMats) {
      m.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      m.needsUpdate = true;
    }
    // the glow around bright parts would wash out the white backdrop
    bloom.enabled = dark && TIERS[tier].bloom;
  }

  /* ---------- sizing ---------- */
  let W = 1, H = 1, desktop = true;
  let preference: QualityPreference = options.quality ?? 'auto';
  let tier: QualityTier = preference === 'auto' ? guessTier(renderer) : preference;
  const VIEW_OFFSET = 1.38; // shifts the model to the right on wide screens so text sits on the left
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    desktop = W > 900;
    const q = TIERS[tier];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
    renderer.transmissionResolutionScale = q.transmissionScale;
    renderer.setSize(W, H, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(W, H);
    if (desktop) {
      camera.aspect = (W * VIEW_OFFSET) / H;
      camera.setViewOffset(W * VIEW_OFFSET, H, 0, 0, W, H);
    } else {
      // Portrait: shift the model into the upper part of the screen, above the text card.
      camera.aspect = W / (H * 1.45);
      camera.setViewOffset(W, H * 1.45, 0, H * 0.45, W, H);
    }
    camera.updateProjectionMatrix();
  }

  /* ---------- quality levels ---------- */
  let settleUntil = 0;           // ignore frame times until this moment (shaders compiling after a change)
  const frameTimes: number[] = [];
  function applyTier(next: QualityTier) {
    tier = next;
    const q = TIERS[tier];
    if (composer.renderTarget1.samples !== q.msaa) {
      composer.renderTarget1.samples = q.msaa;
      composer.reset(); // rebuilds the render targets with the new sample count
    }
    bloom.enabled = dark && q.bloom;
    key.castShadow = q.shadows;
    if (key.shadow.mapSize.x !== q.shadowSize) {
      key.shadow.mapSize.setScalar(q.shadowSize);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    resize();
    frameTimes.length = 0;
    settleUntil = performance.now() + 3000;
    options.onTierChange?.(tier);
  }
  function setQuality(next: QualityPreference) {
    if (next === preference) return;
    preference = next;
    applyTier(next === 'auto' ? guessTier(renderer) : next);
  }
  applyTier(tier);
  setTheme(dark);
  window.addEventListener('resize', resize);

  /* ---------- per-frame update ---------- */
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function cameraAt(T: number) {
    let i = 0;
    while (i < CAM_KEYS.length - 2 && T > CAM_KEYS[i + 1].T) i++;
    const a = CAM_KEYS[i], b = CAM_KEYS[i + 1];
    const f = smooth(range(T, a.T, b.T));
    camPos.set(...a.p).lerp(tmpA.set(...b.p), f);
    camTgt.set(...a.t).lerp(tmpB.set(...b.t), f);
  }

  function update(dt: number, t: number) {
    const k = 1 - Math.pow(0.0015, dt); // frame-rate independent smoothing
    S.hero += (state.hero - S.hero) * k;
    S.story += (state.story - S.story) * k;
    S.px += (state.pointerX - S.px) * k * 0.6;
    S.py += (state.pointerY - S.py) * k * 0.6;

    const p = S.story;
    const s1 = range(p, 0.0, 0.17);
    const s2 = range(p, 0.2, 0.37);
    const s3 = range(p, 0.4, 0.57);
    const s4 = range(p, 0.6, 0.8);
    const s5 = range(p, 0.8, 0.96);

    /* camera */
    cameraAt(S.hero + p * 5);
    const aspect = W / H;
    // Portrait screens: pull the camera back (×1.45 compensates for the vertical view offset).
    const zoom = desktop ? 1 : (1 + Math.max(0, 1 - aspect) * 1.8) * 1.45;
    camPos.sub(camTgt).multiplyScalar(zoom).add(camTgt);
    camPos.x += S.px * 0.7;
    camPos.y += S.py * 0.4;
    camera.position.copy(camPos);
    camera.lookAt(camTgt);
    fog.near = 16 * zoom;
    fog.far = 34 * zoom;
    root.rotation.y = S.px * 0.1 + Math.sin(t * 0.25) * 0.03;

    /* ambient particles */
    for (let i = 0; i < AMB; i++) {
      const a = ambSeed[i];
      const y = (a.y + t * a.s) % 8;
      const ang = a.a + t * 0.02;
      ambPos[i * 3] = Math.cos(ang) * a.d + Math.sin(t * 0.5 + a.ph) * 0.15;
      ambPos[i * 3 + 1] = y;
      ambPos[i * 3 + 2] = Math.sin(ang) * a.d;
    }
    ambient.geometry.attributes.position.needsUpdate = true;

    /* hero drop: floats, then falls into the reservoir during stage 1 */
    const fall = smooth(range(s1, 0.35, 0.75));
    const dropScale = lerp(1, 0.72, S.hero) * (1 - range(s1, 0.55, 0.8));
    drop.visible = dropScale > 0.01;
    if (drop.visible) {
      drop.scale.setScalar(dropScale * 0.95);
      drop.position.y = lerp(3.1 + Math.sin(t * 1.2) * 0.12, PLATE_TOP + 0.9, fall);
      drop.rotation.y = t * 0.2;
      const arr = dropGeo.attributes.position.array as Float32Array;
      const amp = 1 + fall * 1.5;
      for (let i = 0; i < arr.length; i += 3) {
        const x = dropBase[i], y = dropBase[i + 1], z = dropBase[i + 2];
        const d = 1 + amp * (0.05 * Math.sin(x * 3 + t * 1.7) + 0.045 * Math.sin(y * 4 + t * 1.3) + 0.035 * Math.sin(z * 5 + t * 2.1));
        arr[i] = x * d; arr[i + 1] = y * d * (1 + fall * 0.15); arr[i + 2] = z * d;
      }
      dropGeo.attributes.position.needsUpdate = true;
      dropGeo.computeVertexNormals();
    }

    /* stage 1: stand + reservoir appear, water fills */
    stand.scale.set(1, nz(easeOutBack(range(s1, 0, 0.45))), 1);
    stand.visible = s1 > 0;
    const tankIn = easeOutBack(range(s1, 0.2, 0.65));
    tank.scale.setScalar(nz(tankIn));
    tank.visible = tankIn > 0.001;
    const fill = smooth(range(s1, 0.5, 1));
    water.scale.y = nz(fill * WATER_MAX);
    water.visible = surface.visible = fill > 0.01;
    surface.position.y = WATER_BOTTOM + fill * WATER_MAX;
    tankGlow.intensity = fill * 2.5;
    caustics.visible = fill > 0.05;
    causticsUniforms.uTime.value = t;
    causticsUniforms.uIntensity.value = smooth(range(fill, 0.3, 1)) * 0.3;

    /* water surface ripples get livelier once circulation starts */
    const ripple = 0.006 + 0.01 * range(s2, 0.4, 1);
    const sp = surfaceGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < sp.length; i += 3) {
      const x = surfaceBase[i], z = surfaceBase[i + 2];
      sp[i + 1] = ripple * (Math.sin(x * 4 + t * 2.2) + Math.cos(z * 5 - t * 1.8) + 0.6 * Math.sin((x + z) * 7 + t * 3));
    }
    surfaceGeo.attributes.position.needsUpdate = true;
    surfaceGeo.computeVertexNormals();

    /* stage 2: pump, pipes, flow and bubbles */
    pump.scale.setScalar(nz(easeOutBack(range(s2, 0, 0.3))));
    pump.visible = s2 > 0;
    const gIn = range(s2, 0.12, 0.28), gMain = range(s2, 0.25, 0.7);
    setTubeGrowth(inletPipe, gIn);
    setTubeGrowth(mainPipe, gMain);
    const drawn = (inLen * gIn + mainLen * gMain) / flowTotal;
    const flowOn = range(s2, 0.15, 0.4);
    flow.visible = flowOn > 0;
    flowMat.opacity = flowOn * 0.95;
    flowMat.color.lerpColors(FLOW_BLUE, FLOW_GREEN, range(s3, 0.4, 1));
    for (let i = 0; i < FLOW; i++) {
      const f = flowData[i];
      f.t = wrap(f.t + dt * 0.11, 1);
      if (f.t > drawn) { flowPos[i * 3 + 1] = -50; continue; }
      const pt = flowPts[Math.floor(f.t * (FLOW_SAMPLES - 1))];
      flowPos[i * 3] = pt.x + f.j.x;
      flowPos[i * 3 + 1] = pt.y + f.j.y;
      flowPos[i * 3 + 2] = pt.z + f.j.z;
    }
    flow.geometry.attributes.position.needsUpdate = true;
    pumpLed.scale.setScalar(0.8 + 0.4 * (Math.sin(t * 6) * 0.5 + 0.5) * flowOn);

    const bubOn = range(s2, 0.45, 0.85);
    bubbles.material.opacity = bubOn * 0.9;
    bubbles.visible = bubOn > 0 && fill > 0.2;
    const top = WATER_BOTTOM + fill * WATER_MAX - 0.03;
    for (let i = 0; i < BUB; i++) {
      const b = bubData[i];
      b.y += b.v * dt * (0.4 + bubOn);
      if (b.y > top) b.y = 0.15;
      bubPos[i * 3] = b.x + Math.sin(t * 3 + b.ph) * 0.03;
      bubPos[i * 3 + 1] = b.y;
      bubPos[i * 3 + 2] = b.z + Math.cos(t * 2.5 + b.ph) * 0.03;
    }
    bubbles.geometry.attributes.position.needsUpdate = true;

    /* stage 3: nutrient bottles dose into the reservoir; water turns aqua */
    const doseIn = easeOutBack(range(s3, 0, 0.3));
    const doseFlow = range(s3, 0.35, 0.6);
    for (const d of doses) {
      d.bottle.scale.setScalar(nz(doseIn));
      d.bottle.visible = s3 > 0;
      setTubeGrowth(d.tubeMesh, range(s3, 0.2, 0.5));
      d.pts.visible = doseFlow > 0;
      const pa = d.pos;
      const ca = d.colAttr;
      d.parts.forEach((pt, i) => {
        pt.t = wrap(pt.t + dt * 0.35, 1.8);
        let x: number, y: number, z: number, a: number;
        if (pt.t < 1) {
          const s = d.samples[Math.floor(pt.t * 119)];
          x = s.x; y = s.y; z = s.z; a = 1;
        } else {
          const age = (pt.t - 1) / 0.8;
          x = d.outlet.x + pt.dir.x * age * 1.1;
          y = d.outlet.y + pt.dir.y * age * 1.1 + Math.sin(t * 2 + pt.ph) * 0.03;
          z = d.outlet.z + pt.dir.z * age * 1.1;
          a = 1 - age;
        }
        pa[i * 3] = x; pa[i * 3 + 1] = y; pa[i * 3 + 2] = z;
        const bright = a * doseFlow;
        ca[i * 3] = d.color.r * bright; ca[i * 3 + 1] = d.color.g * bright; ca[i * 3 + 2] = d.color.b * bright;
      });
      d.pts.geometry.attributes.position.needsUpdate = true;
      d.pts.geometry.attributes.color.needsUpdate = true;
    }
    const tint = smooth(range(s3, 0.4, 1));
    waterMat.attenuationColor.lerpColors(WATER_BLUE, WATER_AQUA, tint);
    surfaceMat.attenuationColor.copy(waterMat.attenuationColor);

    /* stage 4: grow-light rig rises and switches on; lid lands; plants grow */
    const rigIn = easeOutBack(range(s4, 0, 0.3));
    rig.scale.set(1, nz(rigIn), 1);
    rig.visible = s4 > 0;
    let lightOn = range(s4, 0.25, 0.45);
    if (lightOn > 0 && lightOn < 1) lightOn *= Math.sin(t * 50) > 0 ? 1 : 0.35; // switch-on flicker
    ledMat.emissiveIntensity = lightOn * 2.5;
    growLight.intensity = lightOn * 9;

    const lidIn = smooth(range(s4, 0.1, 0.35));
    lid.visible = s4 > 0;
    lid.position.y = GLASS_TOP + (1 - lidIn) * 1.4;
    lid.scale.setScalar(nz(lerp(0.6, 1, lidIn)));

    const rootGrow = clamp01(0.3 * range(s4, 0.3, 1) + 0.7 * s5);
    for (const pl of plants) {
      const g = easeOutCubic(range(s4, 0.3 + pl.delay * 0.25, 0.75 + pl.delay * 0.25));
      pl.plant.visible = g > 0;
      pl.plant.scale.setScalar(nz(g * pl.size));
      pl.plant.rotation.y = Math.sin(t * 0.4 + pl.ph) * 0.05;
      for (const lf of pl.leaves) {
        lf.leaf.rotation.x = lerp(0.05, lf.tilt, g) + Math.sin(t * 1.3 + lf.ph) * 0.03;
      }
      for (const st of pl.strands) setTubeGrowth(st.mesh, range(rootGrow, st.delay, 1));
      pl.roots.rotation.y = Math.sin(t * 0.6 + pl.ph) * 0.06;
    }

    /* stage 5: reveal the roots: clearer glass and water, glowing roots */
    glassMat.opacity = lerp(0.14, 0.07, s5);
    waterMat.attenuationDistance = surfaceMat.attenuationDistance = lerp(1.0, 6, s5);
    rootMat.emissiveIntensity = rootGlow[0] + s5 * rootGlow[1];
    bloom.strength = 0.5 + s5 * 0.1;
  }

  const timer = new THREE.Timer();
  timer.connect(document);
  let lastStamp = 0;
  renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp);
    const dt = Math.min(Math.max(timer.getDelta(), 0), 0.05); // first frame can be negative
    if (state.paused || document.hidden) { lastStamp = 0; return; }
    update(dt, timer.getElapsed());
    composer.render();
    watchFrameRate(timestamp);
  });

  /** Auto mode: if typical frames are slow, drop one quality level (and keep checking). */
  let windowStart = 0;
  function watchFrameRate(now: number) {
    if (lastStamp) frameTimes.push(now - lastStamp);
    lastStamp = now;
    if (preference !== 'auto' || now < settleUntil) { frameTimes.length = 0; windowStart = now; return; }
    // Judge after ~60 frames, or after 2 seconds on a device too slow to reach that.
    if (frameTimes.length < 60 && !(now - windowStart > 2000 && frameTimes.length >= 10)) return;
    windowStart = now;
    // The median ignores one-off hitches (e.g. a new part of the model appearing for the first time).
    const median = frameTimes.sort((a, b) => a - b)[frameTimes.length >> 1];
    frameTimes.length = 0;
    const lower = LOWER[tier];
    if (median > SLOW_FRAME_MS && lower) applyTier(lower);
  }

  /** Stop rendering and free GPU memory (called when the React component unmounts). */
  function dispose() {
    disposed = true;
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', resize);
    timer.dispose();
    const materials = new Set<THREE.Material>();
    scene.traverse((obj) => {
      const o = obj as THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
      o.geometry?.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => materials.add(m));
    });
    materials.forEach((m) => m.dispose());
    pebbles.dispose();
    textures.forEach((t) => t.dispose());
    DOT.dispose();
    envTarget.dispose();
    (studioEnv as THREE.WebGLRenderTarget | null)?.dispose();
    pmrem.dispose();
    Object.values(M).forEach((m) => m.dispose()); // includes the ring materials not in use
    bloom.dispose();
    composer.dispose();
    renderer.dispose();
  }

  return { state, resize, dispose, setQuality, setTheme };
}
