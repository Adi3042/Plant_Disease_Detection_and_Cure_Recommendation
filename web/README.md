# Leaf Lab · v0.3

React, TypeScript, Vite, and Tailwind provide the responsive shell and photo workflow.
Home and Detect offer a local preview, file and camera controls, and a clearly labeled illustrated sample.
Real analysis uses the [loopback FastAPI service](../api/README.md) and requires its local opt-in.

## Run the frontend

Use Node.js 22.12 or newer. From the repository root:

```bash
cd web
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). See the API instructions to test a real photo
with the pinned classifier. Use `npm run build` for the production build and `npm run preview`
to inspect it locally. Both servers proxy `/api` to the local service on port 8000.

## Verification

```bash
npm run build
npx playwright install chromium
npm test
```

An existing Chromium binary can be provided through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.
The suite covers shell routes and themes, keyboard access, reduced motion, reflow at 320, 768,
and 1440 CSS pixels, and automated axe checks in both themes. The prediction tests cover the
sample, camera control, crop mismatch, retries, stale responses, and the possible-match result.

On Linux with Node.js 24.24.0 and headless Chromium 158, the production build and 23 browser
tests passed. A built-browser smoke test also exercised the real FastAPI and LiteRT path for a
healthy match and crop mismatch. The illustrated sample rendered at 390 px in Dark mode.

Manual screen-reader, actual mobile camera, cross-browser, and browser-zoom tests remain in
the release matrix. Reviewed disease guides follow in v0.4.
