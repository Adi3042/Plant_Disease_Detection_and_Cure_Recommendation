# Leaf Lab · v0.4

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

## Disease library and care guide review

Open [the disease library](http://localhost:5173/disease-library) in the development server.
The 51 entries and their stable IDs are pinned to the shipped model. Search accepts crop names,
condition names, and aliases recorded in the [shared catalog](catalog-v0.4.json).

The development server shows four labeled care guide previews with licensed Wikimedia Commons
photos. Each record includes the source region and check date, plus image provenance, credit,
and license. A standard build excludes draft care text and its photos. For a private built preview,
set `VITE_LEAF_LAB_GUIDE_PREVIEW=1` before building. Use that setting only for review builds.

An agronomic reviewer records their name and approval date before the maintainer marks a guide
`published`. Review the wording, regional relevance, class mapping, and photo attribution with the
reviewer. The legacy image reuse manifest remains the record for pending legacy asset approvals.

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
the release matrix.
