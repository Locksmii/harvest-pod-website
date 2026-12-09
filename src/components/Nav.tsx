import { Brand } from './LogoMark';

const LINKS = [
  { href: '#system', label: 'The system' },
  { href: '#about', label: 'About' },
  { href: '#dashboard', label: 'Monitoring' },
  { href: '#impact', label: 'Impact' },
  { href: '#projects', label: 'Projects' },
];

/** Scroll states, the active link and the mobile menu are handled in lib/site.ts. */
export function Nav() {
  return (
    <header className="nav">
      <a className="brand" href="#top" aria-label="Harvest Pod home">
        <Brand tone="auto" />
        {/* the link's aria-label already names it, so screen readers skip the visible wordmark */}
        <span className="wordmark" aria-hidden="true">Harvest Pod</span>
      </a>
      <nav className="nav-links" aria-label="Main">
        {LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
        <a className="nav-cta-mobile" href="#partner">Partner with us</a>
      </nav>
      <a className="btn btn-small magnetic nav-cta" href="#partner">Partner with us</a>
      <button className="nav-toggle" aria-label="Menu" aria-expanded="false"><span></span><span></span></button>
    </header>
  );
}
