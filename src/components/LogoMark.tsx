import logoUrl from '../assets/logo-seal.png';
import logoLightUrl from '../assets/logo-seal-light.png';

/**
 * The Harvest Pod main logo (the round seal), cut from the brand artwork.
 * tone="color" is the original forest green, leaf green and gold, for light backgrounds.
 * tone="light" has cream lettering, for dark backgrounds such as the footer.
 */
export function Brand({ tone = 'color' }: { tone?: 'color' | 'light' }) {
  return (
    <img
      className="brand-logo"
      src={tone === 'light' ? logoLightUrl : logoUrl}
      alt="Harvest Pod"
      width={288}
      height={288}
      decoding="async"
    />
  );
}
