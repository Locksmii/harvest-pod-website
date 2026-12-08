/**
 * Simulated sensor data for the monitoring dashboard.
 * All numbers are generated here for demonstration (the UI says so).
 * To connect real sensors, replace `buildHistory()` and `nextReading()`
 * with data from your API / MQTT broker.
 */
import { mulberry32 } from './random';

export type Status = 'good' | 'warning' | 'critical';
export type SensorKey = 'ph' | 'ec' | 'temp' | 'do' | 'light';
export type ControlKey = 'pump' | 'lights' | 'dosing';
export type Controls = Record<ControlKey, boolean>;

export interface Sensor {
  key: SensorKey;
  label: string;
  unit: string;
  dec: number;
  target: [number, number];
  mean: number;
  vol: number;
  warn: number;
}

export interface Crop {
  name: string;
  M: number;
  r: number;
  m: number;
  color: string;
}

export interface SensorHistory {
  labels: string[];
  values: number[];
  status: Status;
}

// Validated categorical slots (dark surface) + reserved status colours.
const SERIES = ['#338ced', '#e76624', '#00a888'];
export const SPARK = '#00a888';
export const STATUS_LABEL: Record<Status, string> = { good: 'Optimal', warning: 'Check', critical: 'Alert' };

export const DAY_NOW = 32;   // day of the current grow cycle
export const CYCLE = 45;     // cycle length in days
export const PER_DAY = 4;    // sensor samples per day in the history

export const SENSORS: Sensor[] = [
  { key: 'ph', label: 'pH level', unit: '', dec: 2, target: [5.8, 6.5], mean: 6.15, vol: 0.035, warn: 0.25 },
  { key: 'ec', label: 'Nutrients (EC)', unit: 'mS/cm', dec: 2, target: [1.6, 2.2], mean: 1.9, vol: 0.03, warn: 0.25 },
  { key: 'temp', label: 'Water temp', unit: '°C', dec: 1, target: [18, 24], mean: 21.2, vol: 0.22, warn: 1.5 },
  { key: 'do', label: 'Dissolved O₂', unit: 'mg/L', dec: 1, target: [6, 12], mean: 8.3, vol: 0.14, warn: 1 },
  { key: 'light', label: 'Light (PPFD)', unit: 'µmol/m²/s', dec: 0, target: [300, 600], mean: 430, vol: 10, warn: 80 },
];

export const CROPS: Crop[] = [
  { name: 'Lettuce', M: 24, r: 0.19, m: 20, color: SERIES[0] },
  { name: 'Basil', M: 36, r: 0.13, m: 26, color: SERIES[1] },
  { name: 'Spinach', M: 21, r: 0.2, m: 17, color: SERIES[2] },
];

export const statusOf = (s: Sensor, v: number): Status => {
  if (v >= s.target[0] && v <= s.target[1]) return 'good';
  if (v >= s.target[0] - s.warn && v <= s.target[1] + s.warn) return 'warning';
  return 'critical';
};
export const fmt = (s: Sensor, v: number) => v.toLocaleString('en-US', { minimumFractionDigits: s.dec, maximumFractionDigits: s.dec });
export const clock = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Generates the history shown on first load: sensor readings, then crop growth (same seed and order every visit). */
export function buildHistory() {
  const rng = mulberry32(42);
  const sensors = {} as Record<SensorKey, SensorHistory>;
  for (const s of SENSORS) {
    const labels: string[] = [], values: number[] = [];
    let v = s.mean;
    for (let d = 1; d <= DAY_NOW; d++) {
      for (let h = 0; h < PER_DAY; h++) {
        v += (s.mean - v) * 0.15 + (rng() - 0.5) * 2 * s.vol;
        labels.push(`Day ${d} · ${String(h * (24 / PER_DAY)).padStart(2, '0')}:00`);
        values.push(+v.toFixed(s.dec));
      }
    }
    sensors[s.key] = { labels, values, status: statusOf(s, v) };
  }
  const growth = CROPS.map((c) => {
    const values: number[] = [];
    let last = 0;
    for (let d = 1; d <= DAY_NOW; d++) {
      const v = c.M / (1 + Math.exp(-c.r * (d - c.m))) + (rng() - 0.5) * 0.4;
      last = Math.max(last, v);
      values.push(+last.toFixed(1));
    }
    return { ...c, values };
  });
  const growthLabels = Array.from({ length: DAY_NOW }, (_, i) => `Day ${i + 1}`);
  return { sensors, growth, growthLabels };
}

/** Where each reading drifts towards, given which systems are switched on. */
function targetMean(s: Sensor, controls: Controls) {
  switch (s.key) {
    case 'do': return controls.pump ? s.mean : 4.1;
    case 'temp': return controls.pump ? s.mean : 24.9;
    case 'ec': return controls.dosing ? s.mean : 1.3;
    case 'ph': return controls.dosing ? s.mean : 6.9;
    case 'light': return controls.lights ? s.mean : 0;
    default: return s.mean;
  }
}

/** The next simulated live reading for a sensor. */
export function nextReading(s: Sensor, v: number, controls: Controls) {
  const mean = targetMean(s, controls);
  const pull = s.key === 'light' ? 0.6 : 0.22;
  const noise = s.key === 'light' && !controls.lights ? 0 : (Math.random() - 0.5) * 2 * s.vol;
  return Math.max(0, v + (mean - v) * pull + noise);
}
