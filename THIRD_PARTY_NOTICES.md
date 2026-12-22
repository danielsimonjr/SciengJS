# Third-party notices

This file lists each engine that the engine borrows. It gives the licence of each engine.

The engine package ships this file. A borrowed engine keeps its own licence. The engine does not change the licence of any borrowed engine.

Version: each row gives the version that the engine pins.

## Borrowed engines

| Stage | Engine | Licence | Status |
|---|---|---|---|
| graph | `@viz-js/viz` 3.32.0 (Graphviz 16.1.3 compiled to WASM) | Wrapper: MIT. Graphviz: EPL-2.0 | a dependency |
| math | `@mathjax/src` 4.1.3 (MathJax, with the Newcm math font and the packages it installs; see "MathJax") | Apache-2.0 for MathJax and the math font; the other packages are listed under "MathJax" | a dependency |
| tex | The own WASM build of `tex.web` with `etex.ch` (trials T5 and T6) | The "tex" stage of the design gives the licence of each input | downloaded in the core bundle |
| tex | TeX packages (bundles) | LPPL, public domain, OFL or GFL. Each package keeps its own licence (see "TeX toolchain and packages") | downloaded in the bundles |
| mesh | `occt-import-js` 0.0.23 (OpenCascade compiled to WASM) | LGPL-2.1 | a dependency |
| mesh | `manifold-3d` 3.5.5 (Manifold compiled to WASM) | Apache-2.0 | a dependency |
| mesh (viewer page) | `three` 0.187.0 (six pinned module files, copied into the assets folder at build) | MIT | a devDependency. The browser stage serves the copies to pages |
| browser | `mermaid` 11.17.2 (the pinned build `dist/mermaid.min.js`, copied into the assets folder at build) | MIT | a devDependency. The browser stage serves the copy to pages |
| raster | `@resvg/resvg-wasm` 2.6.2 | MPL-2.0 | a dependency |
| raster | Liberation Serif Regular 2.1.5 (font, in `assets/fonts/`) | SIL Open Font License 1.1 | bundled |
| html | `parse5` 8.1.1 (HTML parser of the html stage) | MIT | a dependency |
| html | `entities` 9.0.0 (a dependency of `parse5`) | BSD-2-Clause | a dependency |
| chem | `openchemlib` 9.26.0 (OpenChemLib compiled to JavaScript) | BSD-3-Clause | a dependency |
| plot (html output) | `plotly.js-dist-min` 4.3.1 (the pinned Plotly build, loaded by the html page from a CDN with a subresource integrity hash) | MIT | a devDependency. The package does not ship the build. The html page loads it from the CDN |
| browser | Chromium or Google Chrome | Installed by the user. The engine does not ship it | not a package dependency |

## Notices

### Graphviz (EPL-2.0)

The Eclipse Public License 2.0 applies to Graphviz. The MIT licence applies to the wrapper `@viz-js/viz`. The package does not ship a Graphviz licence file. The licence text of Graphviz is in `assets/licenses/EPL-2.0.txt`. The MIT licence text of the wrapper is in `assets/licenses/MIT-viz-js.txt`, copied from the tag `release-viz-3.32.0` of the source repository https://github.com/mdaines/viz-js. The npm package does not ship this file.

### MathJax (Apache-2.0, with other licences for transitive packages)

`@mathjax/src` 4.1.3 and `@mathjax/mathjax-newcm-font` 4.1.3 are under the Apache License 2.0. The math stage bundles the font ranges into the package. The package installs the packages in the table below. The engine loads `@mathjax/src` only, so the other packages are not in the render path. The table gives each installed package, its version and its licence, from its `package.json`.

