// TODO: replace these figures with Harvest Pod's verified numbers before launch.
const STATS = [
  { count: 90, suffix: '%', label: 'less water than conventional soil farming', bar: 90 },
  { count: 24, suffix: '', label: 'pods installed across schools, farms and businesses' },
  { count: 6500, suffix: 'kg', label: 'of fresh produce harvested' },
  { count: 1800, suffix: '+', label: 'people with year-round access to fresh greens' },
];

/** The numbers count up when scrolled into view (lib/site.ts). */
export function Impact() {
  return (
    <section className="section impact" id="impact">
      <div className="container">
        <header className="section-head">
          <p className="eyebrow" data-reveal>Impact</p>
          <h2 data-reveal>Small pods. Big difference.</h2>
        </header>
        <div className="impact-grid">
          {STATS.map((s) => (
            <article className="stat" data-reveal key={s.label}>
              <p className="stat-num"><span data-count={s.count}>0</span>{s.suffix && <small>{s.suffix}</small>}</p>
              <p className="stat-label">{s.label}</p>
              {s.bar != null && <div className="impact-bar"><span style={{ width: `${s.bar}%` }}></span></div>}
            </article>
          ))}
        </div>
        <p className="footnote" data-reveal>Sample figures shown. Replace with verified Harvest Pod data before launch.</p>
      </div>
    </section>
  );
}
