# Harvest Pod website

An interactive, scroll-driven 3D website for Harvest Pod's smart hydroponic systems, built with React and TypeScript.

## Run it

```bash
npm install        # first time only
npm run dev        # local dev server with hot reload (opens the browser)
npm run typecheck  # check the TypeScript without building
npm run build      # type-check, then production build into dist/
npm run preview    # serve the production build
```

The `dist/` folder is a static site: upload it to Netlify, Vercel, GitHub Pages, cPanel hosting or any web server.

## Tools used

| Tool | What it does here |
|---|---|
| [React](https://react.dev) | Page structure as components; the monitoring dashboard's live state |
| [TypeScript](https://www.typescriptlang.org) | Type checking for all source code |
| [Three.js](https://threejs.org) | The procedural 3D hydroponic system: tank, water, pump, pipes, dosing bottles, grow light, plants and roots |
| [GSAP + ScrollTrigger](https://gsap.com) | Scroll-linked animation, text reveals, counters, magnetic buttons and tilt cards |
| [Lenis](https://lenis.darkroom.engineering) | Smooth scrolling, synced with ScrollTrigger |
| [Vite](https://vite.dev) | Dev server and bundler |
| Fontsource (Inter, Space Grotesk) | Self-hosted fonts, no external requests |

## Where things live

| File | Contents |
|---|---|
| `index.html` | Page `<head>` (title, description) and the loading screen |
| `src/main.tsx` | Entry point: fonts, styles, mounts the React app |
| `src/App.tsx` | Puts the page sections together and starts the scroll/3D layer |
| `src/components/` | One component per section: `Nav`, `Hero`, `Story`, `About`, `Dashboard`, `Impact`, `Projects`, `Partner`, `Footer` |
| `src/components/Dashboard.tsx` | The monitoring dashboard (React state: readings, controls, activity log, range, table) |
| `src/components/LineChart.tsx` | React wrapper for the SVG line chart |
| `src/components/QualityControl.tsx` | The footer's 3D quality switch (Auto / High / Medium / Low) |
| `src/lib/scene.ts` | The 3D scene. Each of the 5 build stages is labelled in `update()`; camera angles are in `CAM_KEYS` |
| `src/lib/sceneTextures.ts` | Textures drawn in code: leaf veins, net-cup slots, LED board, bottle labels, brushed metal, glass smudges, water caustics |
| `src/assets/` | Studio lighting (HDRI) and floor textures, CC0 from [Poly Haven](https://polyhaven.com): "Studio Small 09" and "Concrete Floor 01". The logo: the round main seal, `logo-seal.png` (forest-green lettering, for light backgrounds) and `logo-seal-light.png` (cream lettering, for dark backgrounds), cut from the brand artwork with transparent backgrounds. Replace them with exports from the original vector logo when available |
| `public/` | Favicons made from the round seal on its cream paper: `favicon.ico` (16, 32, 48 px browser tabs), `favicon-192.png` (Android) and `apple-touch-icon.png` (iPhone home screen) |
| `src/components/LogoMark.tsx` | The `Brand` logo component. The nav uses `tone="auto"` (the colour seal in light mode, the cream one in dark mode); the footer, always dark, uses `tone="light"` |
| `src/lib/theme.ts` | Follows the system light/dark setting and tells the 3D scene when it changes |
| `src/lib/site.ts` | Smooth scroll, scroll animations, reveals, counters, cursor, nav |
| `src/lib/sensors.ts` | The dashboard's simulated sensor data |
| `src/lib/chart.ts` | SVG line chart with crosshair tooltip and keyboard support |
| `src/style.css` | All styling. Colours are CSS variables at the top (see [Colour scheme](#colour-scheme)) |

## Colour scheme

The site follows the system light/dark setting: white in light mode, forest green in dark mode. It switches live if the setting changes while the page is open. The palette comes from the Harvest Pod logo, with vermillion added as a lively accent. All colours are CSS variables at the top of `src/style.css`.

**How the switch works.** A small script at the top of `index.html` adds the `dark` class to `<html>` when the system is in dark mode, before the page is first drawn, so the wrong theme never flashes. The styles key off that class (`:root` is the light theme, `html.dark` the dark one), and `src/lib/theme.ts` tells the 3D scene, which has a matching look for each theme (`setTheme` in `src/lib/scene.ts`).

| Colour | Light mode | Dark mode | Variable | Where it is used |
|---|---|---|---|---|
| Page | `#ffffff` | `#16300e` | `--bg` | Page background, and the 3D backdrop |
| Cards and panels | `#ffffff` | `#1f3d15` | `--surface` | Cards, panels, form fields |
| Text | `#183908` forest green | `#fef8ec` cream | `--text` | Headings and body text (the logo lettering and paper) |
| Accent | `#366c0f` leaf green | `#d9b55c` gold | `--accent` | Links, tags, chips, numbers |
| Second accent | `#c39b3e` gold | `#9cc95e` leaf green | `--accent-2` | Gradients, details |
| Buttons and labels | `#d13a2c` deep vermillion (white text) | `#f2674f` bright vermillion (dark text) | `--hot`, `--btn-bg` | Buttons, section labels, focus outlines. Deeper in light mode so white text and small labels stay readable |
| Glows | `#e34234` vermillion | the same | `--vermillion`, `--glow-rgb` | Background glows, progress bar |

The brand colours from the logo are also available as `--forest` `#183908`, `--leaf-green` `#366c0f`, `--gold` `#c39b3e` and `--cream` `#fef8ec`. The monitoring dashboard panel and the footer use the dark theme in both modes.

**Other details per theme.** Things such as the nav and menu backgrounds, the story panel, the check-mark icons and the project artwork backgrounds are variables too (`--nav-bg`, `--panel-bg`, `--tick`, `--art-1` to `--art-4` and others), set in the `:root` and `html.dark` blocks.

**Background glows.** The page colour fades into soft vermillion glows: a slowly drifting layer over the hero and 3D story (`body::after`) and two glows in each content section (`.section`). Their strength is set by `--glow-a1` to `--glow-a3`, `--glow-s1`, `--glow-s2` and `--glow-orb`, slightly weaker in dark mode because the glows show more strongly on dark green. Raise or lower them to change how strong the glows are.

**3D scene.** Light mode is a white studio with a light concrete floor and polished gold rings. Dark mode is forest green with glowing gold rings and a soft glow around bright parts (bloom). The backdrop values (`BG_LIGHT`, `BG_DARK` in `src/lib/scene.ts`) are far from the page colours on purpose: the filmic tone mapping only reaches white for very bright input and darkens very dark colours, so the values are tuned until the rendered backdrop matches the page. The water drop and tank water are light blue; the drop's tint differs per theme (see `setTheme`). Very saturated blues turn purple in the tone mapping, so keep them light.

**Charts.** The dashboard's chart line colours (`src/lib/sensors.ts`) are separate from the brand palette so the three series stay easy to tell apart.

To try a different accent colour, change `--vermillion`, `--glow-rgb`, `--hot`, `--hot-rgb` and `--btn-bg` in both theme blocks.

### 3D quality levels

The 3D scene has three quality levels, set in `TIERS` in `src/lib/scene.ts`:

| Level | What it does |
|---|---|
| High | Full screen resolution (up to 2×), anti-aliasing, sharp shadows, full-resolution refraction |
| Medium | Standard resolution (1×), shadows, half-resolution refraction |
| Low | Standard resolution, no shadows |

Visitors choose in the footer ("3D quality"). **Auto** (the default) starts at a level guessed from the device (Medium on phones and small screens, Low if the browser has no graphics card) and drops one level whenever the scene runs below about 35 frames per second (`SLOW_FRAME_MS` in `src/lib/scene.ts`). It never steps back up by itself, which avoids flickering between levels. A manual choice is saved in the browser (`localStorage`). The shared setting lives in `src/lib/quality.ts`.

### How React and the animations fit together

React renders the page. Once it is on screen, `initSite()` in `src/lib/site.ts` starts the 3D scene, smooth scrolling and GSAP animations, and returns a cleanup that undoes all of it. GSAP changes the elements it animates directly, so those sections are static components that React never re-renders. The dashboard and the partner form are the parts that use React state.

To add a new section, create a component in `src/components/` and add it to `App.tsx`. Give elements `data-reveal` to fade them in on scroll, and add the `magnetic` or `tilt` class for the hover effects.

## Before launch

- **Impact numbers** in `src/components/Impact.tsx` are placeholders. Replace them with verified figures, then remove the "Sample figures" note.
- **Projects** in `src/components/Projects.tsx` are sample case studies. Swap in real ones (photos can replace the gradient art in `.project-art`).
- **Dashboard data** is simulated. To connect real sensors, replace `buildHistory()` and `nextReading()` in `src/lib/sensors.ts` with your API or MQTT data.
- **Contact form** is front-end only. Connect it to a form service such as Formspree, or to your own backend, in `handleSubmit` in `src/components/Partner.tsx`.
