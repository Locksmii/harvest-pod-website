import type { ReactNode } from 'react';

const Word = ({ children }: { children: ReactNode }) => (
  <span className="word"><span>{children}</span></span>
);

export function Hero() {
  return (
    <section className="hero" id="top">
      <div className="hero-content">
        <p className="eyebrow" data-hero><span className="pulse"></span>Smart hydroponic systems</p>
        <h1>
          <Word>Fresh</Word> <Word>food,</Word><br />
          <Word>grown</Word> <Word>in</Word> <Word><em>water.</em></Word>
        </h1>
        <p className="lead" data-hero>Harvest Pod designs modular hydroponic systems that grow more food with up to 90% less water. No soil, no guesswork, harvests all year round.</p>
        <div className="hero-actions" data-hero>
          <a className="btn magnetic" href="#system">Watch it assemble <span aria-hidden="true">↓</span></a>
          <a className="btn btn-ghost magnetic" href="#dashboard">See live monitoring</a>
        </div>
        <ul className="hero-chips" data-hero>
          <li><b>90%</b> less water</li>
          <li><b>365</b> growing days</li>
          <li><b>0</b> soil or pesticides</li>
        </ul>
      </div>
      <div className="scroll-cue" data-hero><span className="mouse"><i></i></span>Scroll to build the system</div>
    </section>
  );
}
