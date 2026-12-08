/**
 * Lightweight SVG line chart with a crosshair + tooltip hover layer.
 * Used for the dashboard sparklines (compact) and the main growth chart.
 * Labels are inserted with textContent (never innerHTML).
 *
 * React components use it through <LineChart> (src/components/LineChart.tsx).
 */
const NS = 'http://www.w3.org/2000/svg';

export interface ChartSeries {
  name: string;
  color: string;
  values: number[];
}

export interface ChartData {
  labels: string[];
  series: ChartSeries[];
}

export interface LineChartOptions {
  height?: number;
  compact?: boolean;
  yMin?: number | null;
  directLabels?: boolean;
  format?: (v: number) => string;
  tickFormat?: (v: number) => string;
  xTick?: (label: string, i: number) => string;
  ariaLabel?: string;
}

export interface LineChartHandle {
  set(next: ChartData): void;
  destroy(): void;
}

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  parent?: Element,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (parent) parent.appendChild(e);
  return e;
}

function niceTicks(min: number, max: number, count = 4) {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step * 0.5; v += step) ticks.push(+v.toFixed(10));
  return { lo, hi, ticks };
}

interface Geometry {
  x: (i: number) => number;
  y: (v: number) => number;
  n: number;
  m: { t: number; r: number; b: number; l: number };
  W: number;
  hover: SVGGElement;
  cross: SVGLineElement;
  dots: SVGCircleElement[];
}

