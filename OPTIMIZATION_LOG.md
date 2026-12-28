# SciengJS Optimization Log

Benchmark environment: Node.js v26.15.1 on Windows, warm medians across repeated runs on built `dist/` artifacts.

| Date | Operation | Before | After | Speedup | Commit / Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | `render:markdown->html` (warm median) | 48.19 ms | 0.84 ms | 57.4x | Expand warm worker pool (`src/worker/pool.ts`) to pure stateless non-browser document, HTML, diagram, and vector backends (`options.browser === true` stays unpooled) |
| 2026-12-28 | `render:mdz->html` (warm median) | 103.20 ms | 1.01 ms | 102.2x | Expand warm worker pool (`src/worker/pool.ts`) to `markdown/mdz` (non-browser formats only) |
| 2026-12-28 | `render:html->md` (warm median) | 129.20 ms | 1.65 ms | 78.3x | `a2a77150` — Expand warm worker pool (`src/worker/pool.ts`) to `html/md` and `html/md+mdz` when `options.browser !== true` |
| 2026-12-28 | `direct:mathToSvg(tex)` (warm median) | 3.72 ms | 2.91 ms | 1.28x | Reuse MathJax `TeX` input jax and `MathDocument` with full per-call reset (tags, labels, user colors, declared operators, error state) and `\require` fast-path |
| 2026-12-28 | `direct:mathmlToSvg` (warm median) | 3.05 ms | 1.95 ms | 1.56x | Reuse stateless MathJax `MathML` input jax and `MathDocument` keyed by `svgOutputGeneration()` |
| 2026-12-28 | `render:math->svg` (warm median) | 4.73 ms | 3.92 ms | 1.21x | Reused MathJax TeX input jax & document inside warm worker |
| 2026-12-28 | `render:mathml->svg` (warm median) | 3.54 ms | 2.79 ms | 1.27x | Reused MathJax MathML input jax & document inside warm worker |
