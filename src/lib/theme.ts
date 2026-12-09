/**
 * Light and dark themes follow the system setting (prefers-color-scheme).
 *
 * A small script in index.html sets `html.dark` before the page is first drawn (so there is
 * no flash of the wrong theme) and keeps it in step when the setting changes; the styles in
 * style.css key off that class. This module tells JavaScript, such as the 3D scene.
 */
const query = window.matchMedia('(prefers-color-scheme: dark)');

export const isDark = () => query.matches;

/** Call `onChange` whenever the system switches between light and dark. Returns an unsubscribe function. */
export function watchTheme(onChange: (dark: boolean) => void) {
  const listener = (e: MediaQueryListEvent) => onChange(e.matches);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}
