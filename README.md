# Lettered — Next.js site

The Lettered ring configurator as a Next.js 16 (App Router, TypeScript) website. The configurator is the **only** feature: one page, `/`.

The engine is **not rewritten**. `engine/` is the original project (`src.html`, `mod/m1_util.js`, `mod/m7_struct.js`, `fonts/`, `build.py`, `HANDOFF.md`, tools). The street-scene zoom-out and the export cutscene were removed from it on 2026-12-01; the studio view and STL export are unchanged (`engine/HANDOFF.md` §14). At build time `scripts/build-engine.mjs` assembles it exactly the way `engine/build.py` does, then splits it into three pieces:

| Generated file | What it is |
|---|---|
| `public/engine/lettered.js` | the engine script, byte-identical to the inline `<script>` of the standalone `engine/index.html` |
| `generated/lettered.css` | the page CSS from `src.html` (imported in `app/layout.tsx`) |
| `generated/shell.ts` | the page markup and `<title>` from `src.html` (rendered by `app/page.tsx`) |

`app/page.tsx` renders that markup untouched (React never manages anything inside it) and loads the engine with `next/script` once the page is interactive. The engine then owns its DOM exactly as it did in the single-file page. The build prints the sha256 of the assembled page; it equals that of the standalone `engine/index.html` that `python3 engine/build.py` writes.

## Commands

```bash
npm install
npm run dev            # http://localhost:3000  (rebuilds the engine pieces first)
npm run build          # production build (what Vercel runs)
npm start              # serve the production build
npm run build:static   # static export in out/ with relative asset paths (any static host, any sub-folder)
npm run build:artifact # out/ repackaged into artifact/ for hosts that reserve "_" paths (Claude artifacts)
npm run engine:watch   # regenerate the engine pieces whenever engine/ changes (reload the browser after)
```

Node ≥ 20.9.

## Editing the configurator

Edit `engine/src.html` and `engine/mod/*.js` only (see `engine/HANDOFF.md`, especially the two hand-synced copies of the ring SDF in §5.2). Never edit `generated/` or `public/engine/lettered.js`; both are git-ignored and rebuilt before every `dev`/`build`. `python3 engine/build.py` still produces the standalone single-file page.

## Hosting

- **Live preview (current):** the static export is published as a private Claude artifact, "Lettered — rings built from the letters themselves", slug `0287cf2e-29d3-4678-88ce-c4956fbc21ed`. It declares the `downloads` capability, so Export STL can save files inside the viewer (there the engine wraps the STL in a .zip; see HANDOFF §7.3). To update it, run `npm run build:artifact` and republish every file in `artifact/`, with paths relative to that folder.
- **Vercel:** import the repository; the defaults work (`npm run build`). No environment variables are needed.
- **Any static host:** `npm run build:static` and upload `out/`.

Everything runs in the visitor's browser (WebGL2; `EXT_color_buffer_float` strongly preferred). There is no server code yet; the shop described in HANDOFF §15.1 is not built.
