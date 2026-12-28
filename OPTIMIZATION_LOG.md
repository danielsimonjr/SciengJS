# SciengJS Optimization Log

Benchmark environment: Node.js v26.15.1 on Windows, warm medians across repeated runs on built `dist/` artifacts.

| Date | Operation | Before | After | Speedup | Commit / Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | `render:markdown->html` (warm median) | 48.19 ms | 0.84 ms | 57.4x | Expand warm worker pool (`src/worker/pool.ts`) to pure stateless non-browser document, HTML, diagram, and vector backends (`options.browser === true` stays unpooled) |
| 2026-12-28 | `render:mdz->html` (warm median) | 103.20 ms | 1.01 ms | 102.2x | Expand warm worker pool (`src/worker/pool.ts`) to `markdown/mdz` (non-browser formats only) |
| 2026-12-28 | `render:html->md` (warm median) | 129.20 ms | 1.65 ms | 78.3x | Expand warm worker pool (`src/worker/pool.ts`) to `html/md` and `html/md+mdz` when `options.browser !== true` |
