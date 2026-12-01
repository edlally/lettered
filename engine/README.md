# Lettered — quick start (30 seconds)

**What it is:** a WebGL2 ring configurator where a visitor types a word and gets a ring *made of the letters themselves*, path-traced in a studio they can orbit and zoom, with a stress heat-map, automatic structural bars and a watertight castable STL export. Business context: the owner (bench jeweller) casts and finishes the rings; this is the design engine, the shop is not built yet. This folder is the `engine/` of the Next.js site in `..` (see `../README.md`). The street-scene zoom-out and the export cutscene were removed on 2026-12-01.

**Read `HANDOFF.md` first.** It documents every module, formula, unit, test, gap and the publishing workflow.

```
python3 build.py          # src.html + mod/m1_util + mod/m7_struct + fonts  ->  index.html  (standalone page, no dependencies)
sha256sum index.html      # current build: 14bfa92a5c65826cf5bd834c809e2282b35925483e99f7921c0c36c68f685678
open index.html           # needs WebGL2 (EXT_color_buffer_float strongly preferred)
```

- Edit `src.html` and `mod/*.js` only. **Never edit `index.html`** (generated) or the site's `generated/` and `public/engine/lettered.js`.
- The ring's SDF exists in 2 hand-synced copies (`FS_PT` in src.html, `makeSDF` in m7) + constants in the STL worker string — change all together (HANDOFF §5.2).
- Tests: `tools/*.py` (Playwright + Chrome with SwiftShader); see HANDOFF §12.
- Not implemented yet: 0.15 mm finishing allowance, 9/18 ct + palladium + UK-size options, the shop (HANDOFF §2, §15).