| Package | Version | Licence |
|---|---|---|
| `@mathjax/src` | 4.1.3 | Apache-2.0 |
| `@mathjax/mathjax-newcm-font` | 4.1.3 | Apache-2.0 |
| `mhchemparser` | 4.2.1 | Apache-2.0 |
| `mj-context-menu` | 1.0.0 | Apache-2.0 |
| `speech-rule-engine` | 5.0.0-rc.4 | Apache-2.0 |
| `@xmldom/xmldom` | 0.9.12 | MIT |
| `wicked-good-xpath` | 1.3.0 | MIT |
| `commander` | 14.0.3 (installed under `speech-rule-engine`) | MIT |
| `balanced-match` | 4.0.4 | MIT |
| `brace-expansion` | 5.0.12 | MIT |
| `@isaacs/nonrecursive-glob-match` | 1.1.0 | BlueOak-1.0.0 |
| `glob` | 14.0.6 | BlueOak-1.0.0 |
| `minimatch` | 11.0.10 | BlueOak-1.0.0 |
| `minipass` | 7.1.3 | BlueOak-1.0.0 |
| `package-json-from-dist` | 1.0.1 | BlueOak-1.0.0 |
| `path-scurry` | 3.0.0 | BlueOak-1.0.0 |
| `lru-cache` | 11.5.3 | BlueOak-1.0.0 |
| `rimraf` | 6.1.4 | BlueOak-1.0.0 |

The Apache License 2.0 applies to the MathJax packages. The BlueOak Model License 1.0.0 applies to the glob packages. The MIT licence applies to the other packages. Each package keeps its own licence text in its installed folder. The `dist/` folder holds the compiled code of this package only. It holds no code of the packages in the table: npm installs them as dependencies.

### Plotly (MIT)

The MIT licence applies to `plotly.js-dist-min` 4.3.1. The package is a devDependency. The engine does not bundle the build into the package and does not copy it into the assets folder. The html output of the `plot` stage is a page. The page loads the pinned build from the CDN URL in the engine, with a subresource integrity hash. The page makes that request when a reader opens it. The licence text is in the installed package at `node_modules/plotly.js-dist-min/LICENSE`.

### Mermaid (MIT)

The MIT licence applies to `mermaid` 11.17.2. The build writes the file mermaid.min.js into the assets folder. That file is generated at build time and is not committed. The licence text is in `assets/licenses/MIT-mermaid.txt`.

The build mermaid.min.js embeds `dompurify` 3.4.12 and `katex` 0.16.47. The build holds the two version strings. The installed packages of the same names can have other versions. The licence file names the two versions of the build, and not the versions of the installed packages. The file `test/support/embedded-floors.json` holds the lowest accepted version of each embedded component. It also holds the advisories that the embedded version does not pass: GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j for DOMPurify, and GHSA-238p-pmpm-9mq7 for KaTeX. The file gives the verdict and the reachability of each advisory. The test `test/integration/mermaid-embedded-reach.test.ts` pins each verdict in a real page.

The file mermaid.min.js also holds the code of the runtime dependencies of `mermaid`. Each of these packages keeps its own licence:

- MIT: `cytoscape`, `cytoscape-cose-bilkent`, `cytoscape-fcose`, `dagre-d3-es`, `dayjs`, `katex`, `khroma`, `marked`, `roughjs`, `stylis`, `ts-dedent`, `uuid`, `es-toolkit`, `fastdom`, `@braintree/sanitize-url`, `@iconify/utils`, `@upsetjs/venn.js`, `@mermaid-js/parser` and `lodash-es`.
- MIT: `@antfu/install-pkg`, `@iconify/types`, `commander`, `cose-base`, `hachure-fill`, `iconv-lite`, `import-meta-resolve` and `layout-base`.
- MIT: `package-manager-detector`, `path-data-parser`, `points-on-curve`, `points-on-path`, `safer-buffer`, `strictdom` and `tinyexec`.
- ISC: `d3`, most of the `d3-*` modules, `delaunator` and `internmap`.
- BSD-3-Clause: `d3-sankey`, `d3-ease`, `rw` and the older copies of `d3-array`, `d3-shape` and `d3-path` that `d3-sankey` uses.
- MPL-2.0 OR Apache-2.0: `dompurify`. The engine uses it under the Apache-2.0 licence.
- Apache-2.0: `@chevrotain/types`.
- Unlicense: `robust-predicates`.

The file `assets/licenses/mermaid-bundle.txt` holds the licence text of each of the 79 packages, with its name and version. The script `scripts/mermaid-licenses.mjs` writes that file from the installed `mermaid` package. Run the script again after a change of the pinned Mermaid version. The versions in that file are the versions of the installed packages. They can differ from the versions that the build embeds.

### Three.js (MIT)

