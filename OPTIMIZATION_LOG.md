# SciengJS Optimization Log

Benchmark environment: Node.js v26.15.1 on Windows, warm medians across repeated runs on built `dist/` artifacts.

| Date | Operation | Before | After | Speedup | Commit / Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | `render:markdown->html` (warm median) | 48.19 ms | 0.84 ms | 57.4x | Expand warm worker pool (`src/worker/pool.ts`) to pure stateless non-browser document, HTML, diagram, and vector backends (`options.browser === true` stays unpooled) |
| 2026-12-28 | `render:mdz->html` (warm median) | 103.20 ms | 1.01 ms | 102.2x | Expand warm worker pool (`src/worker/pool.ts`) to `markdown/mdz` (non-browser formats only) |
| 2026-12-28 | `render:html->md` (warm median) | 129.20 ms | 1.65 ms | 78.3x | `a2a77150` — Expand warm worker pool (`src/worker/pool.ts`) to `html/md` and `html/md+mdz` when `options.browser !== true` |
| 2026-12-28 | `direct:mathToSvg(tex)` (warm median) | 3.72 ms | 2.91 ms | 1.28x | `214b2224` — Reuse MathJax `TeX` input jax and `MathDocument` with full per-call reset (tags, labels, user colors, declared operators, error state) and `\require` fast-path |
| 2026-12-28 | `direct:mathmlToSvg` (warm median) | 3.05 ms | 1.95 ms | 1.56x | `214b2224` — Reuse stateless MathJax `MathML` input jax and `MathDocument` keyed by `svgOutputGeneration()` |
| 2026-12-28 | `render:math->svg` (warm median) | 4.73 ms | 3.92 ms | 1.21x | `214b2224` — Reused MathJax TeX input jax & document inside warm worker |
| 2026-12-28 | `render:mathml->svg` (warm median) | 3.54 ms | 2.79 ms | 1.27x | `214b2224` — Reused MathJax MathML input jax & document inside warm worker |
| 2026-12-28 | `sanitizeSvg(plotSvg 10 KB)` (warm avg) | 0.273 ms | 0.175 ms | 1.56x | `43a5ace2` — Optimize `src/svg/safe.ts`: pooled `Attr` slots & reused `Set`/`drops`, charCode tag/whitespace dispatch, `CSS_ATTR_HINT` & `XML_ESCAPE_NEEDED` fast paths, `decode` early return, skip `Open` alloc on self-closing tags, skip `xlink:`/`<use` scans when absent |
| 2026-12-28 | `sanitizeSvg(bigPlotSvg 71 KB)` (warm avg) | 2.205 ms | 1.60 ms | 1.38x | `43a5ace2` — Same `src/svg/safe.ts` optimization; `bigPlotToSvg` total 3.37 ms -> 2.47 ms (1.37x faster), `wavedromToSvg` 0.291 ms -> 0.240 ms (1.21x), `dotToSvg` sanitize 0.239 ms -> 0.186 ms (1.28x) |
| 2026-12-28 | `loadConfig({})` (warm avg) | 0.132 ms | 0.050 ms | 2.64x | `562d050d` — Optimize `src/config.ts` and `src/core.ts`: sync `statSync` + `(mtimeMs, size)` cached JSON config reader (when using default fs), hoisted `ENV_KEY_LIST`/`KNOWN_CONFIG_KEYS`, skip empty file loop & Windows `osHomedir()`, reuse resolved `cfg` across `renderAll()` items |
| 2026-12-28 | `render:plot->svg` / `render:wavedrom->svg` / `render:markdown->html` / `render:html->md` | 1.72 / 1.09 / 0.84 / 1.65 ms | 1.13 / 0.92 / 0.70 / 1.34 ms | 1.18–1.52x | `562d050d` — Combined `loadConfig` + `sanitizeSvg` wins across pooled `render()` calls |
| 2026-12-28 | `plotToSvg` (2000 pts, dual trace) | 5.987 ms | 3.82 ms | 1.57x | Optimize `src/plot/plotter.ts` and `holdsForbiddenChar` (`src/svg/safe.ts`): bit-identical integer `fmt2`, zero-copy `numbers()` validation, `Float64Array` trace coords, hoisted marker fill/radius, single-pass `addValues` extent without per-point array/Map writes |
| 2026-12-28 | `holdsForbiddenChar` (2000-pt figure) | 0.109 ms | 0.012 ms | 9.08x | Skip numeric/boolean/nullish primitives inline without recursion, avoid `Object.entries()` tuple allocations, and pre-filter strings with BMP `MAYBE_FORBIDDEN_XML` regex |
