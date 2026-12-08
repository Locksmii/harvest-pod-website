/**
 * 3D quality setting, shared between the scene and the footer control.
 *
 * "auto" (the default) starts at a level suited to the device and steps down
 * if the scene renders slowly. A manual choice is remembered on this device.
 */
export type QualityTier = 'high' | 'medium' | 'low';
export type QualityPreference = 'auto' | QualityTier;

const STORAGE_KEY = 'harvestpod:3d-quality';
const PREFERENCES: QualityPreference[] = ['auto', 'high', 'medium', 'low'];

function readStored(): QualityPreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY) as QualityPreference | null;
    return v && PREFERENCES.includes(v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

let preference: QualityPreference = readStored();
let activeTier: QualityTier | null = null; // null until the 3D scene is running
let snapshot = `${preference}|`;
const listeners = new Set<() => void>();

function emit() {
  snapshot = `${preference}|${activeTier ?? ''}`;
  listeners.forEach((fn) => fn());
}

export const quality = {
  getPreference: () => preference,
  setPreference(p: QualityPreference) {
    if (p === preference) return;
    preference = p;
    try { localStorage.setItem(STORAGE_KEY, p); } catch { /* private mode: just don't remember it */ }
    emit();
  },
  /** The level the scene is actually rendering at (in auto mode, what it settled on). */
  getActiveTier: () => activeTier,
  setActiveTier(t: QualityTier | null) {
    if (t === activeTier) return;
    activeTier = t;
    emit();
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
  /** For React's useSyncExternalStore: changes whenever the preference or active level changes. */
  getSnapshot: () => snapshot,
};
