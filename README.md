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
| `src/assets/` | Studio lighting (HDRI) and floor textures, CC0 from [Poly Haven](https://polyhaven.com): "Studio Small 09" and "Concrete Floor 01". The logo: the round main seal, `logo-seal.png` (colour, nav) and `logo-seal-light.png` (cream lettering, footer), cut from the brand artwork with transparent backgrounds. Replace them with exports from the original vector logo when available |
| `src/components/LogoMark.tsx` | The `Brand` logo component used in the nav (`tone="color"`) and the footer (`tone="light"`) |
| `src/lib/site.ts` | Smooth scroll, scroll animations, reveals, counters, cursor, nav |
| `src/lib/sensors.ts` | The dashboard's simulated sensor data |
| `src/lib/chart.ts` | SVG line chart with crosshair tooltip and keyboard support |
| `src/style.css` | All styling. Colours are CSS variables at the top (see [Colour scheme](#colour-scheme)) |

## Colour scheme

The palette comes from the Harvest Pod logo, with vermillion added as a lively accent. All colours are CSS variables at the top of `src/style.css`.

| Colour | Hex | Variable | Where it is used |
|---|---|---|---|
| White | `#ffffff` | `--bg` | Page background |
| Forest green | `#183908` | `--forest`, `--text` | Headings and body text (the logo lettering) |
| Leaf green | `#366c0f` | `--leaf-green`, `--accent` | Links, tags, chips, check marks (the logo leaves) |
| Gold | `#c39b3e` | `--gold`, `--accent-2` | Logo drop, floor rings in the 3D scene, details (the logo drop) |
| Cream | `#fef8ec` | `--cream` | Text on dark green; the paper colour of the logo |
| Vermillion | `#e34234` | `--vermillion` | Background glows, progress bar, decorative highlights |
| Deep vermillion | `#d13a2c` | `--hot` | Buttons, section labels, focus outlines (slightly deeper so white text and small labels stay readable) |

**Themes.** The site is white with forest green text (`:root`). The monitoring dashboard panel and the footer use a dark forest theme (`.dash, .footer`): background `#0b1706`, cream text, gold `#d9b55c` accents.

**Background glows.** White fades into soft vermillion glows: a slowly drifting layer over the hero and 3D story (`body::after`) and two glows in each content section (`.section`). Strength is the alpha value, for example `rgb(var(--glow-rgb) / 0.3)`; raise or lower it to change how strong the glows are.

**3D scene.** The backdrop is white (`BG` in `src/lib/scene.ts`), the floor rings are polished gold, and the floating water drop and the tank water are light blue. The drop's tint is set in its material (`attenuationColor`, `attenuationDistance`). Very saturated blues turn purple in the scene's tone mapping, so keep it light.

**Charts.** The dashboard's chart line colours (`src/lib/sensors.ts`) are separate from the brand palette so the three series stay easy to tell apart.

To try a different accent colour, change `--vermillion`, `--glow-rgb`, `--hot` and `--hot-rgb`.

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
