/**
 * Textures drawn in code for the 3D scene (no image files needed):
 * brushed metal, glass smudges, leaf veins, net-cup slots, LED diodes,
 * bottle labels, a soft contact shadow, and an animated caustics material.
 */
import * as THREE from 'three';
import { mulberry32 } from './random';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

function tex(c: HTMLCanvasElement, color = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Fine horizontal streaks, used as a roughness map for brushed aluminium. */
export function brushedMetalTexture() {
  const { c, g } = canvas(512, 512);
  const r = mulberry32(7);
  g.fillStyle = 'rgb(150,150,150)';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const y = r() * 512;
    const v = 110 + r() * 90;
    g.strokeStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`;
    g.lineWidth = 0.5 + r() * 1.2;
    const x = r() * 512, len = 60 + r() * 400;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r() - 0.5) * 1.5); g.stroke();
  }
  return tex(c);
}

/** Mostly clean glass (dark = glossy) with a few faint smudges and wipe marks. */
export function glassSmudgeTexture() {
  const { c, g } = canvas(512, 512);
  const r = mulberry32(19);
  g.fillStyle = 'rgb(20,20,20)';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26; i++) {
    const x = r() * 512, y = r() * 512, rad = 10 + r() * 46;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(255,255,255,${0.12 + r() * 0.2})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.06})`;
    g.lineWidth = 14 + r() * 26;
    const x = r() * 512, y = r() * 512;
    g.beginPath(); g.arc(x, y, 60 + r() * 120, r() * 6, r() * 6 + 1.2); g.stroke();
  }
  return tex(c);
}

/**
 * Lettuce leaf detail: a pale midrib, branching veins and soft mottling.
 * u runs across the leaf (0 → 1), v runs from base (0) to tip (1).
 * Returned as a colour map (multiplies the leaf's vertex colours) and a bump map.
 */
export function leafTextures() {
  const W = 256, H = 512;
  const color = canvas(W, H);
  const bump = canvas(W, H);
  const r = mulberry32(5);
  const cg = color.g, bg = bump.g;
  cg.fillStyle = '#ffffff'; cg.fillRect(0, 0, W, H);
  bg.fillStyle = 'rgb(128,128,128)'; bg.fillRect(0, 0, W, H);
  // mottling
  for (let i = 0; i < 900; i++) {
    const x = r() * W, y = r() * H, rad = 3 + r() * 14;
    const v = 205 + r() * 50;
    cg.fillStyle = `rgba(${v},${v + 5},${v - 20},0.18)`;
    cg.beginPath(); cg.arc(x, y, rad, 0, Math.PI * 2); cg.fill();
    const b = 110 + r() * 40;
    bg.fillStyle = `rgba(${b},${b},${b},0.25)`;
    bg.beginPath(); bg.arc(x, y, rad, 0, Math.PI * 2); bg.fill();
  }
  // canvas y=0 is the top, the texture's v=1 (leaf tip): draw with tip at the top
  const vein = (ctx: CanvasRenderingContext2D, style: string, w: number, x0: number, y0: number, x1: number, y1: number, cx: number, cy: number) => {
    ctx.strokeStyle = style; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
  };
  cg.lineCap = bg.lineCap = 'round';
  // midrib
  vein(cg, 'rgba(255,255,235,0.95)', 9, W / 2, H, W / 2, 10, W / 2 + 4, H / 2);
  vein(bg, 'rgb(225,225,225)', 9, W / 2, H, W / 2, 10, W / 2 + 4, H / 2);
  // side veins
  for (let i = 0; i < 16; i++) {
    const y = H - 30 - i * ((H - 60) / 16) - r() * 8;
    for (const side of [-1, 1]) {
      const x1 = W / 2 + side * (W * (0.42 + r() * 0.06));
      const y1 = y - 50 - r() * 40;
      vein(cg, 'rgba(250,255,225,0.55)', 2.4, W / 2, y, x1, y1, W / 2 + side * 40, y - 6);
      vein(bg, 'rgb(190,190,190)', 2.4, W / 2, y, x1, y1, W / 2 + side * 40, y - 6);
    }
  }
  return { map: tex(color.c, true), bumpMap: tex(bump.c) };
}

