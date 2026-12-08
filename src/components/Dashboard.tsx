/**
 * Smart monitoring dashboard: a simulated live sensor feed (see lib/sensors.ts).
 * The UI labels it as demo data.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LineChart } from './LineChart';
import type { ChartData } from '../lib/chart';
import {
  CYCLE, DAY_NOW, PER_DAY, SENSORS, SPARK, STATUS_LABEL,
  buildHistory, clock, fmt, nextReading, statusOf,
  type ControlKey, type Controls, type Sensor, type Status,
} from '../lib/sensors';

type RangeKey = '7' | '30' | 'all';

interface Alert {
  id: number;
  level: Status;
  text: string;
  time: string;
}

const STATUS_ICON: Record<Status, ReactNode> = {
  good: <path d="M3 8.5l3 3 7-7" />,
  warning: <><path d="M8 2.5l6 11H2z" /><path d="M8 7v3" /></>,
  critical: <path d="M4 4l8 8M12 4l-8 8" />,
};

const RANGES: { key: RangeKey; label: string }[] = [
  { key: '7', label: '7 days' },
  { key: '30', label: '30 days' },
  { key: 'all', label: 'Full cycle' },
];

const CONTROLS: { key: ControlKey; label: string }[] = [
  { key: 'pump', label: 'Circulation pump' },
  { key: 'lights', label: 'Grow lights' },
  { key: 'dosing', label: 'Auto-dosing' },
];

// [message when switched on, message when switched off]
const CONTROL_MSGS: Record<ControlKey, [string, string]> = {
  pump: ['Circulation pump restarted', 'Circulation pump switched off: oxygen will drop'],
  lights: ['Grow lights switched on', 'Grow lights switched off'],
  dosing: ['Auto-dosing resumed', 'Auto-dosing paused: nutrients will drift'],
};

// Newest first.
const INITIAL_ALERTS: Alert[] = [
  { id: 2, level: 'good', text: 'Nutrient dose completed · 40 mL A + B', time: '08:12' },
  { id: 1, level: 'good', text: 'Grow lights on · 18-hour schedule', time: '06:00' },
  { id: 0, level: 'warning', text: 'Water temp briefly reached 24.3 °C', time: 'Yesterday' },
];

const MAX_ALERTS = 6;

const windowSize = (range: RangeKey, perDay: number) => (range === 'all' ? Infinity : Number(range) * perDay);
const lastN = <T,>(arr: T[], n: number) => (n === Infinity ? arr.slice() : arr.slice(-n));

const StatusIcon = ({ level }: { level: Status }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">{STATUS_ICON[level]}</svg>
);

function SensorTile({ sensor: s, data, current }: { sensor: Sensor; data: ChartData; current: number }) {
  const st = statusOf(s, current);
  return (
    <article className="tile">
      <div className="tile-head">
        <span className="tile-label">{s.label}</span>
        <span className={`status status--${st}`}>
          <StatusIcon level={st} />
          <span className="status-text">{STATUS_LABEL[st]}</span>
        </span>
      </div>
      <div className="tile-value"><span className="v">{fmt(s, current)}</span><span className="u">{s.unit}</span></div>
      <div className="tile-range">{`Target ${fmt(s, s.target[0])}–${fmt(s, s.target[1])}`}</div>
      <LineChart
        className="spark"
        data={data}
        options={{
          compact: true, height: 54, ariaLabel: `${s.label} trend`,
          format: (v) => `${fmt(s, v)} ${s.unit}`.trim(),
        }}
      />
    </article>
  );
}

export function Dashboard() {
  const rootRef = useRef<HTMLElement>(null);
  // The history is one mutable object: live readings are pushed into it and
  // `version` is bumped so React re-renders with the new values.
  const [history] = useState(buildHistory);
  const [version, setVersion] = useState(0);
  const [range, setRange] = useState<RangeKey>('7');           // the pressed button
  const [shownRange, setShownRange] = useState<RangeKey>('7'); // what the charts show
  const [loading, setLoading] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [controls, setControls] = useState<Controls>({ pump: true, lights: true, dosing: true });
  const controlsRef = useRef(controls);
  const [alerts, setAlerts] = useState<Alert[]>(INITIAL_ALERTS);
  const [liveTime, setLiveTime] = useState('Updated just now');
  const nextAlertId = useRef(INITIAL_ALERTS.length);
  const rangeTimer = useRef<number | undefined>(undefined);

  /* ---------- activity log ---------- */
  const log = useCallback((level: Status, text: string, time = clock()) => {
    const alert = { id: nextAlertId.current++, level, text, time };
    setAlerts((prev) => [alert, ...prev].slice(0, MAX_ALERTS));
  }, []);

  /* ---------- live feed ---------- */
  const tick = useCallback(() => {
    const time = clock();
    for (const s of SENSORS) {
      const h = history.sensors[s.key];
      const v = +nextReading(s, h.values[h.values.length - 1], controlsRef.current).toFixed(s.dec);
      h.values.push(v);
      h.labels.push(`Live · ${time}`);
      if (h.values.length > 1200) { h.values.shift(); h.labels.shift(); }
      const st = statusOf(s, v);
      if (st !== h.status) {
        if (st === 'good') log('good', `${s.label} back in range (${fmt(s, v)} ${s.unit})`.replace(' )', ')'));
        else log(st, `${s.label} ${v < s.target[0] ? 'low' : 'high'}: ${fmt(s, v)} ${s.unit}`.trim());
        h.status = st;
      }
    }
    setLiveTime(`Updated ${time}`);
    setVersion((n) => n + 1);
  }, [history, log]);

  // Only run the feed while the dashboard is on screen.
  useEffect(() => {
    let timer: number | null = null;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !timer) timer = window.setInterval(tick, 2000);
      if (!entry.isIntersecting && timer) { clearInterval(timer); timer = null; }
    });
    io.observe(rootRef.current!);
    return () => {
      io.disconnect();
      if (timer) clearInterval(timer);
    };
  }, [tick]);

  useEffect(() => () => clearTimeout(rangeTimer.current), []);

  /* ---------- controls ---------- */
  function toggleControl(k: ControlKey) {
    const next = { ...controlsRef.current, [k]: !controlsRef.current[k] };
    controlsRef.current = next;
    setControls(next);
    log(next[k] ? 'good' : 'warning', CONTROL_MSGS[k][next[k] ? 0 : 1]);
    tick();
  }

  /* ---------- range filter (scopes everything below it) ---------- */
  function chooseRange(key: RangeKey) {
    setRange(key);
    setLoading(true);
    clearTimeout(rangeTimer.current);
    rangeTimer.current = window.setTimeout(() => {
      setShownRange(key);
      setLoading(false);
    }, 220);
  }

  /* ---------- chart data ---------- */
  const sensorViews = useMemo(() => {
    const n = windowSize(shownRange, PER_DAY);
    return SENSORS.map((s) => {
      const h = history.sensors[s.key];
      const data: ChartData = { labels: lastN(h.labels, n), series: [{ name: s.label, color: SPARK, values: lastN(h.values, n) }] };
      return { s, data, current: h.values[h.values.length - 1] };
    });
    // `version` changes whenever new readings are pushed into `history`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, shownRange, version]);

  const growthData = useMemo<ChartData>(() => {
    const n = windowSize(shownRange, 1);
    return {
      labels: lastN(history.growthLabels, n),
      series: history.growth.map((c) => ({ name: c.name, color: c.color, values: lastN(c.values, n) })),
    };
  }, [history, shownRange]);

  return (
    <section className="section dash-section" id="dashboard" ref={rootRef}>
      <div className="glow-orb" data-speed="0.4" aria-hidden="true"></div>
      <div className="container">
        <header className="section-head">
          <p className="eyebrow" data-reveal>Smart monitoring</p>
          <h2 data-reveal>Your farm, live in your pocket.</h2>
          <p data-reveal>Every Harvest Pod streams its vital signs around the clock. Try it: switch off the pump and watch the system react.</p>
        </header>

        <div className="dash" data-reveal>
          <div className="dash-top">
            <div className="range" role="group" aria-label="Time range">
              {RANGES.map((r) => (
                <button type="button" key={r.key} aria-pressed={range === r.key} onClick={() => chooseRange(r.key)}>{r.label}</button>
              ))}
            </div>
            <div className="dash-meta">
              <span className="live"><span className="live-dot"></span>Pod A · Live</span>
              <span className="demo-badge">Demo · simulated sensor data</span>
              <span className="muted">{liveTime}</span>
            </div>
          </div>

          <div className={`dash-body${loading ? ' is-loading' : ''}`}>
            <div className="tiles">
              {sensorViews.map((v) => <SensorTile key={v.s.key} sensor={v.s} data={v.data} current={v.current} />)}
            </div>

            <div className="dash-grid">
              <div className="card chart-card">
                <div className="card-head">
                  <div>
                    <h3>Plant height by crop</h3>
                    <p className="sub">Daily average, cm · simulated</p>
                  </div>
                  <button type="button" className="btn-text" aria-expanded={tableOpen} aria-controls="growthTable" onClick={() => setTableOpen((o) => !o)}>
                    {tableOpen ? 'Hide table' : 'Table view'}
                  </button>
                </div>
                <div className="legend">
                  {history.growth.map((c) => (
                    <span className="legend-item" key={c.name}><i style={{ background: c.color }}></i><span>{c.name}</span></span>
                  ))}
                </div>
                <LineChart
                  data={growthData}
                  options={{
                    height: 280, yMin: 0, ariaLabel: 'Plant height by crop over the selected range',
                    format: (v) => `${v.toFixed(1)} cm`, tickFormat: (v) => `${v}`,
                  }}
                />
                <div className="table-wrap" id="growthTable" hidden={!tableOpen}>
                  <table>
                    <thead>
                      <tr>
                        <th>Day</th>
                        {history.growth.map((c) => <th key={c.name}>{`${c.name} (cm)`}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {growthData.labels.map((l, i) => (
                        <tr key={l}>
                          <td>{l}</td>
                          {growthData.series.map((s) => <td key={s.name}>{s.values[i].toFixed(1)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="dash-side">
                <div className="card harvest-card">
                  <p className="sub">Next harvest · Lettuce</p>
                  <p className="hero-figure"><span>{40 - DAY_NOW}</span> <small>days</small></p>
                  <div className="cycle">
                    <div className="cycle-bar"><span style={{ width: `${(DAY_NOW / CYCLE) * 100}%` }}></span></div>
                    <span className="muted">{`Day ${DAY_NOW} of ${CYCLE}`}</span>
                  </div>
                </div>
                <div className="card controls-card">
                  <h3>System controls</h3>
                  {CONTROLS.map((c) => (
                    <div className="control" key={c.key}>
                      <span>{c.label}</span>
                      <button type="button" role="switch" aria-checked={controls[c.key]} aria-label={c.label} onClick={() => toggleControl(c.key)}><i></i></button>
                    </div>
                  ))}
                </div>
                <div className="card alerts-card">
                  <h3>Activity</h3>
                  <ul className="alerts" aria-live="polite">
                    {alerts.map((a) => (
                      <li className={`alert alert--${a.level}`} key={a.id}>
                        <StatusIcon level={a.level} />
                        <div><p>{a.text}</p><time>{`${STATUS_LABEL[a.level]} · ${a.time}`}</time></div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
