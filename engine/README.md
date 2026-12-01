# Lettered — quick start (30 seconds)

**What it is:** a single-file WebGL2 page where a visitor types a word and gets a ring *made of the letters themselves*, path-traced in a studio, with a stress heat-map, automatic structural bars, a watertight castable STL export, a cutscene on export, and a scroll-out reveal to a rasterised European high street. Business context: the owner (bench jeweller) casts and finishes the rings; this is the design engine, the shop is not built yet.

**Read `HANDOFF.md` first** — it documents every module, formula, unit, test, gap and the publishing workflow.

```
python3 build.py          # src.html + mod/m1..m8 + fonts  ->  index.html  (no dependencies)
sha256sum index.html      # published build: 5ee583e7f77f617bfded711145b6776b583b29e9748e3b866b39b729339959e8
open index.html           # needs WebGL2 (EXT_color_buffer_float strongly preferred)
```

- Edit `src.html` and `mod/*.js` only. **Never edit `index.html`** (generated).
- The ring's SDF exists in 3 hand-synced copies (`FS_PT` in src.html, `G_RING` in m6, `makeSDF` in m7) + constants in the STL worker string — change all together (HANDOFF §5.2).
- Tests: `tools/*.py` (Playwright + system Chrome with SwiftShader); see HANDOFF §12.
- Not implemented yet: 0.15 mm finishing allowance, 9/18 ct + palladium + UK-size options, the shop (HANDOFF §2, §15).