The MIT licence applies to `three` 0.187.0. The package is a devDependency. The build copies six files of the package into the assets folder: three.module.js, three.core.js, three.OrbitControls.js, three.GLTFLoader.js, three.BufferGeometryUtils.js and three.SkeletonUtils.js. Those copies are generated at build time and are not committed. The html output of the mesh stage is a page. The page loads the six pinned files from the CDN URLs in the engine, with a subresource integrity hash for each file. The browser stage fulfils the same URLs from the copies in the assets folder, so a png render makes no network request. The licence text is in `assets/licenses/MIT-three.txt`.

### OpenCascade (LGPL-2.1)

`occt-import-js` 0.0.23 is licensed under the GNU Lesser General Public License 2.1. The WASM file stays a separate, unmodified file. The mesh stage reads STEP, IGES and BREP files through this package. The licence text is in the installed package at `node_modules/occt-import-js/LICENSE.md`.

### Manifold (Apache-2.0, with other licences for transitive packages)

`manifold-3d` 3.5.5 is licensed under the Apache License 2.0. The package ships no NOTICE file. The WASM file stays a separate, unmodified file. The mesh stage runs the solid operations of CAD documents through this package. The licence text is in the installed package at `node_modules/manifold-3d/LICENSE`.

The package `manifold-3d` installs the packages in the table below. The engine imports the module `manifold.js` of `manifold-3d` only, so the other packages are not in the render path. The engine package does not ship these packages. The package manager installs them. The table gives each installed package with its version and its licence.

The package `sharp` installs one native package for the platform of the user. The table names the native package of each platform, because the installed package depends on the platform.

| Package | Version | Licence |
|---|---|---|
| `@gltf-transform/core` | 4.5.1 | MIT |
| `property-graph` | 4.1.0 | MIT |
| `@gltf-transform/extensions` | 4.5.1 | MIT |
| `ktx-parse` | 1.1.0 | MIT |
| `@gltf-transform/functions` | 4.5.1 | MIT |
| `ndarray` | 1.1.1 | MIT |
| `iota-array` | 1.0.0 | MIT |
| `is-buffer` | 1.1.6 | MIT |
| `ndarray-lanczos` | 0.3.0 | MIT |
| `@types/ndarray` | 1.1.0 | MIT |
| `ndarray-pixels` | 5.2.0 | MIT |
| `ndarray-ops` | 1.2.2 | MIT |
| `cwise-compiler` | 1.1.3 | MIT |
| `uniq` | 1.0.1 | MIT |
| `sharp` | 0.35.6 | Apache-2.0 |
| `@img/colour` | 1.1.0 | MIT |
| `detect-libc` | 2.1.2 | Apache-2.0 |
| `semver` | 7.8.6 | ISC |
| `@jridgewell/resolve-uri` | 3.1.3 | MIT |
| `@jridgewell/trace-mapping` | 0.3.31 | MIT |
| `@jridgewell/sourcemap-codec` | 1.6.0 | MIT |
| `@jscadui/3mf-export` | 0.5.0 | MIT |
| `commander` | 13.1.0 (installed under `manifold-3d`) | MIT |
| `convert-source-map` | 2.0.0 | MIT |
| `fast-xml-parser` | 5.12.1 | MIT |
| `@nodable/entities` | 3.1.0 | MIT |
| `fast-xml-builder` | 1.3.2 | MIT |
| `path-expression-matcher` | 1.6.2 | MIT |
| `xml-naming` | 0.3.1 | MIT |
| `is-unsafe` | 2.0.3 | MIT |
| `strnum` | 2.5.1 | MIT |
| `anynum` | 1.0.1 | MIT |
| `fflate` | 0.8.3 | MIT |
| `magic-string` | 0.30.21 | MIT |
| `@img/sharp-darwin-arm64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-darwin-x64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-freebsd-wasm32` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linux-arm` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linux-arm64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linux-ppc64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linux-riscv64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linux-s390x` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linux-x64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linuxmusl-arm64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-linuxmusl-x64` | 0.35.6 | Apache-2.0 |
| `@img/sharp-wasm32` | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later AND MIT |
| `@img/sharp-webcontainers-wasm32` | 0.35.6 | Apache-2.0 |
| `@img/sharp-win32-arm64` | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-ia32` | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-x64` | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-libvips-darwin-arm64` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-darwin-x64` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm64` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-ppc64` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-riscv64` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-s390x` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-x64` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-arm64` | 1.3.5 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-x64` | 1.3.5 | LGPL-3.0-or-later |

