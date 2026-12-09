import logoUrl from '../assets/logo-seal.png';
import logoLightUrl from '../assets/logo-seal-light.png';

type Tone = 'color' | 'light' | 'auto';

/**
 * The Harvest Pod main logo (the round seal), cut from the brand artwork.
 * tone="color" is the original forest green, leaf green and gold, for light backgrounds.
 * tone="light" has cream lettering, for dark backgrounds such as the footer.
 * tone="auto" follows the page theme: colour in light mode, cream in dark mode (both are
 * in the page; style.css shows the right one, so switching needs no JavaScript).
 */
export function Brand({ tone = 'color' }: { tone?: Tone }) {
  if (tone === 'auto') {
    return (
      <>
        <Seal src={logoUrl} className="brand-logo brand-logo--on-light" />
        <Seal src={logoLightUrl} className="brand-logo brand-logo--on-dark" hidden />
      </>
    );
  }
  return <Seal src={tone === 'light' ? logoLightUrl : logoUrl} className="brand-logo" />;
}

function Seal({ src, className, hidden = false }: { src: string; className: string; hidden?: boolean }) {
  return (
    <img
      className={className}
      src={src}
      // the hidden copy is skipped by screen readers so the name is announced once
      alt={hidden ? '' : 'Harvest Pod'}
      width={288}
      height={288}
      decoding="async"
    />
  );
}