export function createLineChart(host: HTMLElement, opts: LineChartOptions = {}): LineChartHandle {
  const o = {
    height: 220, compact: false, yMin: null as number | null, directLabels: true,
    format: (v: number) => String(v), tickFormat: (v: number) => String(v), xTick: (l: string, _i: number) => l,
    ariaLabel: 'Line chart', ...opts,
  };
  host.classList.add('lc');
  if (o.compact) host.classList.add('lc--compact');
  const svg = el('svg', { class: 'lc-svg', role: 'img', tabindex: '0', 'aria-label': o.ariaLabel }, host);
  const tip = document.createElement('div');
  tip.className = 'lc-tip';
  tip.setAttribute('aria-hidden', 'true');
  host.appendChild(tip);

  let data: ChartData = { labels: [], series: [] };
  let g: Geometry | null = null;
  let active: number | null = null;
  let lastW = 0;

  function render() {
    const W = Math.max(120, host.clientWidth);
    const H = o.height;
    lastW = W;
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(H));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.replaceChildren();
    g = null;
    const n = data.labels.length;
    if (!n || !data.series.length) return;

    const m = o.compact
      ? { t: 8, r: 8, b: 8, l: 4 }
      : { t: 14, r: o.directLabels ? 96 : 16, b: 30, l: 40 };
    const all = data.series.flatMap((s) => s.values);
    let min = Math.min(...all);
    const max = Math.max(...all);
    if (o.yMin != null) min = Math.min(min, o.yMin);
    let tk: { lo: number; hi: number; ticks: number[] };
    if (o.compact) {
      const pad = (max - min) * 0.18 || Math.abs(max) * 0.05 || 1;
      tk = { lo: min - pad, hi: max + pad, ticks: [] };
    } else {
      tk = niceTicks(min, max, 4);
    }
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const x = (i: number) => m.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
    const y = (v: number) => m.t + ph - ((v - tk.lo) / (tk.hi - tk.lo || 1)) * ph;

    if (!o.compact) {
      const grid = el('g', { class: 'lc-grid' }, svg);
      tk.ticks.forEach((v, i) => {
        el('line', { x1: m.l, x2: m.l + pw, y1: y(v), y2: y(v), class: i === 0 ? 'lc-base' : 'lc-gridline' }, grid);
        const t = el('text', { x: m.l - 8, y: y(v), class: 'lc-ytick', 'text-anchor': 'end', 'dominant-baseline': 'middle' }, grid);
        t.textContent = o.tickFormat(v);
      });
      const xt = Math.min(n, Math.max(2, Math.floor(pw / 90)));
      for (let k = 0; k < xt; k++) {
        const i = Math.round((k * (n - 1)) / (xt - 1 || 1));
        const anchor = k === 0 ? 'start' : k === xt - 1 ? 'end' : 'middle';
        const t = el('text', { x: x(i), y: H - 8, class: 'lc-xtick', 'text-anchor': anchor }, grid);
        t.textContent = o.xTick(data.labels[i], i);
      }
    }

    data.series.forEach((s) => {
      const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
      el('path', { d, class: 'lc-line', stroke: s.color }, svg);
    });

    if (o.compact) {
      data.series.forEach((s) => el('circle', { cx: x(n - 1), cy: y(s.values[n - 1]), r: 4, fill: s.color, class: 'lc-dot lc-dot--live' }, svg));
    } else if (o.directLabels && data.series.length <= 4) {
      // Direct labels at line ends, nudged apart so they never collide.
      const items = data.series.map((s) => ({ s, y: y(s.values[n - 1]) })).sort((a, b) => a.y - b.y);
      for (let k = 1; k < items.length; k++) if (items[k].y - items[k - 1].y < 16) items[k].y = items[k - 1].y + 16;
      const over = items.length ? items[items.length - 1].y - (m.t + ph) : 0;
      if (over > 0) items.forEach((it) => { it.y -= over; });
      const gx = m.l + pw + 10;
      items.forEach((it) => {
        el('line', { x1: gx, x2: gx + 12, y1: it.y, y2: it.y, stroke: it.s.color, class: 'lc-key' }, svg);
        const t = el('text', { x: gx + 18, y: it.y, class: 'lc-dlabel', 'dominant-baseline': 'middle' }, svg);
        t.textContent = it.s.name;
      });
    }

    const hover = el('g', { class: 'lc-hover', visibility: 'hidden' }, svg);
    const cross = el('line', { y1: m.t, y2: m.t + ph, class: 'lc-cross' }, hover);
    const dots = data.series.map((s) => el('circle', { r: 4, fill: s.color, class: 'lc-dot' }, hover));
    const hit = el('rect', { x: Math.max(0, m.l - 8), y: 0, width: pw + 16, height: H, fill: 'transparent', class: 'lc-hit' }, svg);
    g = { x, y, n, m, W, hover, cross, dots };
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      show(Math.round(((e.clientX - r.left - m.l) / pw) * (n - 1)));
    });
    hit.addEventListener('pointerleave', () => { if (document.activeElement !== svg) hide(); });
    if (active != null) show(active);
  }

  function show(i: number) {
    if (!g) return;
    i = Math.max(0, Math.min(g.n - 1, i));
    active = i;
    const cx = g.x(i);
    g.hover.setAttribute('visibility', 'visible');
    g.cross.setAttribute('x1', String(cx));
    g.cross.setAttribute('x2', String(cx));
    const geo = g;
    data.series.forEach((s, k) => {
      geo.dots[k].setAttribute('cx', String(cx));
      geo.dots[k].setAttribute('cy', String(geo.y(s.values[i])));
    });
    tip.replaceChildren();
    const head = document.createElement('div');
    head.className = 'lc-tip-head';
    head.textContent = data.labels[i];
    tip.appendChild(head);
    data.series.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'lc-tip-row';
      const keyEl = document.createElement('span');
      keyEl.className = 'lc-tip-key';
      keyEl.style.background = s.color;
      const val = document.createElement('strong');
      val.textContent = o.format(s.values[i]);
      const name = document.createElement('span');
      name.className = 'lc-tip-name';
      name.textContent = s.name;
      row.append(keyEl, val, name);
      tip.appendChild(row);
    });
    tip.classList.add('is-on');
    const tw = tip.offsetWidth;
    let left = cx + 14;
    if (left + tw > g.W) left = cx - 14 - tw;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = o.compact ? `${-tip.offsetHeight - 6}px` : `${g.m.t}px`;
  }

  function hide() {
    active = null;
    if (g) g.hover.setAttribute('visibility', 'hidden');
    tip.classList.remove('is-on');
  }

  svg.addEventListener('focus', () => show(active ?? (g ? g.n - 1 : 0)));
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', (e) => {
    if (!g) return;
    const cur = active ?? g.n - 1;
    const map: Record<string, number> = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: g.n - 1 };
    if (e.key in map) { e.preventDefault(); show(map[e.key]); }
  });

  const resizeObserver = new ResizeObserver(() => { if (host.clientWidth !== lastW) render(); });
  resizeObserver.observe(host);

  return {
    set(next) { data = next; render(); },
    destroy() {
      resizeObserver.disconnect();
      host.replaceChildren();
      host.classList.remove('lc', 'lc--compact');
    },
  };
}