The Apache License 2.0 applies to `sharp` and to the native packages `@img/sharp-*` that hold no `libvips`. The LGPL-3.0-or-later licence applies to `libvips` in the packages `@img/sharp-libvips-*`. The Windows builds and the WebAssembly build of `sharp` hold `libvips` inside, and their licence names the LGPL-3.0-or-later licence too. The engine imports no `sharp` and does not change `libvips`. The MIT licence applies to most of the other packages. The ISC licence applies to `semver`. Each package keeps its own licence text in the installed package.

### OpenChemLib (BSD-3-Clause)

The BSD 3-Clause licence applies to `openchemlib`. The package is the Java library OpenChemLib, compiled to JavaScript. The engine loads the file `dist/openchemlib.js` of the package and changes no file of it. The text below is the file `LICENSE` of the package. The text `{{ project }}` is in that file.

```
Copyright (c) 2015-2017, cheminfo

All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

    * Redistributions of source code must retain the above copyright notice,
      this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above copyright notice,
      this list of conditions and the following disclaimer in the documentation
      and/or other materials provided with the distribution.
    * Neither the name of {{ project }} nor the names of its contributors
      may be used to endorse or promote products derived from this software
      without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### resvg (MPL-2.0)

The Mozilla Public License 2.0 applies to `@resvg/resvg-wasm`. The WASM file stays a separate, unmodified file. The source code is in the repository https://github.com/yisibl/resvg-js, which builds the npm package. The licence text is in `assets/licenses/MPL-2.0.txt`.

### Liberation Serif (SIL Open Font License 1.1)

The font `assets/fonts/LiberationSerif-Regular.ttf` is Liberation Serif Regular, version 2.1.5. The font is licensed under the SIL Open Font License, Version 1.1. The engine does not modify the font. The copyright line of the font is: Digitized data copyright (c) 2010 Google Corporation with Reserved Font Arimo, Tinos and Cousine. Copyright (c) 2012 Red Hat, Inc. The licence text is in `assets/fonts/LiberationSerif-Regular.LICENSE.txt`.

### TeX toolchain and packages

The tex stage downloads its bundles on first use. The engine package holds no TeX package file and no font file. The engine package holds the pinned sha256 of each bundle in `src/tex/bundles.json`. There are eight bundle files: `scieng-tex-core.sctb`, `scieng-tex-diagrams.sctb`, `scieng-tex-science.sctb`, `scieng-tex-math.sctb`, `scieng-tex-tikzlibs.sctb`, `scieng-tex-tikzlibs-extra.sctb`, `scieng-tex-color.sctb` and `scieng-tex-lmodern.sctb`. They hold unmodified files of the TeX Live 2023 archives in the table. The archives come from `tlnet-final`. Each has a sha256 pin in `tools/tex/config.json`. The core bundle also holds the WASM build of `tex.web` with `etex.ch` and the format `scieng.fmt`.

The bundles `tikzlibs`, `tikzlibs-extra` and `color` add no archive and no download. Their files come from archives that the table lists already. The bundle `lmodern` adds the archive `lm.tar.xz`.

- `scieng-tex-tikzlibs.sctb` and `scieng-tex-tikzlibs-extra.sctb` hold the TikZ and pgf library files (`tikzlibrary*.code.tex` and `pgflibrary*.code.tex`) and the pgf module files that only these libraries read. All files come from the archive `pgf.tar.xz`. Each file header offers the LPPL 1.3c and the GPL 2 as options. The engine uses the LPPL.
- `scieng-tex-color.sctb` holds three xcolor name tables. The files `svgnam.def` and `x11nam.def` come from the archive `xcolor.tar.xz`. The file `dvipsnam.def` comes from the archive `graphics.tar.xz`. The bundle holds the three files unchanged, with their names. The header of `svgnam.def` and `x11nam.def` gives the copyright: Copyright (C) 2003-2021 Dr. Uwe Kern, and 2021-2023 LaTeX Project. The header names no licence. It points to the terms in `xcolor.dtx`, the source from which docstrip generated the file. The header gives two conditions. A modified file must get a new file name. The generated file may be distributed as long as `xcolor.dtx` is part of the same distribution. The sources need not be in the same archive or directory. The header text does not define "the same distribution". The package xcolor has the licence lppl1.3c in the field `catalogue-license` of TeX Live 2023. The header of `dvipsnam.def` gives the LPPL, version 1.3 or later. The file `xcolor.dtx` is part of the package xcolor of TeX Live 2023 and of CTAN. The archive `xcolor.tar.xz` does not hold it. The archive `xcolor.source.tar.xz` of the same TeX Live revision (68864) holds it. Each release carries `xcolor.dtx` as a release asset, unchanged, at the release URL of the bundles. So the name tables and their source are in one distribution. The file `src/tex/release-sources.json` pins the name, the size and the sha256 of the asset, and the release guard checks the asset. No bundle and no engine package holds it. The compiled macros of `xcolor.sty` are in the format `scieng.fmt` of the core bundle. No bundle holds the file `xcolor.sty`.
- `scieng-tex-lmodern.sctb` holds the Latin Modern fonts, and the files that load them. The bundle is 7578899 bytes (7.6 MB). Its sha256 is in `src/tex/bundles.json`. A source loads the bundle only with the T1 or TS1 option of `fontenc`, or with the package `lmodern`.
  - The archive `lm.tar.xz` (11944816 bytes, sha256 `edc2b597c0b9c70ed6d18ca12778dde3dee59396c1e2ec983beea9c34099519c`) has the value gfl in the field `catalogue-license`. The value is the GUST Font License. The pin check compares the sha512 of the archive with the `containerchecksum` of `texlive.tlpdb`.
  - The bundle holds 80 Type 1 outline files, 200 metric files, 8 encoding files, 12 font definition files, the font map `lm.map` and `lmodern.sty`. It holds them unchanged, with their names. The bundle does not hold `fontenc.sty`: the core bundle holds that file. The file comes from the archive `latex.tar.xz` (lppl1.3c).
  - The header of each encoding file states that the Latin Modern package is released under the GUST Font License. It gives the address `http://www.gust.org.pl/fonts/licenses/GUST-FONT-LICENSE.txt` for the licence text.
  - The bundle holds the text and math families `lmr`, `lmss`, `lmtt` and the math fonts. It holds no file of the families `lmdh`, `lmssq` and `lmvtt`, and no OpenType file.
