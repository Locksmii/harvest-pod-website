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
| `src/assets/` | Studio lighting (HDRI) and floor textures, CC0 from [Poly Haven](https://polyhaven.com): "Studio Small 09" and "Concrete Floor 01" |
| `src/lib/site.ts` | Smooth scroll, scroll animations, reveals, counters, cursor, nav |
| `src/lib/sensors.ts` | The dashboard's simulated sensor data |
| `src/lib/chart.ts` | SVG line chart with crosshair tooltip and keyboard support |
| `src/style.css` | All styling. Colours are CSS variables at the top, taken from the logo: cream `#fef8ec`, forest `#183908`, leaf `#366c0f`, gold `#c39b3e`, plus a vermillion accent (`--vermillion` `#e34234`, `--hot` `#d13a2c` for buttons and small text) for buttons, section labels, progress and highlights. The site is white (`:root`), with a dark forest theme only for the dashboard panel and the footer (`.dash, .footer`). The 3D scene's white backdrop is `BG` in `src/lib/scene.ts`. |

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