/** Alpha map for a slotted plastic net pot: solid rim and base, vertical slots between. */
export function netCupAlpha() {
  const { c, g } = canvas(512, 128);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#000';
  const slots = 14, slotW = 512 / slots;
  for (let i = 0; i < slots; i++) {
    // two rows of slots, separated by a band
    g.beginPath(); g.roundRect(i * slotW + slotW * 0.22, 20, slotW * 0.56, 40, 6); g.fill();
    g.beginPath(); g.roundRect(i * slotW + slotW * 0.22, 70, slotW * 0.56, 40, 6); g.fill();
  }
  const t = tex(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Grow-light diode board: rows of mostly white diodes with some deep red and a few blue. */
export function ledBoardTexture() {
  const { c, g } = canvas(1024, 192);
  const r = mulberry32(13);
  g.fillStyle = '#0e1110'; g.fillRect(0, 0, 1024, 192);
  const cols = 44, rows = 8;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cx = (x + 0.5 + (y % 2) * 0.5) * (1024 / cols), cy = (y + 0.5) * (192 / rows);
      const k = r();
      const col = k < 0.2 ? '#ff3b3b' : k < 0.26 ? '#5a7bff' : '#fff4e0';
      g.fillStyle = '#2a2d2c';
      g.fillRect(cx - 6, cy - 6, 12, 12);
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 6);
      grad.addColorStop(0, col);
      grad.addColorStop(0.7, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    }
  }
  const t = tex(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A wrap-around label for a nutrient bottle. */
export function bottleLabelTexture(title: string, accent: string) {
  const { c, g } = canvas(1024, 256);
  const t = tex(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  drawBottleLabel(g, title, accent);
  // Redraw once the site fonts have loaded, so the label uses them.
  document.fonts?.ready.then(() => { drawBottleLabel(g, title, accent); t.needsUpdate = true; });
  return t;
}

function drawBottleLabel(g: CanvasRenderingContext2D, title: string, accent: string) {
  g.fillStyle = '#f4f6f2'; g.fillRect(0, 0, 1024, 256);
  // the front of the label faces the viewer at u ≈ 0.25 on a three.js cylinder
  const fx = 256;
  g.fillStyle = accent; g.fillRect(0, 0, 1024, 38); g.fillRect(0, 218, 1024, 38);
  g.fillStyle = '#17201d';
  g.textAlign = 'center';
  g.font = 'bold 30px "Space Grotesk", Arial, sans-serif';
  g.fillText('HARVEST POD', fx, 92);
  g.font = 'bold 58px "Space Grotesk", Arial, sans-serif';
  g.fillText(title, fx, 152);
  g.font = '22px Inter, Arial, sans-serif';
  g.fillStyle = '#4b5753';
  g.fillText('Hydroponic nutrient · 1 L', fx, 192);
  // fine print on the back
  g.textAlign = 'left';
  g.font = '15px Inter, Arial, sans-serif';
  for (let i = 0; i < 6; i++) g.fillRect(560, 80 + i * 20, 200 + (i % 3) * 40, 5);
}

/** Soft radial shadow to ground objects where they meet the floor. */
export function contactShadowTexture() {
  const { c, g } = canvas(256, 256);
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Animated caustics: the shifting net of light that sunlight makes on the
 * floor of a water tank. Built from two layers of animated cellular noise.
 */
export function causticsMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uScale: { value: new THREE.Vector2(7.5, 4.4) },
      uColor: { value: new THREE.Color(0xbff8ff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec2 uScale;
      uniform vec3 uColor;
      varying vec2 vUv;

      vec2 hash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }
      // distance between the nearest and second-nearest moving cell points
      float cellEdge(vec2 p, float t) {
        vec2 i = floor(p), f = fract(p);
        float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 o = 0.5 + 0.42 * sin(t + 6.2831 * hash2(i + g));
            float d = length(g + o - f);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
          }
        }
        return d2 - d1;
      }
      void main() {
        vec2 p = vUv * uScale;
        // bend the cell edges into the soft curves real caustics have
        p += 0.32 * vec2(sin(p.y * 1.7 + uTime * 0.7), cos(p.x * 1.4 - uTime * 0.6));
        float a = cellEdge(p, uTime * 0.9);
        float b = cellEdge(p * 1.63 + 3.7, uTime * 1.25);
        float c = pow(1.0 - smoothstep(0.0, 0.28, a), 2.5) + 0.5 * pow(1.0 - smoothstep(0.0, 0.22, b), 2.5);
        vec2 e = smoothstep(0.0, 0.05, vUv) * smoothstep(0.0, 0.05, 1.0 - vUv);
        gl_FragColor = vec4(uColor * c * uIntensity * e.x * e.y, 1.0);
      }
    `,
  });
}