- The libraries `graphdrawing`, `luamath`, `profiler` and `external` are in no bundle. The engine rejects them: they need LuaTeX, pdfTeX or a second program.

The column Licence gives the `catalogue-license` field of `texlive.tlpdb` of TeX Live 2023, as written there. The values have these meanings. `lppl`, `lppl1.3` and `lppl1.3c` are the LaTeX Project Public License. `ofl` is the SIL Open Font License. `pd` is public domain. `knuth` is the licence of the Computer Modern TFM files and the Knuth library files. The package `pgf` lists the LPPL, the GPL 2 and the FDL. The engine uses the LPPL. The package `circuitikz` lists the LPPL and the GPL; the engine uses the LPPL. The Type 1 outlines of Computer Modern and of the AMS fonts come from `amsfonts` (OFL). The Type 1 outlines of Latin Modern come from `lm` (`gfl`, the GUST Font License). No package with the GPL as its only licence is in a bundle.

| Package | Archive | Licence | Used in |
|---|---|---|---|
| amscls | `amscls.tar.xz` | lppl1.3c | extra bundles |
| amsfonts | `amsfonts.tar.xz` | ofl | format and core bundle, and the extra bundles |
| amsmath | `amsmath.tar.xz` | lppl1.3c | extra bundles |
| babel | `babel.tar.xz` | lppl1.3 | format and core bundle |
| bussproofs | `bussproofs.tar.xz` | lppl1.3 | extra bundles |
| chemfig | `chemfig.tar.xz` | lppl1.3c | extra bundles |
| chemgreek | `chemgreek.tar.xz` | lppl1.3 | extra bundles |
| circuitikz | `circuitikz.tar.xz` | lppl gpl | format and core bundle |
| cm | `cm.tar.xz` | knuth | format and core bundle |
| etoolbox | `etoolbox.tar.xz` | lppl1.3c | extra bundles |
| firstaid | `firstaid.tar.xz` | lppl1.3c | format and core bundle |
| graphics | `graphics.tar.xz` | lppl1.3c | format and core bundle, and the extra bundles |
| graphics-cfg | `graphics-cfg.tar.xz` | pd | format and core bundle |
| graphics-def | `graphics-def.tar.xz` | lppl1.3c | format and core bundle |
| hobby | `hobby.tar.xz` | lppl1.3c | extra bundles |
| hyphen-base | `hyphen-base.tar.xz` | (no field) | format and core bundle |
| knuth-lib | `knuth-lib.tar.xz` | knuth | format and core bundle |
| l3backend | `l3backend.tar.xz` | lppl1.3c | format and core bundle |
| l3kernel | `l3kernel.tar.xz` | lppl1.3c | format and core bundle |
| l3packages | `l3packages.tar.xz` | lppl1.3c | extra bundles |
| latex | `latex.tar.xz` | lppl1.3c | format and core bundle |
| latex-fonts | `latex-fonts.tar.xz` | lppl | format and core bundle |
| lm | `lm.tar.xz` | gfl | extra bundles |
| mhchem | `mhchem.tar.xz` | lppl1.3c | extra bundles |
| pgf | `pgf.tar.xz` | lppl1.3c gpl2 fdl | format and core bundle, and the extra bundles |
| simplekv | `simplekv.tar.xz` | lppl1.3c | extra bundles |
| smartdiagram | `smartdiagram.tar.xz` | lppl1.3 | extra bundles |
| standalone | `standalone.tar.xz` | lppl1.3 | format and core bundle |
| tikz-3dplot | `tikz-3dplot.tar.xz` | lppl1.3 | extra bundles |
| tikz-cd | `tikz-cd.tar.xz` | lppl1.3 | extra bundles |
| tools | `tools.tar.xz` | lppl1.3c | format and core bundle |
| unicode-data | `unicode-data.tar.xz` | lppl1.3c | format and core bundle |
| xcolor | `xcolor.tar.xz` | lppl1.3c | format and core bundle, and the extra bundles |
| xcolor.source | `xcolor.source.tar.xz` | (no field) | release asset `xcolor.dtx` |
| xkeyval | `xkeyval.tar.xz` | lppl1.3 | format and core bundle |
| xstring | `xstring.tar.xz` | lppl1.3c | extra bundles |

