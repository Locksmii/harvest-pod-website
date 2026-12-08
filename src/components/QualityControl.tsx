import { useSyncExternalStore } from 'react';
import { quality, type QualityPreference, type QualityTier } from '../lib/quality';

const OPTIONS: { key: QualityPreference; label: string }[] = [
  { key: 'auto', label: 'Auto' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];

const TIER_LABEL: Record<QualityTier, string> = { high: 'high', medium: 'medium', low: 'low' };

/** Lets visitors pick the 3D quality. Auto adapts to the device; a manual pick is remembered. */
export function QualityControl() {
  useSyncExternalStore(quality.subscribe, quality.getSnapshot);
  const preference = quality.getPreference();
  const active = quality.getActiveTier();

  return (
    <div className="quality">
      <span className="muted" id="quality-label">3D quality</span>
      <div className="range range--small" role="group" aria-labelledby="quality-label">
        {OPTIONS.map((o) => (
          <button type="button" key={o.key} aria-pressed={preference === o.key} onClick={() => quality.setPreference(o.key)}>
            {o.label}
          </button>
        ))}
      </div>
      {preference === 'auto' && active && (
        <span className="muted quality-active" aria-live="polite">Using {TIER_LABEL[active]}</span>
      )}
    </div>
  );
}
