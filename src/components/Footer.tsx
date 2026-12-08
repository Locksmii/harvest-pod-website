import { Brand } from './LogoMark';
import { QualityControl } from './QualityControl';

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <a className="brand" href="#top">
          <Brand tone="light" />
        </a>
        <p className="muted">Fresh food, grown in water.</p>
        <QualityControl />
        <p className="muted">© {new Date().getFullYear()} Harvest Pod. All rights reserved.</p>
      </div>
    </footer>
  );
}