### Files of Knuth (TeX Live 2023)

The licence of Knuth permits copies of an unchanged file. A changed file must have a new name. The build reads these files unchanged from the archives in the table above. This section quotes the licence lines of the files that carry them.

`fonts/source/public/cm/cmbase.mf` (package `cm`), lines 1 and 2:

```
% THIS IS THE OFFICIAL COMPUTER MODERN SOURCE FILE cmbase.mf BY D E KNUTH.
% IT MUST NOT BE MODIFIED IN ANY WAY UNLESS THE FILE NAME IS CHANGED!
```

`tex/generic/hyphen/hyphen.tex` (package `hyphen-base`), lines 1 to 4:

```
% The Plain TeX hyphenation tables [NOT TO BE CHANGED IN ANY WAY!]
% Unlimited copying and redistribution of this file are permitted as long
% as this file is not modified. Modifications are permitted, but only if
% the resulting file is not named hyphen.tex.
```

The format build reads `hyphen.tex` and puts its patterns into the format `scieng.fmt`. The file lists of the bundles in `tools/tex/config.json` name neither `hyphen.tex` nor `cmbase.mf`. They name no run file of the package `knuth-lib`. The Computer Modern TFM files of the package `cm` are binary metric data and have no licence line.

### Template method credit

The package detection of the `tex` stage follows the templater of the Upmath renderer (`parpalak/i.upmath.me`, MIT). The engine credits that project for the method. Copyright 2015-2025 Roman Parpalak. Licence: MIT. The method is `lib/Templater.php` of that project. The templater tests the source for known environments and known commands. The templater adds the package that each environment or command needs. `src/tex/detect.ts` follows that method with its own tables and its own code. `src/tex/detect.ts` copies no code of the templater.

### Trial T2 sample files (LGPL-2.0-or-later, LGPL-2.1 and Apache-2.0)

The folder `test/corpus/mesh/` holds three CAD test files from other projects. The engine package does not ship them. The licence texts are in `test/corpus/mesh/LICENSES/`. The source, commit and SHA-256 of each file are in `test/corpus/mesh/README.md`.

- `red_cube_blue_cylinder.step`, from CadQuery: Apache-2.0.
- `cube-10x10mm.igs`, from occt-import-js: LGPL-2.1.
- `cylinder1.brep`, from FreeCAD: LGPL-2.0-or-later.
