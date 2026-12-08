import { useState, type FormEvent } from 'react';

const TIERS = [
  {
    title: 'Schools & NGOs',
    text: 'Bring hands-on food science and nutrition to your community.',
    perks: ['Subsidised pod installation', 'Curriculum & training', 'Remote monitoring included'],
  },
  {
    title: 'Businesses & Restaurants',
    text: 'Hyper-local, pesticide-free produce grown on your premises.',
    perks: ['Custom system design', 'Maintenance plans', 'Live dashboard access'],
    featured: true,
  },
  {
    title: 'Investors & Corporates',
    text: 'Fund measurable impact on food security and water use.',
    perks: ['Sponsored community pods', 'Impact reporting', 'Co-branded projects'],
  },
];

const INTERESTS = ['Schools & NGOs', 'Businesses & Restaurants', 'Investors & Corporates', 'Something else'];

export function Partner() {
  const [sent, setSent] = useState(false);
  const [status, setStatus] = useState('');

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity()) return;
    // TODO: send to your backend / Formspree / email service here.
    setSent(true);
    // Until the form is connected, say honestly that nothing was sent.
    setStatus("Demo mode: this form isn't connected to an inbox yet, so nothing was sent.");
    form.reset();
  }

  return (
    <section className="section partner" id="partner">
      <div className="container">
        <header className="section-head">
          <p className="eyebrow" data-reveal>Partnership opportunities</p>
          <h2 data-reveal>Let's grow something together.</h2>
        </header>
        <div className="tier-grid">
          {TIERS.map((t) => (
            <article className={`tier${t.featured ? ' tier--featured' : ''}`} data-reveal key={t.title}>
              {t.featured && <span className="badge">Most popular</span>}
              <h3>{t.title}</h3>
              <p>{t.text}</p>
              <ul>{t.perks.map((p) => <li key={p}>{p}</li>)}</ul>
            </article>
          ))}
        </div>

        <form className={`contact${sent ? ' is-sent' : ''}`} data-reveal noValidate onSubmit={handleSubmit}>
          <div className="contact-intro">
            <h3>Start a conversation</h3>
            <p>Tell us about your space and goals. We'll come back with ideas, a system design and a quote.</p>
          </div>
          <div className="fields">
            <label>Name<input name="name" required autoComplete="name" /></label>
            <label>Email<input name="email" type="email" required autoComplete="email" /></label>
            <label>Organisation<input name="org" autoComplete="organization" /></label>
            <label>I'm interested in
              <select name="interest">
                {INTERESTS.map((i) => <option key={i}>{i}</option>)}
              </select>
            </label>
            <label className="full">Message<textarea name="message" rows={4}></textarea></label>
            <div className="full form-actions">
              <button className="btn magnetic" type="submit">Send enquiry <span aria-hidden="true">→</span></button>
              <p className="form-status" role="status">{status}</p>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
