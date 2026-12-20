# Leaf Lab · v0.2

D-01 and the frontend portion of T-01 cover the responsive shell. The web app uses React, TypeScript,
Vite, Tailwind CSS, and CSS transitions.

## Run locally

Use Node.js 22.12 or newer. From the repository root:

```bash
cd web
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Use `npm run build` to type-check and build the
static files, then `npm run preview` to serve that build locally.

## What is in this milestone

- Home and Detect offer an in-browser photo preview with replace and remove controls. The preview
  uses a temporary object URL, which is released when the image is replaced, removed, or left.
- Detect, Disease Library, and Research are in the main navigation. About, FAQ, Support, and Privacy
  are in the footer and mobile menu. The library includes six representative crop routes.
- System, Light, and Dark themes apply before React runs and persist through the browser's local storage.
  Keyboard navigation, visible focus, and reduced-motion styles cover the shell.
- `leaf-example.webp` is original generated artwork for the photo-framing example. It is decorative
  evidence of framing only. It has no disease label, review claim, or use in the classifier checks.

## Verification

```bash
npx playwright install chromium
npm test
```

An existing Chromium binary can be provided through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. Tests cover direct
routes, theme persistence and the first-paint preference, keyboard navigation and dialog focus,
the local photo preview, reduced motion, responsive grids at 320, 768, and 1440 CSS pixels,
and automated axe checks in both themes. The v0.1 source and model check runs separately from the
repository root with `python scripts/verify_baseline.py`.

The Linux v0.2 check used Node.js 24.24.0 and headless Chromium 158. The production build and all
11 Playwright tests passed. The built Home rendered at 1440 px in Light and 390 px in Dark with the
example image loaded and no browser errors.

The v0.2 shell leaves inference, result states, reviewed care guides, and Cloud Run release
checks to their SRS milestones. The full Q-04 manual screen-reader, cross-browser, and browser-zoom
matrix remains a release check.
