# Leaf Lab · v0.7

React, TypeScript, Vite, and Tailwind provide the responsive shell and photo workflow.
The Detect section offers a local preview, file and camera controls, and a labeled illustrated sample.
A completed local scan shows your photo in the framing panel. Removing or replacing the photo
restores the example.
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

Open [the disease library](http://localhost:5173/#disease-library) in the development server.
The 51 entries and their stable IDs are pinned to the shipped model. Search accepts crop names,
condition names, and aliases recorded in the [shared catalog](catalog-v0.4.json). Entries open
in dialogs with shareable URLs. Older entry links redirect to their matching dialogs.

The development server shows seven labeled care guide previews with licensed Wikimedia Commons or PlantVillage photos. Each record includes the source region and check date, plus image provenance, credit,
and license. A standard build excludes draft care text and its photos. For a private built preview,
set `VITE_LEAF_LAB_GUIDE_PREVIEW=1` before building. Use that setting only for review builds.

An agronomic reviewer records their name and approval date before the maintainer marks a guide
`published`. Review the wording, regional relevance, class mapping, and photo attribution with the
reviewer. The legacy image reuse manifest remains the record for pending legacy asset approvals.

The library also credits 31 reference pictures from the author-maintained PlantVillage archive
under CC BY-SA 3.0. See the
[dataset and original license statement](https://arxiv.org/abs/1511.08060).

## Research and help

Research links to the IEEE publication and explains the local model’s evidence and evaluation limits.
About lists project roles. FAQ and Privacy cover local setup and photo handling. Contact Us
links to the public GitHub issue tracker. All sections are available from the same page.

## Verification

```bash
npm run build
npx playwright install chromium
npm test
```

An existing Chromium binary can be provided through `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.
The suite covers section links and themes, keyboard access, reduced motion, reflow at 320, 768,
and 1440 CSS pixels, and automated axe checks in both themes. The prediction tests cover the
sample, camera control, crop mismatch, retries, stale responses, and the possible-match result.

The project section checks cover the publisher and support destinations, the FAQ navigation,
and reflow and accessibility in both themes.

Manual screen-reader, actual mobile camera, cross-browser, and browser-zoom tests remain in
the release matrix.
