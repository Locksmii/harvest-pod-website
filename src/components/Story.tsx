const STEPS = [
  {
    title: 'It starts with a single drop',
    text: 'A food-grade glass reservoir holds the nutrient solution. It is the heart of every Harvest Pod: every plant drinks from here.',
    chips: ['Water reservoir', 'Food-safe materials'],
    rail: 'Reservoir',
  },
  {
    title: 'Water that never stands still',
    text: 'A low-energy pump circulates water through the system while air stones flood it with oxygen, so roots can breathe and grow fast.',
    chips: ['Continuous circulation', 'Oxygen-rich water'],
    rail: 'Circulation',
  },
  {
    title: 'Exactly what plants need',
    text: 'Automated dosing adds a balanced mineral mix. Sensors keep pH and nutrient strength in the ideal range, so nothing is wasted.',
    chips: ['Auto-dosing', 'pH & EC control'],
    rail: 'Nutrients',
  },
  {
    title: 'From seedling to harvest',
    text: 'Under full-spectrum LED grow lights, leafy greens and herbs grow faster and cleaner than in soil, all year round.',
    chips: ['Full-spectrum LED', 'Pesticide-free'],
    rail: 'Growth',
  },
  {
    title: 'See what soil hides',
    text: 'Suspended in oxygenated water, roots grow long, white and healthy. This is hydroponics, made visible.',
    chips: ['Healthy root zone', 'Zero soil'],
    rail: 'Roots',
  },
];

/** The 3D system assembles as you scroll; the active step is set in lib/site.ts. */
export function Story() {
  return (
    <section className="story" id="system" aria-label="How a Harvest Pod works">
      <div className="story-sticky">
        <div className="story-panel">
          <p className="eyebrow">How it works</p>
          <div className="story-count"><span className="story-num">01</span><span className="story-total">/05</span></div>
          <div className="story-steps">
            {STEPS.map((s, i) => (
              <article className="step" data-step={i} key={s.title}>
                <h2>{s.title}</h2>
                <p>{s.text}</p>
                <ul className="chips">{s.chips.map((c) => <li key={c}>{c}</li>)}</ul>
              </article>
            ))}
          </div>
        </div>
        <nav className="story-rail" aria-label="System stages">
          <div className="rail-line"><div className="rail-fill"></div></div>
          {STEPS.map((s) => (
            <button className="rail-btn" type="button" key={s.rail}><i></i><span>{s.rail}</span></button>
          ))}
        </nav>
      </div>
    </section>
  );
}
