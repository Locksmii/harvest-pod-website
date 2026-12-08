// Sample case studies: swap in real ones (photos can replace the gradient art in .project-art).
const PROJECTS = [
  { tag: 'Education · 6 pods', title: 'School nutrition gardens', text: "Classroom pods that teach science hands-on and put fresh greens on students' plates every week." },
  { tag: 'Commercial · 10 pods', title: 'Rooftop urban farm', text: 'An unused city rooftop turned into a high-yield farm supplying local grocers within hours of harvest.' },
  { tag: 'Hospitality · 4 pods', title: 'Restaurant herb walls', text: 'Living herb systems in the kitchen. Chefs pick basil and mint minutes before it reaches the plate.' },
  { tag: 'Community · 4 pods', title: 'Community food hub', text: 'A shared growing space run with local partners, training residents and supplying families year-round.' },
];

export function Projects() {
  return (
    <section className="section projects" id="projects">
      <div className="container">
        <header className="section-head">
          <p className="eyebrow" data-reveal>Project portfolio</p>
          <h2 data-reveal>Growing in places soil can't reach.</h2>
        </header>
        <div className="project-grid">
          {PROJECTS.map((p, i) => (
            <article className="project tilt" data-reveal key={p.title}>
              <div className={`project-art art-${i + 1}`} aria-hidden="true"><i></i><i></i><i></i></div>
              <div className="project-body">
                <p className="tag">{p.tag}</p>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
