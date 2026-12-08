import { Fragment } from 'react';

const PILLARS = [
  { title: 'Our mission', text: 'Make local food production simple, affordable and water-wise with smart hydroponic systems anyone can run.' },
  { title: 'What we do', text: 'We design, install and remotely monitor growing systems, and train the people who run them every day.' },
  { title: 'Why it matters', text: 'Less water, no soil degradation, no pesticides and shorter supply chains mean healthier food and a healthier planet.' },
];

const CROPS = ['Lettuce', 'Basil', 'Spinach', 'Kale', 'Mint', 'Strawberries', 'Coriander', 'Tomatoes'];

const STATEMENT = 'We believe fresh, nutritious food should be grown close to the people who eat it: in schools, on rooftops, in restaurants and in communities, whatever the soil or the season.';

/** Splits text into one <span> per word so lib/site.ts can light them up as you scroll. */
function ScrubWords({ text, className }: { text: string; className?: string }) {
  const words = text.trim().split(/\s+/);
  return (
    <p className={className} data-scrub-words>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span>{w}</span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </p>
  );
}

export function About() {
  return (
    <section className="section about" id="about">
      <div className="container">
        <p className="eyebrow" data-reveal>Who we are</p>
        <ScrubWords className="statement" text={STATEMENT} />
        <div className="about-grid">
          {PILLARS.map((p, i) => (
            <article className="pillar" data-reveal key={p.title}>
              <span className="pillar-num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </article>
          ))}
        </div>
      </div>
      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...CROPS, ...CROPS].map((c, i) => <span key={i}>{c}</span>)}
        </div>
      </div>
    </section>
  );
}
