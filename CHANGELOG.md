# Changelog

This file records all notable changes to this project. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.2.2] - 2026-12-13

### Fixed

- The browser stage works with Microsoft Edge on a host that sets the Windows variable `__COMPAT_LAYER`. Before, Edge started itself again outside the process tree of the engine. The render then failed with E_STAGE_MISSING ("the browser exited with 0 before it published its DevTools port"). A browser tree and a job folder could stay after the render. The engine now passes no `__COMPAT_LAYER` variable to the browser, in any letter case.

## [1.2.1] - 2026-12-12

### Changed

- The README has a section "Package entry points". The section gives one entry for each module entry of `package.json`. Each entry holds the import line, the main exports and the reason to import the entry instead of the root. A test fails when `package.json` exports a module entry that the README does not name.

### Fixed

- The reap of a render job no longer starts a process listing for a browser that the parent started. The parent holds the process of each browser. While the parent has not read the exit of that process, the system cannot give its id to another process. The reap therefore kills that browser by its id with no check through PowerShell. A loaded Windows host needs 3 s to 15 s for one such check, and the check blocks the event loop of the parent. Only an id that no child of the parent has goes to the listing. The E_TIMEOUT of the wait for the DevTools port file now gives more facts. It gives the launch delay, the wait time and whether the port file existed. It also gives the last read error, the browser state and the entries of the profile folder.

## [1.2.0] - 2026-12-07

### Added

- The tex stage renders `\usepackage[T1]{fontenc}`, the TS1 encoding and `\usepackage{lmodern}`. The new bundle `lmodern` (7.6 MB, GUST Font License) holds the Latin Modern fonts, the font map `lm.map` and the encoding files. It loads only for a source that asks for one of these. The renderer reads the font map, and a T1 code draws the glyph that the encoding file names. An encoding other than OT1, T1 and TS1 still rejects with `E_UNSUPPORTED`.

### Fixed

- The tex stage renders `\usepackage{fontenc}` and `\usepackage[OT1]{fontenc}`. Before, TeX stopped with "File `fontenc.sty' not found", because only the bundle `lmodern` held the file. The core bundle now holds `fontenc.sty`. The pins of the bundles `core` and `lmodern` change, and the six other pins stay.

## [1.1.0] - 2026-12-07

### Changed

- The design states three rules that the code already followed, and a test pins each one. First, the hole callouts of the `pdf` drawing: which holes get one, the view of each axis, the text, the count and the leader. Second, the option `z` of the `dxf` output gives the section just above the plane `z`. The lowest plane of the solid gives its section. The highest plane gives no contour and rejects with `E_INPUT`. A CAD solid, a step and the STEP, IGES and BREP files have tests at both ends. Third, the asset list of the browser stage holds the Mermaid and Three.js builds. The Plotly URL of the `html` output of `plot` has no local file, and no page names a KaTeX or WaveDrom build. The old sentence listed five libraries. A test compares the sentence with `PINNED_ASSETS`, `THREE_MODULES` and the CDN URLs in `src`. The spec bullet "no dimension of a single feature" now names the callout of a round hole as the one exception. No code changed.
- The command `bun run pins:sync` reads the lockfile and the installed files. It writes the version lines of `THIRD_PARTY_NOTICES.md` and the Plotly version in `README.md`. It also writes the version, the SHA-256 and the SRI value of each pinned build in `src/browser/pinned.ts`. The option `--check` writes nothing and exits 1 when a place is out of date. A test runs it, so a bump of a pinned package fails until the command ran. The contributor document names the command in a Dependabot section. The list `test/mutation/sync-pins-mutants.json` holds the mutants of the command.
- Dependabot leaves `manifold-3d` below 3.5.0. Version 3.5.5 declares 11 dependencies and brings an image library with native binaries into the lockfile. The policy test reads the version ranges of an ignore rule.
- Dependency bump: `parse5` 8.1.1 and `plotly.js-dist-min` 4.3.1. The html and plot tests pass with both, and no approved output changes.
- The workflow `browser-soak.yml` starts the browser 200 times for each runtime on Windows, one start after the other, once each week and on demand. It records the time from the spawn to the DevTools port file and from the port file to the open socket of each start. The summary of the job and an artifact hold the numbers. The command is `scripts/browser-soak.mjs`. It changes no limit of the engine and needs no secret.
- The configuration table of the README lists each key of `src/config.ts`. The keys `browser`, `cacheDir`, `texBundleUrl`, `imageTimeoutMs` and `maxImageBytes` were missing. The section also gives a measured STEP render time against the default `timeoutMs`.
- The README describes `docs/ROADMAP.md` as it is. The roadmap file links `CHANGELOG.md` and not an anchor that the release renames. The empty folders `docs/development`, `docs/guides` and `docs/roadmap` are removed.
- The sysml, tikz and native Mermaid PNG backends call one function, `renderSvgStageToPng` of `src/graph/backend-png.ts`. The function reads and checks the option `scale`, draws the SVG and rasterizes it. The browser route of Mermaid calls `readCappedScale`. The behavior does not change.
- The two loaders of a TeX build in the tests share one `addFolder` (`test/support/tex-folder.ts`). Two Node child tests share `spawnWithOwnTemp` (`test/support/own-temp-child.mjs`). Two parsers of the browser probe share `jsonRows`.
- BEHAVIOUR CHANGE: `render` checks the options of each pair against one table (`src/options.ts`) before it starts a worker. The type of `options` follows the pair. An option name that the pair does not list is a compile error in an object literal, and it rejects with `E_INPUT` at run time. A value that the option does not allow rejects with `E_INPUT`. The message names the option and what the option allows, for example `mermaid to svg takes no option scale; the options are lenient`.
- BEHAVIOUR CHANGE: the `tikz` stage ignored an unknown option name. It now rejects each name except `margin` (all three formats) and `scale` (`png` only).
- BEHAVIOUR CHANGE: a key that a pair lists and whose value is `undefined` now counts as absent in every pair. Before, `html` to `png` rejected `width`, `height`, `scale` and `selector` with the value `undefined`, and `html` to `md` rejected `browser` and `downloadImages` with that value. A key that a pair does not list rejects also when its value is `undefined`.
- BEHAVIOUR CHANGE: the option check runs after the pair check. It runs before the source check, the size limit and the check of the browser stage. A request with a bad option now rejects with `E_INPUT` for the option. Before, a source of the wrong kind, a source over `maxSourceBytes` or a missing browser could reject first.
- BEHAVIOUR CHANGE: the option `root` of `sysml` rejects an empty string at the check.
- The typed options of each pair are these. The README lists each option with its allowed values, and a test compares that list with the table.
  - `scale`: the `png` output of `dot`, `mermaid`, `math`, `tikz`, `plot`, `sysml`, `html`, `cad`, `step`, `iges` and `brep`.
  - `lenient`: `mermaid`, `plot` and `sysml`. `margin`: `tikz`. `view` and `root`: `sysml`.
  - `linearUnit`: `step` and `iges` to `html`, `png` and `glb`. `z`: `step`, `iges`, `brep` and `cad` to `dxf`.
  - `title`: `cad` to `pdf`. `overhang`, `minWall` and `minGap`: `cad` to `md`.
  - `width` and `height`: the `png` output of `html`, `step`, `iges`, `brep` and `cad`. `selector`: `html` to `png`.
  - `browser` and `downloadImages`: `html` to `md`.
- The call `render` has the type parameters `T` and `F` for the pair. A caller that passes an options variable of the type `Record<string, unknown>` must give the options as a literal or cast them. A request with a wide type, and a pair that this release does not support, keep the open option type.
- The check of a configuration number and the check of a render option share one range helper (`src/range.ts`). The messages of the configuration do not change.
- The four trial workflows (`trial-t1.yml` to `trial-t4.yml`) are removed. Each ran only on a push to a trial branch. The result of each trial stays in `docs/analysis`. `test/support/ci-coverage.json` no longer has the key `ignoredWorkflows`, and `test/scripts/workflow-policy.test.mjs` fails on a workflow that is a trial. The workflow folder holds `ci.yml`, `tex.yml` and `mutation.yml` (after the mutation change) and nothing else.
- The mutation lists name the current code again. 30 mutants named text that had moved or changed. The XML escapes are now in `src/svg/safe.ts` and `src/graph/text.ts`. The Mermaid sequence block reader changed. So did the nesting check, the chemistry limit of the math stage and the SysML string literal. The TeX command scanner of `src/tex/detect.ts` changed. So did the render worker error text and the browser process reaper. An assertion kills each mutant again, or its entry holds the reason for equivalence. `test/scripts/mutation-ci.test.mjs` runs `--validate` on every list in `bun test`, so a stale list fails the test job.
- `bun run typecheck` checks both TypeScript projects, `tsconfig.json` and `tsconfig.build.json`. Before, a Bun-only name in `src/` (`Bun.version`) and a declaration error (TS4094) passed the typecheck and failed the build.
- The lockfile moves `minimatch` from 11.0.8 to 11.0.10 (GHSA-3924-r96c-gp9w, in the closure of `@mathjax/src`). It moves `dompurify` from 3.4.17 to 3.5.0 (GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j, a dependency of Mermaid). The Mermaid build asset embeds its own DOMPurify, so the engine output does not change.
- The package ships no source map. The 117 `.js.map` files (578751 bytes) pointed at `src/`, which the package does not ship, and held no source text, so a debugger showed "source not found". `tsconfig.build.json` sets `sourceMap` to `false`, and the release guard refuses a tarball with a `.map` file.
- The release steps are one numbered list, "The release procedure", in `docs/superpowers/plans/2026-11-01-scieng-engine-build.md`. A test checks that the list names each script of `package.json`, names no script that does not exist, and keeps each sentence to 20 words or fewer.
- The E_TIMEOUT of a page capture now tells a slow start from a stalled step. Its message gives the time of each step that ended before the step at the deadline. It gives the time that the capture ran and the time that was left when it began. It gives how late the timer fired. It also gives the start of the browser. The start gives the time from the launch to the port and the time from the port to the open socket. It also gives the state of the browser. The time limits do not change.
- The engine pins `manifold-3d` 3.5.5, up from 3.4.1. Version 3.5.5 declares the same 11 dependencies as version 3.4.1, so the install gains no package and `bun.lock` changes in 2 lines. The Dependabot rule that held `manifold-3d` below 3.5.0 is removed.
- The licence file `assets/licenses/mermaid-bundle.txt` names `dompurify` 3.4.12, the version that the shipped Mermaid build holds. Before, it named 3.4.17, the version of the installed package. The script `scripts/mermaid-licenses.mjs` reads the versions of `dompurify` and `katex` from the build, with the patterns of `test/support/embedded-floors.json`. The script stops with an error when the build holds no version string or two different version strings for one of them. The new options `--floors` and `--out` name the list and the output file. A test compares the licence file with the build.

### Added

- A test shows that each stage that needs no browser and no TeX bundle opens no connection when `allowNetwork` is `none` (`test/unit/stage-network.test.ts`). The test takes each pair of the table. It loads the backend module and calls `render` in the test thread under a network guard. A render in a worker would hide each call from the guard. A list names each excluded pair with its reason, so a new pair cannot skip the check.
- The corpus holds 6 math samples with expected SVG (`test/corpus/math`). It holds 6 Mermaid samples that the browser stage draws, with their expected labels (`test/corpus/mermaid-browser`). It holds the expected counts and bounds of each CAD sample (`test/corpus/mesh/expected.json`). A test (`test/unit/corpus-coverage.test.ts`) fails when a pair of the table has no sample or a sample has no expected output. The scripts `regenerate-math.ts`, `regenerate-mermaid-browser.ts` and `regenerate-mesh.ts` write the expected files.
- The workflow `tex.yml` has a job `render-time` that runs the render-time gate on six runtimes: Node and Bun on Linux, Windows and macOS (limit TEX-14). The job takes the engine and the bundles from the artifact of the job `tex-build`. Before, the gate ran on four runtimes. The budget file has a row of four ratios for each runtime. Each row is the ratios that the runner of that runtime measured; the load ratio has a wider margin.
- The release guard fails on a lightweight tag. It runs `git cat-file -t vX.Y.Z`, and the answer must be `tag`. The message names `git tag -a`. `bun run check:published` also reads the `latest` tag of the package in the registry. The tag must name the released version. A failed read fails the check and keeps the release open. Step 7 and step 14 of the release procedure say so. The list `test/mutation/release-guard-mutants.json` holds the mutants of the new checks.
- The corpus `test/corpus/tikz` has a sample of the pgf rdf library (`libs-rdf.tex`), and `test/integration/tex-font-rdf.test.ts` states the result (limit TEX-10). The picture draws. The driver of the SVG writes the RDF attributes on a group, and the shared sanitiser removes them with one warning for each. A statement of the library loses `about`, `property` and `resource`. The driver call `\pgfsys@rdf@src` loses `src`, and the address is not in the SVG.
- A test (`test/unit/readme-config.test.ts`) holds the configuration table of the README. It fails when the table lacks a key of `src/config.ts`, names another variable, or gives a default that the loader does not give. `src/config.ts` exports `ENV`, the table of the variables.
- The configuration key `maxDrawingFacets` (`SCIENG_MAX_DRAWING_FACETS`, default 100000, a whole number from 1) caps the triangles of a solid for the pdf drawing of a CAD model. This changes the behaviour. A solid with more than 100000 triangles now rejects with `E_LIMIT`. The message names the key, the triangles and the limit. The check runs after the solid is built and before the views are drawn. The drawing costs time in step with the triangles, and for some shapes faster. A twisted extrusion with 206800 triangles took 80.6 s. One with 102400 triangles took 34.2 s. One with 20500 triangles took 3.3 s. The default `timeoutMs` is 60 s. The limit is for the pdf drawing only. The largest model of the test corpus has 8772 triangles. The key does not change `maxCadFacets`.
- The answer of `capabilities` lists the routes of a pair whose inputs need different stages. The new field `routes` of `Capability` holds one `CapabilityRoute` for each stage. A route gives its stage and its readiness. The Mermaid pairs `svg`, `png` and `pdf` give the header words of the native route: `classDiagram`, `classDiagram-v2`, `stateDiagram-v2` and `sequenceDiagram`. They give the 24 header words of the browser route too. The pair `html` to `md` gives the route that the option `browser` starts. The three TikZ pairs have a `note` about the TeX bundles. The other fields of these pairs keep their values. This change adds fields and changes no behaviour of `render`. One table of header words (`src/mermaid/diagrams.ts`) feeds the router and the answer. A test compares the answer with the router and with the public render.
- The mutation runner (`test/mutation/run-mutants.mjs`) exits 1 when a mutant is invalid, survived, timed out or did not run. A mutant is invalid when its original text does not occur exactly once in its file, or when its entry is malformed. A mutant is "not run" when its test file passed and skipped a test (bun counts a skip or a todo). A not run mutant is neither killed nor survived. `--allow-not-run`, or `MUTATION_ALLOW_NOT_RUN=1`, lets a partial local run exit 0. An equivalent mutant is not scored, but its entry must be valid.
- `run-mutants.mjs --validate` checks each entry of each list and runs no test. It fails in six cases. A file is missing. A test file is missing. The original text does not occur exactly once. The replacement equals the original. A list holds an id twice. The key `equivalent` is neither null nor a reason. `--config` takes a folder: each `*.json` file of the folder is a list. `--list` prints the names of the lists as JSON. The report holds the seconds of each list.
- The workflow `mutation.yml`. The job `lists-valid` runs `--validate` on the whole folder for each pull request and each push to main. Every week and on request, `scripts/mutation-plan.mjs` makes one job for each list, and each job runs the mutants of its list. A list whose tests need the TeX bundles names them in its key `needs`; its job builds the bundles first. A new list joins the matrix with no edit of the workflow. The tests `test/scripts/mutation-ci.test.mjs` and `test/scripts/mutation-plan.test.mjs` check the shape. The list `test/mutation/mutation-tooling-mutants.json` holds the mutants of the new code.
- `.github/dependabot.yml` has one group for the minor and patch updates of each ecosystem, so these updates arrive as one pull request. A major update is a pull request of its own. At most two pull requests of an ecosystem are open at one time. A major version of Mermaid is not proposed, because it changes the embedded build. `test/scripts/workflow-policy.test.mjs` checks the shape of the file.
- `HtmlPageResult.blockedCount` counts every request that the browser stage refused. The field is additive.
- The browser gates prove two ends of a worker on each system: its time limit and its crash. Each end leaves no zombie and no process of the job folder. A third gate proves that the crash handler keeps its database in the job folder, with uploads off.
- The egress tests aim each route also at an address of a network interface that is not loopback, with a positive control. A dedicated worker from http and from a blob is a new route.
- The `bdd` view of `sysml` shows the attributes of the whole base chain of a part def after its own attributes, nearest base first. Each inherited row ends with `(from Base)` and has a lighter colour. A redefined attribute shows once, as the nearest one. Each node of the view is now one kind of table node, so a node looks the same with or without inherited rows. The SVG of each `bdd` view changes. A cycle of specialization already rejected with `E_INPUT` and still does.
- A test fails in three cases (`test/scripts/workflow-policy.test.mjs`; the rules are in `test/support/workflow-policy.mjs`). A checkout leaves the token in the git configuration. An action is not pinned by a full commit SHA with a version comment. A job installs a package from outside the lockfile. The checkouts of the test, smoke and browser-gate jobs of `ci.yml` now set `persist-credentials: false`.
- `.github/dependabot.yml` proposes a weekly update of each pinned action (the SHA and its version comment together) and of each package of `bun.lock`. A new release waits 7 days before it is proposed.
- `@danielsimonjr/repo-tools` 2.11.0 is a development dependency with an exact version, and `bun.lock` holds its hash. The architecture job installs it with `bun install --frozen-lockfile`. It no longer runs `npm install --global`. The scripts `docs:map`, `docs:check` and `docs:comments` run the tool, and a failed drift check prints `bun run docs:map` as the repair.
- The dependency audit gate: `bun run check:audit` (`scripts/check-audit.mjs`) fails on three cases. An advisory of `bun audit` is not in `test/support/audit-accepted.json`. An entry is past its expiry date. An entry matches no advisory. The new workflow `audit.yml` runs it on each pull request, on each push to main and every week. The list holds GHSA-238p-pmpm-9mq7 (KaTeX, expires 2027-03-01): Mermaid 11.17.2 allows only katex 0.16, and the verdict is in `test/support/embedded-floors.json`.
- The configuration key `maxMathChars` (`SCIENG_MAX_MATH_CHARS`, default 8000, a whole number from 1) caps the length of one math source, in characters. This changes the behaviour. A math source over 8000 characters now rejects with `E_LIMIT`. The message names the key, the bound and the length. The check runs before MathJax loads. MathJax pays a cost that grows with the square of the operator count of one row. A source of 51200 characters of `a+a+...` took 26 s to 45 s. A source of 204800 letters filled a heap of 1 GB. At the default, the worst measured source renders to svg in 4 s to 8 s and to png in 6 s to 10 s. The peak process memory stays under 310 MB. `timeoutMs` still bounds the render.
- `RenderError.column` is set. The column is one-based and counts UTF-16 code units of the source line. A tab counts as one unit. A character outside the Basic Multilingual Plane counts as two units. The SysML tokenizer and parser set it. The native Mermaid readers (class, state and sequence) set it. The TeX package scan sets it. The column crosses the worker boundary with the line. DOT and the TeX engine give the line only, because Graphviz and the TeX log give no column. The text of each message does not change. The design section "Error positions" lists the rule of each stage.
- The configuration key `maxChemChars` (`SCIENG_MAX_CHEM_CHARS`, default 1000, a whole number from 1) caps the sum of the `\ce` and `\pu` argument lengths of one math source, braces included.
- Each release carries `xcolor.dtx`, the source of the xcolor name tables, as a release asset beside the TeX bundles. The files `svgnam.def` and `x11nam.def` in the bundle `color` may be distributed only with `xcolor.dtx` in the same distribution. The archive `xcolor.tar.xz` holds the tables and no `.dtx`. So the TeX build also downloads the archive `xcolor.source.tar.xz`, of the same TeX Live revision and pinned by sha256. It writes the file, unchanged, into the `tex-build` artifact with a list `release-sources.json`. The file `src/tex/release-sources.json` pins the name, the size (341385 bytes) and the sha256. The release guard checks the file at the release URL like a bundle. The release procedure lists the file in the upload step, and `THIRD_PARTY_NOTICES.md` states where it is. No bundle byte and no bundle hash changes.
- The configuration key `profileRemoveMs` (environment variable `SCIENG_PROFILE_REMOVE_MS`, default 15000) sets the longest wait to remove the profile folder of a browser. The wait starts when the removal starts. Before, the removal used what the cleanup budget had left after the stop of the browser. The budget is 20 percent of `timeoutMs`, so a loaded machine could give the removal a fraction of a second. The value must be a whole number from 1 to the timer limit. The request of `renderHtmlPage` (the subpath `./browser`) takes the same field as an option. A caller that leaves it out gets the default. A value that is not a finite number of 0 or more rejects with `E_CONFIG` before a browser starts.
- A test fails when a component that `mermaid.min.js` embeds falls below its floor, or when an advisory has no verdict. The build embeds `dompurify` 3.4.12 and `katex` 0.16.47. The file `test/support/embedded-floors.json` lists GHSA-qm7q-q8h9-jg8q, GHSA-hrxw-jjj6-2g2j and GHSA-238p-pmpm-9mq7, each with the verdict not reachable and the reason. A browser test runs init directives, front matter, `__proto__` keys and `constructor.prototype` keys in the production page. The page keeps no `dompurifyConfig`, keeps the strict level and keeps a clean `Object.prototype`. The output equals the output of the source without them. An id `__proto__` in a `stateDiagram` or a `requirementDiagram` sets the layout key `rank` in the page and the render rejects with `E_INPUT`. The host process, the worker and the next render are not affected.
- The option `linearUnit` of the STEP and IGES input takes `centimeter`, `inch` and `foot`, as well as `millimeter` and `meter`. The list is the list of the reader. A value that is not in the list still rejects with `E_INPUT`, and the message lists the five units.
- A test fails when a tracked test file is in no CI job (`test/scripts/ci-coverage.test.mjs`, rules in `test/support/ci-coverage.json`). A file that skips without `SCIENG_TEX_BUNDLE_DIR` or `SCIENG_TEX_BUILD_DIR` must appear in a workflow line that sets the variable. A workflow that names a test file that git does not track fails the test too.
- The doc comment gate of `src` reads exported constants: `src/.code-docs.json` sets `constants` to `true`. The gate counts 70 constants and named four without a doc comment (`PAIRS`, `ENGINE_VERSION`, `MAX_SEGMENTS`, `DEFAULT_COLOUR`). Each has a doc comment now. The generator `scripts/prepare-build.mjs` writes the comment of `ENGINE_VERSION`.
- A release guard, `scripts/release-guard.mjs`, runs as `bun run check:release <tarball>` and as the script `prepublishOnly`. It stops a release when one check fails. The checks are: the build is not older than the source; the tarball list holds each required file and no forbidden file (a test, a source, a source map, a TeX bundle or scratch); the tarball equals the dry run of the tree and holds the same version and the same list of TeX bundles; the version equals the top released heading of `CHANGELOG.md` and `[Unreleased]` holds no entry; the tag `v<version>` is HEAD; the registry lacks the version and can be read; each TeX bundle of `src/tex/bundles.json` is at the release URL of the version with the pinned size and sha256. The required files and the forbidden patterns are data in `scripts/release-requirements.json`. The release URL is read from `defaultTexBundleUrl` of the built `dist/config.js`, the function that the engine uses for its default `texBundleUrl`. `bun run check:published <tarball>` compares the shasum of the registry with the tarball. CI runs the guard with `--build-only` on the built package. That mode makes no network call: the dry run of `npm pack` runs with `--no-update-notifier`, because npm with a cold cache asks the registry for its own version after the command, and a test runs the mode under a spy that refuses each socket, name lookup and `fetch`.
- `scripts/check-temp-leaks.mjs` runs a command and fails when the command leaves a new `sciengjs-*` or `scieng-*` entry in the temporary folder. CI runs `bun test` through it.
- The `tikz` input loads the TikZ and pgf libraries of the pinned PGF release. `\usetikzlibrary` and `\usepgflibrary` take one name or a comma list. A table (`src/tex/libraries.json`) gives the bundles of each library. The new bundles `scieng-tex-tikzlibs.sctb` (122816 bytes) and `scieng-tex-tikzlibs-extra.sctb` (110441 bytes) hold the files of the libraries. A render loads a bundle only when its source needs it. The libraries `graphdrawing`, `luamath`, `profiler` and `external` reject with `E_UNSUPPORTED`, and so does a library that no bundle holds. The message names the library and the line.
- The `tikz` input accepts the xcolor options `dvipsnames`, `svgnames` and `x11names`. They work in a package option, in a class option and in `\PassOptionsToPackage`. The new bundle `scieng-tex-color.sctb` (5406 bytes) holds the three name tables.
- A bare `tikz` source can start with preamble statements: `\usepackage`, `\usetikzlibrary`, `\tikzset`, `\definecolor`, `\newcommand` and the other statements of the table in `src/tex/preamble.ts`. Comments and `%` inside a statement are allowed. The engine puts `\begin{document}` after the last statement.
- The README lists the supported packages, libraries and name tables. A script (`tools/tex/readme-libraries.ts`) writes the list from the detection table, and a test compares the list with the table.
- The `html` to `png` render takes the option `selector`, a CSS selector of 1 to 512 characters. The png then shows the box of the first element that matches, at the option `scale`. It does not show the page. No match rejects with `E_INPUT`, and so does a selector that is not CSS. An element with no size rejects with `E_INPUT`, and so does an element that starts left of or above the page. Each message names the selector. A box with a side over 16384 CSS pixels rejects with `E_LIMIT`. A box over 67108864 device pixels at the scale also rejects with `E_LIMIT`. The engine checks the box before the capture. More than one match gives a warning. The selector goes to the page as the argument of a function call, never as script text. The `html` to `pdf` render takes no selector.
- The `plot` input type renders to `pdf` through the browser stage. The pdf has one page with the size of the figure (700 by 450 CSS pixels by default). The page holds vector paths and text, and no image. The option `lenient` is the only option. A render with no browser path rejects with `E_STAGE_MISSING`. A figure side over 16384 CSS pixels rejects with `E_LIMIT` before the browser starts. Each of the 42 pairs of the design table now has a backend. `plotToSvg` returns the `width` and the `height` of the figure with the SVG.
- A viewer tool opens a CAD, STEP, IGES or BREP model at a local address. The viewer reloads after each successful render of the saved file. Run `bun tools/viewer/watch.ts <model-file>`.
- Change fragments. Each change adds one small file in `changes/` instead of a line in `CHANGELOG.md`. The command `bun run changelog:build` moves the fragments into the Unreleased section at release time and removes them. A CI check fails a pull request that adds no fragment or that edits `CHANGELOG.md` by hand. A pull request that moves the version is a release and is exempt. A pull request that Dependabot opens is exempt too: the CI job gives the login of the author to the check.
- The package exports `OPTION_TABLE`, the table of the options of each pair, and the types `OptionSpec`, `BooleanSpec`, `NumberSpec`, `StringSpec` and `EnumSpec`. An adapter reads the table to write the option schema of each pair. The table is frozen at every level, so a consumer cannot change the check of `render`.

### Fixed

- The small stack test of `cad-deep-nesting` (`a plain recursion of 5000 calls overflows under 100 KB`) failed on Windows CI with the child status `null` after 5309 ms. The cause was the default time limit of 5 s of `bun test`, not the stack size. After 5 s, the test runner stops a `node` child that is still running (`killed 1 dangling process`). Then `spawnSync` gives the status `null`, the signal `SIGTERM` and no error. A stack overflow gives a non-null exit code. The time limit of 120 s in the test never took effect. In the failed run, one child took 5 s or more and the next child took 4.3 s. The runs that passed need 0.2 to 0.8 s. A command line test in the same minute was 6.4 times slower than in the runs that passed. Under 48 busy threads on a 12-core host, the old test failed 6 of 8 cases. The test now takes one limit for each child (30 s) and one for each test (70 s) from `test/support/limits.ts`. The worst measured child time is 10.4 s at 48 busy, and the limit is three times that. A child limit under the test limit makes `spawnSync` report its own timeout. The assertion now reports the status, the signal, the error, the time against the limit and the stderr of the child.
- A code block or a code span with many runs of backticks no longer overflows the stack. The limit is 130000 runs on Node and 1000000 runs on Bun. The two fence rules spread one value for each run into `Math.max`. One helper now reads the longest run in one pass. The fence tests of html to md now state the expected fences as literal text. Before, they copied the rule that they test.
- Tests that failed under load: the job folder tests of `options-contract` and the profile test of `browser-render` count in a private temporary folder (`test/support/private-tmp.ts`), so a parallel render cannot change the count. The flag scan reads the files that git tracks. Each test that renders, scans or lists processes takes its limit from one table, `test/support/limits.ts`, with the measured worst time and the load of each limit (48 busy loops on 12 cores). The screenshot test and the step png test give the render a limit below the test limit. A test removes the temporary folder of a killed child with `removeTempFolder`, which tries a busy folder again up to a bound and asserts that the folder is gone.
- Behaviour change: on Linux and macOS, the reap of a job that started a browser lists the processes that name the job folder, on every path, and kills and waits for each one. A crash handler outside the group of its browser outlived a render at a time limit once on macOS CI.
- Behaviour change: the removal of a browser profile also removes the singleton folder that the profile links to. Chrome on Linux left a `com.google.Chrome.*` folder in the system temporary folder after each render.
- Behaviour change: `scripts/check-temp-leaks.mjs` prints one leak verdict line (`LEAKS PASS` or `LEAKS FAIL`) for each run, also when the command fails. The exit code is the higher of the command code and the leak code.
- Two test groups no longer fail on a loaded host. The turned-notch and the face-name tests of `test/unit/cad-names.test.ts` render a report twice and took 1.8 s to 6.0 s under load. The render tests and the pinned-file tests of `test/unit/mesh-viewer.test.ts` took 1 s to 8 s. Each now has an explicit limit of 60 s, as the other slow tests of the suite have. The default limit of 5 s left less than a factor of 3 over the slowest measured case.
- Behaviour change: a font that no bundle holds ends a `tikz` render with `E_UNSUPPORTED` and not with `E_INPUT` (limit TEX-06). A text symbol of the TS1 encoding, such as `\textdegree`, `\texteuro` or `\textmu`, loads the font `tcrm1000`, and no bundle holds its TFM file. This happens with and without `\usepackage{textcomp}`, because the LaTeX kernel defines the symbols. Before, TeX stopped and the render rejected with `E_INPUT` and the text of the TeX error. Now the error names the font (`TS1/cmr/m/n/10`) and the metric file (`tcrm1000.tfm`), says that the bundles hold the OT1 fonts of Computer Modern, and keeps the source line. The Latin Modern fonts, which T1 and TS1 need, are still in no bundle.
- Behaviour change: the message of an `E_INPUT` render error of the `tikz` input is whole. TeX breaks a log line after 79 characters. The message held only the first line, so a long message ended in the middle of a word, for example `Metric (TFM) file not fo`. The message now joins the lines of the break.
- Behaviour change: the render-time gate `test/node/tex-render-time.mjs` judges ratios and no longer compares a time with a number of milliseconds (limits TEX-13 and TEX-14). The old limit for the warm TeX median was 408.8 ms on Windows with Node. The measured median was 663 ms on an idle build host and 1371 to 1468 ms with six copies of the gate at once, so a busy host failed the gate. The new gate measures a kernel of plain JavaScript, a minimal picture and the circuit in turn in one process. It judges four ratios against the calibrated ratios of `test/support/tex-render-budget.json`: picture, engine, svg and the first load of the core bundle. With six copies at once the warm TeX time was about twice as long, and the picture ratio did not change (1.36 to 1.56 busy, 1.39 to 1.57 idle). The pure function `judge` of `test/support/tex-render-gate.mjs` gives the verdict, and a unit test states it with numbers and no clock.
- The reach of the vertex test of the wall check (a square of side minWall/4) has its own test file, `test/unit/mesh-dfm-reach.test.ts`. A prism with a sharp apex gives a fixed count of sections with a thin region for each apex angle from 60 to 5 degrees. The reach values minWall/16, minWall/80 and minWall/800 change the count and fail the test. The mutant that shortens the reach ran 8 minutes in `mesh-dfm.test.ts` and ended in a timeout at the limit of the weekly mutation job. It now dies in about 7 s. The design no longer says that the test holds a corner "at any angle". It holds each corner with an apex angle of 4.6 degrees or more. A sharper corner counts as a thin wall, as before.
- The typecheck of `src` refuses a parameter property, an enum and a namespace (`erasableSyntaxOnly` in `tsconfig.build.json`). Node loads some modules of `src` as source, and its strip-only mode refuses that syntax, but `tsc` gave no warning. A parameter property in a new module made 8 tests fail in a child process before it reached repository code. Six classes used the syntax: `LineReader`, the SysML `Parser` and `Resolver`, `RemoteProcess`, the browser `Interceptor` and the graph `LineCounter`. Each now has a field and an assignment. The behaviour does not change.
- The wall check and the gap check of `cad` to `md` cost steps in step with the vertices of the sections. Before, a part read every vertex of the section and every edge of the part for each square, and each piece was intersected with each nearby piece. For 8 times the size, a thin tube counted 31 times the steps and a row of thin fins 22 times. A thin tube of 128 segments took 2.7 times longer. A grid over the vertices, the edges and the boxes now gives the candidates. The verdicts do not change: 0 different answers in 194280 checks and in 36000 squares that touch the part. The checks count their sections and steps through `src/scan-work.ts`.
- The overhang tests render one case each, so that no test renders a plain cube 6 to 8 times inside the default limit of 5 s. The orientation matrix holds the cup with a 0.4 mm rim and a 0.3 mm slot. A notch with a 60 degree apex kills the mutant `dfm-31`.
- Behaviour change: renders that run at the same time load each extra TeX bundle once for the process (limit LIM-18). The extra bundles are `diagrams`, `science`, `math`, `tikzlibs`, `tikzlibs-extra` and `color`. Each render runs in a new worker thread, and the list of running loads was a variable of that thread. Three concurrent first renders of a source with an extra bundle sent three downloads of that bundle. The parent process now loads, checks and unpacks each bundle once, with the same pin check as before. The worker asks the parent over a message port. The port moves to the worker with the job and closes with the render. The worker holds no download URL and no folder. A request that names anything but the bundles of the list gets an error. A load that fails gives the worker the same error code, and the next render loads again. The parent keeps the files of a bundle while the bundle URL and the cache folder stay the same. A render with another source loads from that source and checks its file against the pin. A warm render no longer reads, hashes and inflates the bundle in its worker. The cost of this work per render was 15.1 ms for `math`, 6.2 ms for `diagrams` and 4.3 ms for `science`. It was 5.0 ms for `tikzlibs`, 4.6 ms for `tikzlibs-extra` and 0.7 ms for `color`. The parent keeps the unpacked files of each bundle that it served until the process ends.
- The scan test (`test/unit/tex-detect-scale.test.ts`) keeps no wall-time bound (limit LIM-26). Two bounds depended on the speed of the runner: 20 s for a 2 MiB scan, and 1 s for the event loop gap. The step count of `src/scan-work.ts` bounds the work of the scan. A state check shows that the scan returns in one turn. The mutation list `test/mutation/tex-scan-work-mutants.json` has a new mutant that makes the state check fail.
- The `3mf` writer joins the vertices of a mesh by position. Before, the mesh of the build kept two or three vertices at each sharp edge, so a cube had 24 vertices and no edge was shared by two triangles. A strict 3MF consumer can reject such a mesh. A cube now has 8 vertices and 12 triangles, and each directed edge is used once with its reverse once. The triangles keep their order and their count.
- The import map of the viewer page escapes each `<` with the six characters backslash, u, 0, 0, 3 and c. The old call replaced each `<` with the same character, because a TypeScript string escape of that kind is the character itself. The map holds pinned constants only, so no page was open to an injection. The escape is a function (`jsonForScript`) with a test on a value that holds `<`.
- Behaviour change: a worker asks its parent to start each browser, and the render settles after the parent read the exit of each browser. Before, a time limit or a crash of the worker left a zombie browser on Linux and macOS. CI measured it under Bun and Node.
- Behaviour change: a direct caller of `renderHtmlPage` gets a job folder of its own and the reap of a worker job, moved to `src/browser/reap.ts`. A `sciengjs-browser-*` folder no longer stays in the temporary folder when the removal of a profile fails.
- Behaviour change: the guard of a recorded browser id reads the command line on each system and requires the job folder. Windows compared the image name only, so a reused id of another `chrome.exe` passed. A check that cannot run no longer kills the bare id.
- Behaviour change: the crash handler of the browser keeps its database in the profile on macOS and Linux (`BREAKPAD_DUMP_LOCATION`). Before, it wrote to the folder of the user account.
- Behaviour change: `HtmlPageResult.blocked` keeps the first 1000 refused addresses, each cut to 2048 characters. A page that sent requests without end grew the list without a bound.

- A render cannot grow the process past `maxMemoryMb` through WebAssembly memory (design invariant I2). The heap limit of a worker does not count WebAssembly memory: a Graphviz graph of 300 nodes with 150 edges each grew the process to about 2.1 GB under a limit of 64 MB, then failed with `E_INTERNAL "[object Object]"`. The worker now refuses each growth of its WebAssembly memories past the limit and rejects with `E_LIMIT` that names the limit; the same graph now ends with `E_LIMIT` and a peak process RSS of 169 MB to 190 MB. A thrown value that is not an `Error` (an object, a string, a number, `undefined`, an Emscripten `ExitStatus`) gives a message that names its kind and its content, at both places where an error crosses the worker boundary.
- The native Mermaid parsers read each line in linear time (design invariant I4). A message line with a long run of blanks, as in `A->>` plus 40000 blanks plus `x`, took about 5 s of worker time and then rejected; the expression split the run of blanks in each possible way. A line whose rest held a CR, U+2028 or U+2029 after a run of blanks had the same cost in eight more expressions: the sequence note, participant, block, branch and unsupported-block lines, the class relation and the state transition. One forward reader (`src/mermaid/line-reader.ts`) now reads these lines and counts its steps through `src/scan-work.ts`. A test proves the count at two sizes 8 times apart for each shape. Each line parses as before: 22000 generated lines give the same model and warnings, and the Mermaid corpus gives the same bytes.
- A math source whose `\ce` and `\pu` arguments hold more than `maxChemChars` characters in sum rejects with `E_LIMIT` that names the bound (design invariant I4). mhchem pays a cost that grows with the square of the argument length: a `\ce` argument of 4000 characters took 1.0 s to 2.7 s and one of 8000 took 3.8 s to 7.2 s. With the default of 1000, the worst measured source renders in 1.3 s to 2.0 s.
- A deep nest in a source rejects with E_LIMIT that names the bound of 256 levels (design invariant I3). Before, a SysML source of nested packages, a Mermaid sequence of nested blocks, a math source of nested groups, fractions, `\left` pairs or environments, and an html page of nested elements failed with E_INTERNAL "Maximum call stack size exceeded", some after 15 to 50 s of CPU, and nested html lists ran into E_TIMEOUT. Each stage checks the depth in one linear pass before its recursive walk; html is checked before the HTML parser, which itself takes a time that grows with the square of the depth. The descendants walk of the html converter is linear. A full call stack from any code in the worker maps to E_LIMIT.
- The image fetcher of `html` to `md` refuses each address that is not public, from one table (`src/html/address.ts`, design invariant I5). The old check took 21 such addresses as public, for example 100.64.0.1 (CGNAT, the range of Tailscale), 198.18.0.1, the three test nets, multicast, 240/4, 64:ff9b::a9fe:a9fe (NAT64 to 169.254.169.254), 2002:a9fe:a9fe::1 (6to4) and ::127.0.0.1. An IPv4-mapped and a 6to4 address are checked on their IPv4 address. A host name is resolved once, by the lookup of the connection, so the connection uses the address that passed the check. The lookup is inside `imageTimeoutMs`: a lookup that never answered held the download past its limit. The remote images of one page download at most 4 at a time, so a stalled host costs one image its limit and gives a warning, and the other images still download.
- The public call has one contract (design, "The contract of the public call"). `loadConfig` checks each configuration value from each source for its type and its range, and the message names the key, the range and the value. `timeoutMs` and `imageTimeoutMs` are at most 2147483647: a longer value gave a timer of 1 ms, so a render with `timeoutMs` 3000000000 failed with E_TIMEOUT at once. `maxMemoryMb` is at least 16: a value of 1 or 2 ended the whole host process (exit 3, "GC during deserialization") under Node. An unknown call option key, and a configuration that is not an object, reject with E_CONFIG. `render` reads the request once before a worker starts: `render(null)`, a getter that throws, and options that are not a plain object or that hold a function or a symbol reject with E_INPUT. Before, they gave a raw TypeError, a raw DOMException with a job folder left in the temporary folder, or no error. Each other thrown value maps to E_INTERNAL. A png scale that gives a side under 1 pixel rejects with E_INPUT, where it gave E_INTERNAL. Each timer of `src` goes through `src/timer.ts`, and a test scans `src` for each other timer call.
- A render keeps its error code, and leaves no browser and no job folder, when the list of processes fails in the reap. A CI run of the Windows job showed the fault. The PowerShell listing hit its 30 second limit and the reap threw before any kill. A render that ended with `E_LIMIT` then rejected with `E_INTERNAL` (`cannot reap the browser of the render`). The worker now writes the id and the image name of each browser into its job folder (`browser-<id>.pid`). It removes the record when the browser has exited. The reap kills the recorded ids with their trees, after a check that the id still names the browser, and then removes the folder. The normal path needs no listing. When the folder is still held after half of the wait, one listing runs as a second chance. A listing that fails is a problem and never skips a kill or the removal. A problem of the reap is a warning of a result (`cleanup of the render job failed: ...`), or the `cause` of an error that keeps its code and message. A failure of the cleanup in the worker does not replace a result either, because the parent reaps the job folder. A test with a failing listing was red on `main` and is green now. On POSIX the kill also signals the process group of the browser, and the reap then waits until no process of that group runs (a signal takes effect after the call returns, so a helper process of the browser could still be in the kernel when the render settled). A zombie browser, which nobody reads the exit of after its worker ended, does not count. A worker that does not stop (its `terminate` fails or does not end within `terminateWaitMs`) no longer replaces the code of a render that ended in a rejection: `E_TIMEOUT`, `E_LIMIT` and a typed error keep their code and message, and the failure of the stop is their `cause`. A result still ends in `E_INTERNAL` in that case, because the engine does not deliver a result while the worker can still run. The public render ran under 9 busy loops on 12 logical cores. On `main` it rejected 5 of 12 good renders with `E_INTERNAL`. With this change it rejected 0 of 12. Neither left a folder.
- A killed browser on a loaded machine no longer rejects a good render with `E_INTERNAL` (`the browser did not stop after it was killed`) when the process has already ended. The `exit` event of the browser came seconds late. At the same time `process.kill(pid, 0)` already answered ESRCH. So the wait now asks the system every 100 ms as well. A cleanup that fails no longer replaces the error of the render in a direct call of the browser stage. The first failure of the cleanup becomes its `cause`, and each step of the cleanup runs after a failure of an earlier step. A direct call that cannot remove its profile still rejects, because no parent reaps it. In four failures that were inspected under 9 busy loops, the holder of the profile was the browser process itself. It had exited, with one thread still in the kernel. In one of them a helper that `taskkill /T` had missed was also alive. Such a process ends by itself, after seconds, or after more than 20 seconds under this load. The host sets `profileRemoveMs` for a longer wait. Direct calls under the same load failed in 11 of 18 renders with this change and in 14 of 17 on `main` (three runs each).
- A STEP or IGES file with a length unit that the reader does not convert no longer gives a wrong model without an error. The engine now reads the declared unit before the reader runs. The check reads the bytes of the file in one pass, so its work grows in proportion to the size of the file. It copies into a text only the records that name a unit. A unit that the reader does not convert rejects with `E_UNSUPPORTED`, and the message names the unit. Four kinds of unit reject. An SI prefix from PETA to MEGA made the reader fail with a WebAssembly exception. An SI prefix from PICO to ATTO gave an empty model. An IGES units flag of 0 read as inches. An IGES unit name that the reader does not know read as millimeters, and so did a name in lower case. Fixtures that are written by hand prove the size in millimeters. They cover each SI prefix, the inch, the foot, each IGES flag and each IGES name.
- CI ran no job for seven test files: `tikz-render.test.ts`, `tex-limits.test.ts` and `browser-lifetime.test.ts` (each has a test that skips without a TeX variable), `tex-timeout.node.mjs`, the TeX branch of the smoke test, and `math.node.mjs` and `mesh.node.mjs` (listed in the script `test:node`, not in CI). `tex.yml` runs the first five with the variable set, and the smoke job runs `bun run test:node`. The repo-tools pin of CI moves from 2.8.0 to 2.11.0, and a test checks that each place that names a version names the same one.
- The README, `THIRD_PARTY_NOTICES.md`, `docs/architecture/OVERVIEW.md` and `docs/architecture/DATAFLOW.md` state what the code does. The README holds the counts of the registry (11 input types, 9 output formats and 42 pairs) and a table of the pairs. The notices name each runtime package with its installed version and licence, and each of the 79 packages of the Mermaid licence file under its licence. The xcolor row gives the copyright of `svgnam.def` and `x11nam.def` as their headers state it, and says that no bundle holds `xcolor.dtx`. The two architecture documents describe the svg, tex, browser and mesh stages. A test, `test/scripts/docs-truth.test.mjs`, compares each of these with the code.
- A CAD document with many nested nodes no longer overflows the call stack. The check of the document called itself once for each level of boolean nesting, and the build called itself once for each node. A chain of 5000 `union` nodes with one child each gave `E_INTERNAL` under Node. The message was "Maximum call stack size exceeded". Under Bun, the check threw a bare `RangeError` at 50000 levels. A chain of 3000 `translate` nodes passed the check and then rejected with `E_INPUT` and the text "the solid operations failed". The check and the build now keep their own stack of nodes. No walk over a document uses the call stack in proportion to its depth. So the depth has no limit of its own. The limit `maxCadNodes` bounds it. The bytes of the `glb`, `stl`, `3mf`, `dxf` and `md` outputs do not change.
- Seven test files left temporary folders after a run: the assets folders of four browser test files (3.5 MB each), the cache folders of `tex-core-preload.test.ts`, the folder of `browser-pinned.test.ts` and the cache folders of `texConfig`. Each test now removes its folder, and `texConfig` shares one cache folder that the process removes at exit. The four browser test files share one helper, `mermaidAssets`, in place of four copies.
- The complexity test of the TeX package scan no longer depends on the load of the machine. It compared the scan time of two source sizes, and one run on a shared runner measured 35.5 where the bound was 24. The scan now counts the characters that it reads (`scanWork` in `src/tex/scan-work.ts`). The test checks that the count grows in proportion to the size of the source. A scan that reads too much ends at once, so a quadratic scan fails an assertion and does not wait for a time limit. The test of the preload also checks the count and no longer checks a time. The scan itself gives the same results.
- The SVG output sanitiser removed an animation of a drawing attribute that its list did not hold. For example, `<animate attributeName="r" from="1" to="5" dur="1s"/>` on a `circle` lost its animate element with a warning, because the list of animated attributes held 18 names and not `r`. The list now holds the geometry attributes of a drawing: position, size, radius, path, points, view box and transform. It also holds the presentation attributes: colour, opacity, stroke, fill, font, display, visibility, `clip-path`, `mask`, `filter` and markers. An animation never changes a reference (`href`, `xlink:href`), a style (`style`, `class`), an identity (`id`), an event handler or an attribute of an animation element. The values `from`, `to`, `by` and `values` follow the same URL and CSS rule as the static value of the attribute. The design text now says that the animation elements stay.
- Browser stage: the time limit of the render, `E_LIMIT` or a crash can end the render worker before its own cleanup. Such an end left the browser processes and the profile folder. A page that floods the request guard reached this at the default `timeoutMs`. Affected: all versions since 0.3.0. The parent now makes a job folder for each render, and the worker puts each profile in it. After the worker stops, the parent kills by id each process whose command line holds the job folder, then removes the folder, before the render settles. The worker kills the browser tree while the browser is alive, so no helper process outlives it.
- Browser stage: a page can navigate away before its load event, by a script redirect, a form submit or a meta refresh. Such a page waited for most of the time limit, or rejected with `E_INTERNAL`. Affected: all versions since 0.3.0. Such a page now rejects at once with `E_INPUT`, and the message names the cause. A navigation inside the document still renders.
- `html` to `png`: a `scale` that gives a png of no pixel (for example 0.0001) waited until the time limit. Affected: all versions since 0.3.0. It now rejects with `E_INPUT` before the browser starts, and the message names the option.
- `html` to `pdf`: a user page that held the element `sciengjs-diagram` with an svg got the page size of that svg. Affected: all versions since 0.3.0. Only a page that the engine builds from its own SVG gets the size of the diagram now. A diagram box with a side over 16384 CSS pixels rejects with `E_LIMIT`.
- The time of the TeX package scan grew with the square of the source size. Each unclosed package, library, class or option line made the scan read to the end of the source again. Each unclosed verbatim environment did the same. A 188 KB source stopped the thread of the caller for 18 s. The scan is now linear (128000 unclosed lines in 0.4 s), and it runs only in the render worker, under `timeoutMs`. Affected: 0.10.0 to 1.0.9.
- One `tikz` render could download the core TeX bundle two times. The parent process did not keep the error of a failed load, and the worker loaded the bundle again. The worker now reports the error of the parent load after its package scan, and the time of the parent load counts against `timeoutMs`. Two loads of one bundle at the same time in one thread share one request. Affected: 0.10.0 to 1.0.9.
- The name of a child node of a CAD document reaches the output. Before, the render kept only the name of the root node. Now the nearest named node, from a primitive up to a child of the root, names the faces of the primitive. The `glb`, `3mf`, `html` and `png` outputs carry the name as the name of a material. The other formats carry no face name. A name has at most 256 characters.
- The edge pass of the drawing is linear in the number of edge pieces. Before, the pass tested each piece against every piece kept before it, so the time grew with the square of the number of pieces. Now a grid of the kept pieces limits each test to the pieces near the midpoint. The pieces kept and their order are the same as before.
- A CAD document with a number out of range rejects with `E_INPUT` and the JSON path of the number. Before, a size of 1e12 gave `E_INTERNAL` with a bare number as the message in the `dxf`, `md` and `pdf` renders. The reader now checks each number in one place, before the solid operations. Each number is finite. A length is at most 1e6 mm, and a positive length is at least 1e-6 mm. A node that scale factors, offsets or an extrude scale take beyond 1e6 mm from the origin rejects at that node. A scale that shrinks a solid below 1e-6 mm rejects the same way. A mirror normal has a length from 1e-100 to 1e100. A STEP, IGES or BREP file with a coordinate beyond the limit rejects before the `dxf` build. A WASM failure in a reader is `E_INPUT` and not `E_INTERNAL`. A cone with a bottom radius of 0 builds. Before, it failed with "InvalidConstruction".
- Every writer of the mesh stage writes finite numbers only. Before, a scale of 1e30 on a cube of 1e30 gave a `glb` with `null` as the accessor limits, and an `stl` with Infinity floats. A float32 holds no value over 3.4e38. Now the renders to `glb`, `stl`, `3mf`, `dxf`, `md`, `pdf`, `html` and `png` reject such a value. The error is `E_INPUT` and names the format. The `stl` writer also rejects a vertex index outside the mesh.
- A text source that starts with a byte order mark renders. Before, a CAD document saved by a Windows editor with a UTF-8 byte order mark rejected with `E_INPUT`. The viewer tool then reported an error on each save. `render` now removes one leading U+FEFF from the source of each text input type, before the size check and before the stage. A second mark stays in the source. The bytes of `step`, `iges` and `brep` do not change.
- The `png` render of a CAD, STEP, IGES or BREP model checks the pinned Three.js files before it builds the solid. Before, a missing or changed asset gave its error only after the full build. The build took 4.2 s for a model of two spheres with 400 segments, and 0.5 s for a cube. The render now rejects with `E_STAGE_MISSING` or `E_INTEGRITY` at once. A test proves the order with a build function that must not run.
- A TeX error in a `tikz` source gave a line number that was 2 or more higher than the line in the source. The wrapper added lines. The wrapper adds no line break now, so the line of an error is the line of the source. A `\documentclass` in a comment no longer makes the source a full document.
- `dot` to `svg` wrote characters that XML 1.0 forbids (for example U+0001), and `dot` to `png` then failed with `E_INPUT`. Each such character now becomes U+FFFD with a warning, as in the Mermaid and plot stages.
- The wall check uses profiles across straight cylinders cut from the top. The profiles filter false thin regions at turned notches when each profile and floor is thick enough.
- The minimum wall check filters false thin regions at notches in turned CAD models with orthogonal faces. The report includes the area of each region that the check classifies as thin.
- The wall check and the gap check of the `md` report give the same verdict when the part is turned or moved. The checks cut the sections in a frame that comes from the flat faces of the part. Before, three parts failed when turned. A 10 mm cube with a 3 mm hole turned by [20, 30, 40] failed the wall check. A cup with a 2 mm rim and a slot turned 30 degrees failed the wall check. A pocketed cylinder turned 10 degrees about X failed the gap check. A real 0.5 mm wall, a 0.3 mm slot and a 0.3 mm fin still fail in each position. The section positions of a turned part are on the frame axes.
- The wall check no longer counts a corner of the opening as a wall because of a near concave vertex. An example of such a vertex is a vertex of a hole polygon. A cup with a 2 mm rim and a slot failed the wall check after a turn of 1e-6 degrees.
- The overhang check passes a face exactly at the overhang angle. Before, a 10 mm cube turned 45 degrees about Y failed with 200 mm² by the float rounding of the vertices. The check now allows the rounding bound of each triangle normal, about 1e-4 degrees for a 10 mm face.
- The wall check fails a solid thinner than the minimum wall at each size. Before, a 0.1 mm cube and a 10 mm cube with `minWall` 40 passed.
- The test of `THIRD_PARTY_NOTICES.md` skips an optional dependency that the platform did not install. Before, it stopped on a native package of `sharp` for another platform, and the test failed since the bump of `manifold-3d` to 3.4.1. The notices now name each package that `manifold-3d` installs, with its version and its licence, and the native package of `sharp` for each platform.

### Security

- The viewer reload tool (`tools/viewer/watch.ts`) answers only a request whose Host and Origin are its own loopback address. A request with an Origin that is not the address of the tool, or with a Sec-Fetch-Site other than same-origin or none, gets 403, as a request with a foreign Host did before. A page on another site, or on another port of the loopback address, can no longer read the viewer page or its revision. A request with no Origin and no Sec-Fetch-Site (curl, the address bar) still passes. This changes the behaviour of the tool for a cross-origin request only.
- Browser stage: a page could send UDP datagrams through WebRTC (STUN and TURN), also from a fresh iframe window. The launch flag `--force-webrtc-ip-handling-policy` did not stop them on the tested browser build. Affected: all versions since 0.3.0. The browser now starts with `--webrtc-ip-handling-policy=disable_non_proxied_udp` and `--disable-quic`. As a second layer, a script removes the WebRTC interfaces and `WebTransport` before each document of a page, a frame or a pop-up runs. A test for each egress route renders a page through the public render against a TCP and a UDP listener on 127.0.0.1 and sees no connection and no datagram.
- Browser stage: the engine builds a page from its own SVG for the pdf of dot, math, plot, sysml, tikz, CAD and native Mermaid. That page now has a Content-Security-Policy, in a `meta` element and as a response header. The policy is `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`. No script runs and no resource loads, also when an SVG gets past the sanitiser. A user page of `html` gets no such policy, because it can need script. The request guard and the launch flags stay the control there.
- A `\special` in a `tikz` source could write any markup into the SVG output. The specials are `dvisvgm:raw`, `rawdef`, `rawput` and `color`. The markup could be a script, an event handler, a script-scheme or remote reference, an `image` or a `foreignObject`. In `tikz` to `pdf` the script ran in the browser stage. The TeX stage now gives the whole SVG to the shared output sanitiser (`sanitizeSvg`). Its allow-list now holds the animation elements of the pgf driver, and an animation may change only a drawing attribute. A value with a backslash goes through the CSS check, so a CSS escape cannot spell `url(`. The drawing markup of the pgf driver keeps its bytes. Affected: 0.10.0 to 1.0.9.
- The TeX bundle download read the whole body and wrote it to the cache folder before the size and sha256 check. The download now stops at the pinned size, checks the body in memory, and writes and renames a file only for a body that matches its pin. Affected: 0.10.0 to 1.0.9.
- `dot` to `svg` and `pdf`: a DOT `fontname`, `labelfontname` or HTML-like `FACE` value could close its SVG attribute and write elements, event handlers and a `<script>` into the SVG. Affected: `dot` to `svg` in all versions since 0.1.0 (Graphviz writes a font name with no escape). In `dot` to `pdf` the script ran in the browser stage. Affected: all versions since 0.3.0. The graph stage now removes a font name that holds a character other than a letter, a digit, a space or `, . _ + -`, with a warning.
- `mermaid` to `svg` through the browser stage kept remote references in node labels: `<img src>`, CSS `url()`, `<form action>` and `<video>` sources. Affected: all versions since 0.3.0. A `dot` hyperlink kept a `javascript:` URL. Affected: all versions since 0.1.0. A `plot` colour kept a remote `url(...)` in a `fill` or `stroke` attribute. Affected: all versions since 0.5.0. An `http` or `https` hyperlink on `a` stays: the design allows it as a click-only link.
- One text escape (`escapeXml`) and one output sanitiser (`sanitizeSvg`, `src/svg/safe.ts`) now cover the SVG of the graph, Mermaid, SysML and plot stages. The sanitiser reads the SVG as strict XML 1.0, keeps only allow-listed elements, attributes, URLs and CSS, and rejects markup that is not well-formed with `E_INPUT`. A clean SVG keeps its bytes.
- The lockfile moves `glob` from 14.0.3 to 14.0.6 and `minimatch` from 11.0.4 to 11.0.8. Both come in through `@mathjax/src`, `mj-context-menu` and `rimraf`. This clears the high advisory GHSA-cf2h-pxjq-68xw and the advisories GHSA-c859-jr93-m5j4, GHSA-hqmv-qgp3-jx75 and GHSA-qxr8-q827-836c. No range in `package.json` changes.
- One low advisory remains: KaTeX GHSA-238p-pmpm-9mq7. `mermaid` 11.17.2, a dev dependency, requires `katex` `^0.16.47`, and the fix is in 0.18.2.

## [1.0.9] - 2026-12-03

### Security

- The `trials/t3-tex` trial pins `underscore` to `^1.13.8` through `overrides`. `jison` 0.4.18 reaches `underscore` 1.1.x through `nomnom`, and no `jison` release fixes it. This clears the high advisory GHSA-qpx9-hpmf-5gmw. A smoke test loads `nomnom` and `jison` and generates a parser.

### Added

- The `pdf` drawing of a `cad` document gives a callout for each round hole whose axis is the X, the Y or the Z axis. The engine finds the holes from the mesh of the solid: a closed ring of wall triangles on one circle with normals toward the axis. The callout reads `Ø8 THRU` for a through hole and `Ø3 x 3` (diameter, depth) for a blind hole, with the diameter rounded to two decimals. Equal holes share one callout with their count, for example `2X Ø4 THRU`. The callout is in the view where the hole is a circle. A hole with its axis off the three axes, a square pocket and a pin get no callout.
- The `pdf` drawing of a `cad` document draws the feature edges of each view. A feature edge is an edge where two faces meet at more than 30 degrees, or a silhouette edge of the view, so the sides of a round hole show across its axis. A visible edge is a solid line. A hidden edge is a dashed line of 0.25 mm. A hidden line under a visible line is not drawn. A blind hole, a pocket or a step inside the outline is now visible. `src/mesh/edges.ts` holds the edge finder and the visibility test. The mutation audit `test/mutation/mesh-edges-mutants.json` kills 12 of 12 mutants, with 4 equivalent mutants excluded.
- A fixture gallery renders every corpus fixture through the public render and writes one HTML page of the results: `bun test/corpus/gallery.ts --out <folder>`. The page shows each image, the error of each rejection and the reason of each skip.

### Changed

- Three tests no longer fail the 5 s default timeout under load. The glb unit test and the DFM hairline test now hold one render each, because each render starts a worker with a cold OpenCascade (0.45 to 1.1 s alone). The gallery command line test runs a child process (1.7 s alone) and has a 30 s limit.
- The README roadmap gives the release of the math stage (0.4.0) and of the tikz input type (0.10.0). It said "built" and "built (unreleased)".
- `docs/ROADMAP.md` lists the work that is planned and not started: viewer reload, hidden and interior edges in the cad drawing, and turned models with a notch in the design-for-manufacture report. The README links to it.

### Fixed

- The review page of the Mermaid corpus (`docs/analysis/i3-mermaid-corpus.html`) shows the approval state of `approval.json`: 9 of 9 sources approved. The page was not written again after the approval and showed 0 of 9.

## [1.0.8] - 2026-11-06

### Added

- `step`, `iges` and `brep` files render to `dxf`: a 2D drawing of the solid in the X-Y plane. The outline is the default; the option `z` gives a section. Coordinates are in millimeters.
- `cad` documents render to `pdf`: a one-page third-angle drawing on A4 landscape.
- The drawing has three views, three dimensions, a title block and the option `title`.
- The views come from one solid build. The browser stage prints the drawing, so the render needs a browser.

### Fixed

- A PDF made from one SVG has one page. The `dot`, `mermaid`, `sysml` and `math` PDFs had a second, blank page. The page drew the SVG inline, so the line under it made the content taller than the page. The page now draws the SVG as a block.

## [1.0.7] - 2026-11-06

### Added

- The `md` report of a `cad` document gives a third check, the minimum gap. A closing of each of the 32 sections on each axis fills each gap narrower than `minGap` (default 0.5 mm). The gaps are slots, holes and clearances between parts. A gap open to the edge of the model also fills. The report lists the narrow sections under `## Narrow gaps`. `measureCad` takes `minGap` as a fourth argument. `CadMeasures` has `narrow`.

### Fixed

- The wall check and the gap check of the `md` report no longer fail a model that is turned off the axes. A section that cuts a sharp edge or a vertex of the solid at a slant showed a region narrower than the solid. A 10 mm cube turned 30 degrees about X failed the wall check in 4 of 96 sections. The same cube turned about two axes failed in 48 sections. A corner of any angle does not count. A part near a vertex of the solid does not count when it touches the wide region of the section. A region does not count when the next section holds most of it as a wide region. A thin pin, a short wall and a small separate plate still fail, as on 1.0.6. A turned model with a notch can still show a false thin region.

## [1.0.6] - 2026-11-06

### Added

- `cad` documents render to `md`, a report of the design for manufacture. The report gives the size, the volume and the surface area of the model. The overhang check gives the area that needs support for a print along +Z (option `overhang`, default 45 degrees). The wall check finds the walls thinner than `minWall` (default 0.8 mm): an opening of 32 sections on each axis removes each thin wall. A failed check does not reject the render.

## [1.0.5] - 2026-11-06

### Added

- `cad` documents render to `dxf`, a 2D drawing in the X-Y plane. With no option, the drawing is the outline of the model seen from above. The option `z` gives the section at that height. Each closed contour is one closed `POLYLINE` on layer `0`, in ASCII DXF of release R12, with the coordinates in millimetres. A model with a colour gives a warning. A drawing with no contour rejects with `E_INPUT`. An output over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts. The MIME type is `image/vnd.dxf`. `./mesh` exports `writeDxf` and `drawCad`.

## [1.0.4] - 2026-11-05

### Added

- `cad` documents render to `3mf`. The output is a 3MF Core package that keeps the colours and the names of the model. The writer stores each part without compression, with a fixed date, so the same model always gives the same bytes. The unit is millimeter. An output over `maxMemoryMb` rejects with `E_LIMIT` before the writer starts. The MIME type is `model/3mf`. `./mesh` exports `write3mf`.

### Changed

- If the DevTools socket does not open in time, the error message gives the socket wait time. The message also gives the time from the browser launch to the port file, and whether the browser is still running. Before this change, the message gave only the address. Why: a Windows CI stall of the socket open did not recur, so the next one must report its own cause.

## [1.0.3] - 2026-11-05

### Fixed

- When a browser capture times out after a guard fault, the timeout message names the fault. Before this fix, a fault that came after the capture had the page session went only to the fault list. An example is a refused `Runtime.runIfWaitingForDebugger`. The timeout message did not give the cause.

### Changed

- The two guard-fault tests of `test/unit/browser-capture.test.ts` assert that the message is not the timeout message. The old check `err.code !== "E_TIMEOUT"` also passed for an error with no code.

### Added

- CI runs the two documentation gates of repo-tools in the job "Architecture docs": the architecture documents must match the source graph, and each exported symbol must have a doc comment. A stale count in `docs/architecture/OVERVIEW.md` now fails CI.

## [1.0.2] - 2026-11-05

### Fixed

- The browser stage no longer waits until the deadline when it cannot guard the page. The guard of a new page can fail, for example when the browser refuses `Fetch.enable`. Before this fix, the capture then waited until the time limit and gave only "the page did not load in time". Now the capture rejects at once with the refusal of the browser.
- A browser capture that runs out of time names its step and the time in that step, for example `the capture was at the step "waiting for the load event" for 54.1 s`.

## [1.0.1] - 2026-11-05

### Fixed

- A Mermaid class diagram accepts a one-line class body, for example `class Engine { +render() }`. The text between the braces is the one member of the class, and `{}` gives no member. A brace inside the body still rejects with E_INPUT.

## [1.0.0] - 2026-11-05

The engine has every stage of the design: graph, Mermaid, browser, math, plot, HTML to Markdown, mesh, CAD, SysML and TeX. Each increment gate of the build plan holds. The public API of the package entry points is stable from this version.

### Fixed

- The browser stage no longer fails with `kill EPERM` on macOS after a clean browser close. macOS refuses the group signal with EPERM when only zombies are left in the process group. After the browser exited, the stage treats EPERM as a group with no process left. EPERM while the browser runs is still an error.

### Changed

- A tikz render loads the core TeX bundle once in the main thread. Each fresh render worker gets a copy of the files, so the worker does not read, hash and inflate the bundle again. A warm render takes about 247 ms; 0.10.0 takes about 318 ms. The figures are medians of three alternated rounds of warm renders on one machine.
- A registry entry can have a `preload` that runs in the main thread before the worker starts. The tikz preload runs the package detection first. A source that the detection rejects loads no bundle. A failed preload does not fail the render: the worker loads the bundle itself, so the error codes and their order do not change.
- The worker copy of the files lives in ArrayBuffer memory, as the bytes that the worker loaded did before. The heap limit `maxMemoryMb` measures the same memory as before.

## [0.10.0] - 2026-11-05

### Changed

- The TeX tools `tex-run`, `render`, `run-texware` and `trip-steps` in `tools/tex/` use the runtime of `src/tex/`. Node 22.18 and later and Bun load the TypeScript source. The change deletes the trial copies of the runtime and the trial tests that covered only those copies. The trip test, the e-TRIP gate and the sha256 of `scieng.fmt` do not change.
- `TexHost` and `runProgram` take the options `nameKey` (the key of a file name in the tree) and `ttyNames` (the file names that mean the terminal). The format build and the trip test use a key that keeps the folder part of a name, as they did before.
- A `fontenc` option other than OT1 (for example `\usepackage[T1]{fontenc}`) rejects with `E_UNSUPPORTED` before TeX runs. The message says that the bundle contains only the OT1 encoding.
- `THIRD_PARTY_NOTICES.md` quotes the licence lines of `cmbase.mf` and `hyphen.tex`.
- The TeX build tools of the trials T5 and T6 move to `tools/tex/`. The folder holds the tangler, the Pascal to WASM compiler, the trip and e-TRIP runners and gates, the change files and the format files.
- One `build.mjs` builds the six programs (textrip, etextrip, setprod, pltotf, tftopl, dvitype) and the format.
- The npm package does not ship `tools/`.
- The tests of these tools move to `test/tex-tools/`.

### Added

- The DVI to SVG converter ignores the boxes of glyphs and rules that sit inside a raw group. The raw group has a `transform` attribute (`Specials.transformed()` and the option `transformed` of `dviToSvg`). The pgf driver for dvisvgm moves the text of a picture with such a group. As a result, the DVI position of a glyph is not its place on the page. As a result, the view box of a `tikz-cd` picture was too large. The `dvisvgm:bbox` box of the picture still joins the bounds. The expected SVG files of `tikzcd-square` and `circuit-divider` change.
- The TikZ corpus in `test/corpus/tikz/` holds five samples: a `circuitikz` circuit, a `tikz-cd` square, a `chemfig` phenol, a plain `tikz` triangle and an `mhchem` reaction. Each has an expected SVG and an entry in `approval.json` with `approved: false`. `test/integration/tikz-corpus.test.ts` checks the SVG byte for byte, 0 `<text>`, 0 `font-family`, and the hand-written counts of glyph paths and paths. It skips with a printed reason when `SCIENG_TEX_BUNDLE_DIR` is not set. The approval assertions fail until the reviewer approves. `test/corpus/regenerate-tikz.ts` writes the expected files and the review page `docs/analysis/i12-tikz-corpus.html`.
- The render-time gate `test/node/tex-render-time.mjs` compares the warm TeX and SVG medians of the circuit (20 warm renders) with the T6 number of the runtime. The budget is the T6 number times 2.5, plus 50 ms (`test/support/tex-render-budget.json`). The method and variance are in `docs/analysis/i12-render-time-gate.md`. The workflow `tex.yml` runs the gate and the corpus test on each leg. The workflow now builds the bundles on the Bun leg too and installs Bun on each leg.
- The `tikz` input type renders to SVG, PNG and PDF: `tikz:svg` through the tex stage, `tikz:png` through resvg, `tikz:pdf` through the browser stage. A bare picture goes into a `standalone` document with the class option `dvisvgm`. The package export `./tex` and the settings `cacheDir` and `texBundleUrl` of the backends are new.
- The bundle manager `src/tex/bundles.ts` loads a bundle from `cacheDir` and hashes it on every load. It downloads `<texBundleUrl><file>` over https, http or `file:` when `allowNetwork` has `tex-bundles`. The write goes through a temporary file and a rename. The bundle manager deletes a wrong file and rejects with `E_INTEGRITY`. A bundle that is not cached, with the download off, rejects with `E_STAGE_MISSING` that names the bundle and the URL.
- The bundles `core`, `diagrams`, `science` and `math` build with `node tools/tex/bundles.mjs`. Each bundle is one SCTB1 file: sorted names, no time stamp, raw deflate level 9. The pinned list is `src/tex/bundles.json` (core 9383293 bytes, diagrams 71534 bytes, science 90196 bytes, math 721870 bytes). The core bundle also holds the engine files and `scieng.fmt`. The archives of the extra bundles are pinned in `tools/tex/config.json` with sha256 values that match the sha512 `containerchecksum` of `texlive.tlpdb`. THIRD_PARTY_NOTICES.md has the licence table.
- The file list of each bundle comes from rendering one sample per bundle (`tools/tex/samples`) and recording the tree files that the run reads (`tools/tex/record-bundle-files.ts`). The core bundle also holds every Computer Modern TFM and PFB file, so each text and math size has an outline.
- The CI job `tex` builds the bundles on the Node legs. The job fails when a bundle differs from `src/tex/bundles.json`. The job uploads the bundles in the `tex-build` artifact.
- The smoke test checks the `./tex` export. It renders a TikZ picture when `SCIENG_TEX_BUNDLE_DIR` names a bundle build, and prints which check it ran.
- The integration test `test/integration/tikz-render.test.ts` renders the circuit and a `tikz-cd` source through `render` with `texBundleUrl` set to a local bundle build. It skips with a printed reason when `SCIENG_TEX_BUNDLE_DIR` is not set.

- Package detection of the TeX stage is in `src/tex/detect.ts`. `detectBundles(source)` reads package lines, `\usetikzlibrary`, environments and commands, and returns the bundles (`core` first) and the packages. It blanks comments, verbatim bodies and `\verb` text before the scan. A package with the GPL as its only licence rejects with `E_UNSUPPORTED`, and the message gives the replacement. A package that no bundle holds rejects with `E_UNSUPPORTED`. The method follows the Upmath templater (MIT), credited in `THIRD_PARTY_NOTICES.md`.
- The workflow `tex.yml` builds the programs, runs the trip test and the e-TRIP gate, builds `scieng.fmt` and checks its sha256 and the pgf driver. It runs on Linux, Windows and macOS with Node 22, and on Linux with Bun 1.4.4. It uploads the artifact `tex-build`.
- The runtime of the TeX stage is in `src/tex/`. It holds the virtual file tree, the host functions of the WASM engine, the run function and the render. It also holds the DVI reader, the Type 1 and TFM readers, and the reader of the dvisvgm specials. The stage is not in the registry yet, and no package export names it.
- The virtual file tree holds only the files that a caller puts in it. A name that escapes the tree makes the open fail and the host records the name. The names are a `..` segment, an absolute path, a drive letter and a UNC path. Writes stay in memory.
- The engine has no import that starts a program, so `\write18` runs no command. A test shows the text of `\write18` in the log.
- A run that writes more than `maxOutputBytes` to the terminal and to files rejects with `E_LIMIT`. The default bound is `DEFAULT_MAX_OUTPUT_BYTES`, 64 MiB; a caller can set it from `maxMemoryMb`.
- The run function takes `timeoutMs`. The host reads the clock at each file call and rejects with `E_TIMEOUT`. A source that loops with no file call, such as `\def\a{\a}\a`, ends when the render worker ends. A Node test shows that the render worker ends such a loop. Bun does not end a worker that sits in a WASM loop.
- The render of `circuit.tex` with the runtime gives the SVG of the T6 trial (sha256 starts with `f3896ab85341d476`, 10 glyph paths, no `<text>`). The test needs a build folder in `SCIENG_TEX_BUILD_DIR` and skips with a printed reason without it.
- The mutation list `test/mutation/tex-mutants.json` covers the DVI, Type 1, TFM and specials readers. It kills 147 of 147 non-equivalent mutants, all by an assertion. It excludes 6 equivalent mutants.

### Removed

- The workflows `trial-t5.yml` and `trial-t6.yml`.

### Fixed

- The Type 1 reader of the T5 trial started a flex curve at the end point of the flex. The port starts a flex at the point before the end point. The T6 SVG hash does not change.
- A DVI `pop` with an empty stack rejects with a clear message.

## [0.9.0] - 2026-11-05

### Added

- The input type `sysml` reads a subset of the SysML v2 text notation. The subset holds `package`, `part def`, `part`, `attribute`, `port def`, `port`, `connect`, `interface def`, `interface`, `requirement def`, `requirement`, `satisfy`, `:>` and comments. The pairs `sysml` to `svg`, `png` and `pdf` render through `render()`.
- The option `view` selects the block definition view (`bdd`, the default), the internal block view (`ibd`, with the option `root`) or the requirements view (`requirements`). Each view becomes DOT and goes through the graph stage.
- A construct outside the subset rejects with `E_INPUT` and the line. With `lenient`, the engine skips a statement with an unknown keyword and gives a warning.
- The `./sysml` subpath exports the tokenizer, the parser, the option reader, the views and the SVG render.
- The SysML corpus holds 8 samples with expected SVGs. The review page is `docs/analysis/i11-sysml-corpus.html`.

### Changed

- The DOT text helpers (`sourceText`, `xmlSafe`, `escapeDot`, `escapeRecord`) move to `src/graph/text.ts`, and `inputError` moves to `src/errors.ts`. The SysML stage does not import from the Mermaid stage. `sourceText` replaces the copy `dotSourceText`.
- Four test files use the `rejection` helper of `test/support/rejections.ts` in place of their own copies.
- COMPONENTS.md describes each module of the math, plot, html and browser stages, with the exported signatures. API.md lists the `./math`, `./plot`, `./html` and `./browser` subpaths.

### Fixed

- The mutation runner gives the text of a mutant the line ends of its file. A mutant with a line break was invalid on a checkout with CRLF line ends.

## [0.8.0] - 2026-11-04

### Added

- The input type `cad` reads a CAD document: a CSG model in JSON. The pairs `cad` to `glb`, `stl`, `html` and `png` render through `render()`. The engine reads the document as data and runs no code from the document.
- The nodes of a CAD document are `cube`, `cylinder`, `sphere`, `polyhedron`, `rectangle`, `circle`, `polygon`, `extrude`, `revolve`, `union`, `difference`, `intersection`, `translate`, `rotate`, `scale` and `mirror`. Each node can have a `name` and a `color`.
- The solid operations run through `manifold-3d` 3.2.1 (exact pin, Apache-2.0). Version 3.2.1 is the newest release with no npm dependencies. Version 3.5.4 installs about 30 MB of packages for its command-line tool, `sharp` included.
- The `./mesh` subpath exports `cad`, the builder functions, which write the same document from a TypeScript program. It also exports `parseCadDocument`, `checkCadDocument`, `buildCad`, `writeStl` and the node types.
- The configuration keys `maxCadNodes` (default 10000) and `maxCadFacets` (default 2000000). A document over the node limit, or a facet estimate over the facet limit, rejects with `E_LIMIT` before the solid operations start. Each operation result is checked again.
- A bad value in a CAD document rejects with `E_INPUT`. The message gives the JSON path of the value. A polyhedron with inward faces and a clockwise polygon also reject with `E_INPUT`.
- The faces keep the colour of the primitive that made them. STL holds no colour, so a coloured model gives a warning in STL.

### Changed

- The backend settings of the tests come from one helper, `test/support/settings.ts`, in place of five copies.
- The README lists every runtime dependency and the mesh and CAD inputs. COMPONENTS.md and API.md describe the mesh stage.

### Fixed

- `manifold-3d` 3.2.1 reads a number as the top scale of an extrusion as `[n, 0]`. The build always passes both components.

## [0.7.1] - 2026-11-05

### Added

- The package exports `BINARY_INPUT_TYPES`, the input types whose source is bytes. An adapter reads a file of these types as bytes, not as text.

## [0.7.0] - 2026-11-04

### Added

- The `./mesh` subpath reads STEP, IGES and BREP files through `occt-import-js` 0.0.23 (exact pin). The pairs `step`, `iges` and `brep` to `glb` render through `render()`. The option `linearUnit` takes `millimeter` (default) or `meter` for STEP and IGES. BREP takes no option. Each colour of a face becomes one material. Faces without a colour use a default grey material. The WASM module loads once per process.
- The package exports `readCad()` and `writeGlb()` from `./mesh`.
- A `glb` render rejects with `E_LIMIT` when its peak memory estimate is over `maxMemoryMb`. The estimate is the bytes of the positions, the normals and the indices, times four copies. Geometry over 4 GiB also rejects with `E_LIMIT`.
- `writeGlb()` leaves out a mesh without triangles, so the file holds no unused accessor. Input with no triangle at all rejects with `E_INPUT`.
- The material colours are linear, as glTF requires. `occt-import-js` already converts the sRGB colours of a STEP file to linear values, so the writer does no conversion. A test checks the linear values of the coloured STEP sample.
- The test reader of glb files checks more. It checks the chunk order, the JSON space padding and the BIN zero padding. It checks unit normals, one material per colour, the scene and the nodes. Each accessor, buffer view and material must be used.
- The mutation audit of the glb writer and the glb limit is in `test/mutation/mesh-glb-mutants.json`. An assertion kills all 46 non-equivalent mutants. Three mutants are equivalent.
- The smoke test renders a BREP sample to `glb` from the installed tarball under Node. `test:node` runs a mesh test against `dist/`.
- The pairs `step`, `iges` and `brep` to `html` render a viewer page. The page embeds the `glb` as base64 text. It loads Three.js 0.187.0 (exact pin, MIT) from six pinned CDN URLs. Each URL has a subresource integrity value in an import map and in a modulepreload link. The page has orbit controls, section planes on the three axes and an exploded view. A normal browser requests only the pinned modules.
- The pairs `step`, `iges` and `brep` to `png` render the viewer page in the browser stage. The client fulfils the pinned Three.js URLs from the assets folder, so no request leaves the process. The options are `width`, `height`, `scale` and `linearUnit`. The png page has no control panel.
- The build copies six Three.js files into `assets/`. `THIRD_PARTY_NOTICES.md` names Three.js. The licence text is in `assets/licenses/MIT-three.txt`. The module `three.module.js` needs `three.core.js` by relative path, so six files are pinned, not five.
- The browser stage option `awaitReady` waits for `window.__sciengDone` and then takes a plain screenshot. The client now answers a pinned URL with an `Access-Control-Allow-Origin` header, because a module script is a cross-origin request.
- The page checker of the tests fulfils pinned URLs from memory with the option `pinned`. The PNG reader of the tests also reads RGB images.
- The smoke test checks that the tarball ships the six Three.js files and renders a BREP sample to `html`. `test:node` renders the same sample to `html` against `dist/`.
- A test renders a STEP part of 1,793,282 bytes (`linkrods.step` of OpenCascade, LGPL-2.1) to `glb` inside the default timeout and checks its 8,772 triangles. The part is not in git. CI downloads it from the pinned URL in `test/corpus/mesh/large.json` and checks its SHA-256. Without the file, a local run skips the test and CI fails it.

### Fixed

- The browser test of html to md in `test/unit/html-md-render.test.ts` has a timeout of 30 s. A headless browser start on a CI runner can take more than the 5 s default of `bun test`.

## [0.6.0] - 2026-11-04

### Added

- The `html` to `md` pair renders through `render()`. The render returns the Markdown and the images in `assets`. The option `downloadImages: true` saves each image as `image-N.<ext>`. A remote image is fetched only when `allowNetwork` is `tex-bundles,images`. A data: image needs no network. The option `browser: true` reads the DOM after the page scripts run, through the browser stage.
- `capabilities()` reports `html` to `md` as ready in the `html` stage.
- A remote image download of html to md accepts http and https only. It follows a maximum of three redirects. Each hop must resolve to public addresses only. The connection uses only an address that passed the check, so a DNS answer that changes after the check is refused. The reply must have an `image/*` type. The new keys `imageTimeoutMs` (default 15000) and `maxImageBytes` (default 10485760) set the limits. A refused image keeps its URL and gives a warning.
- html to md escapes a block marker at a line start, `$` in text, and `&` before an entity form. It writes the blocks of a list item under the item. It escapes `|` in a table cell, also in a code span. It wraps a link destination that has a space or a parenthesis in `<...>`.
- The images and the SVGs of one page use one asset counter, so no two asset names are equal. Only an image that the Markdown shows is downloaded.
- The `render` result carries an `assets` list for extra files, for example images.

- The `./html` subpath converts HTML to GitHub Flavored Markdown with `htmlToMarkdown()`, through `parse5` 8.1.0. A `data-scieng-source` block becomes a fenced block of its exact source. MathML TeX becomes `$…$` or `$$…$$`. `convertHtml()` also returns the inline SVG assets, linked as `image-N.svg`, with the `assetPrefix` option.

### Fixed

- The browser gate `attribution-control` no longer races the process sampler. The child process stays alive until the gate stops it, and a 60 s deadline bounds the wait. Before, a slow first sample on a Windows runner let the child exit at its 15 s timer. The gate then failed with no fault in the engine.

## [0.5.1] - 2026-11-04

### Fixed

- A plot trace with no colour takes the default Plotly colorway entry of its trace index. Before, every such trace and its legend swatch used one blue, so the magnitude and the phase of `bode()` had the same colour.

## [0.5.0] - 2026-11-04

### Added

- The `plot` stage draws a chart from a JSON text with the keys `data` and `layout`, a subset of the Plotly figure format. It renders to `svg`, `png` and `html`. The `svg` and `png` outputs are built in and make no request. An unsupported key rejects with `E_INPUT` and its path. The option `lenient` skips the key and gives a warning.
- The `html` output draws the figure with Plotly 4.2.0, the pinned build. The page loads the build from a CDN with a subresource integrity hash. The package does not ship Plotly.
- The `./plot` subpath exports the control helpers `bode`, `step`, `impulse`, `nyquist`, `poleZero` and `rootLocus`. Each takes a transfer function `{ num, den }` and returns `{ figure, numbers }`. Each helper computes every point from the model.
- `THIRD_PARTY_NOTICES.md` lists the Plotly build (MIT).
- The plot reader rejects a top-level key other than `data` and `layout`. It rejects the axis names `xaxis1`, `xaxis0` and `xaxis01`, and an axis key outside the grid.
- The plot reader accepts a `tickformat` of `.Nf` only, with N from 0 to 20. It rejects a `dtick`, `width` or `height` of zero or less. The plotter errors name the full key path.
- One plot axis has 1000 ticks at most. A larger `dtick` count rejects with `E_INPUT`.
- A tick label with more than 20 decimals uses exponent form. A log axis with too many decades shows major ticks only.
- Text labels are not cut by the clip path of the traces. The `html` page has a title and a viewport meta element.
- `polynomialRoots` gives an exact root at 0 for each trailing zero coefficient, and rejects with `E_INPUT` when the roots do not converge. A repeated root, for example of `(s+1)^20`, is accepted when each residual is rounding error. A root at 0 does not set the frequency range of `bode` and `nyquist`.
- `step` measures the peak and the overshoot in the direction of the final value. It gives `null` for each number of a system that is not stable, and a `null` peak time for a response with no peak. `StepNumbers.peakTime` is `number | null`. The settling time is interpolated.
- `nyquist` refines the least distance to -1 by golden-section search.
- The control helpers reject with `E_INPUT` instead of returning a value that is not finite.
- The corpus files keep their bytes on every system (`test/corpus/** -text`).

## [0.4.0] - 2026-11-04

### Added

- The math stage renders LaTeX math to `svg`, `png` and `pdf`. The stage uses `@mathjax/src` 4.1.3 and writes a standalone SVG with the glyphs as paths. The SVG has no text element and no font reference. The `\ce{}` command works through the mhchem package of the build. The `png` takes the option `scale`, as the `dot` and Mermaid `png` do. The `pdf` needs a browser. Without one, it rejects with `E_STAGE_MISSING`.
- The `./math` subpath exports `mathToSvg`.
- The math stage rejects a TeX package that the build does not hold with `E_UNSUPPORTED`, and a TeX input error with `E_INPUT`. A `\require` of a held package has no effect.
- The math stage rejects a character that the math font does not hold with `E_UNSUPPORTED`, and names the character and its code point. Such a character no longer becomes system-font text.
- The mhchem arrows `<-`, `<->`, `<=>`, `<=>>`, `<<=>`, `<-->` and the labelled arrows such as `->[x]` draw as paths. Each one uses a standard arrow glyph of the bundled math font.
- A Node test renders math from the built package to `svg` and `png`. The README shows a math example.

### Fixed

- A `<`, `&` or `"` in the TeX source made the math SVG invalid XML, and the `png` rejected with `E_INPUT`. The math stage now writes the SVG with the XML serializer, which escapes the attribute values.
- The third-party notices list `commander` 14.0.3 (MIT) and `lru-cache` 11.5.3 (BlueOak-1.0.0), which `@mathjax/src` installs.

## [0.3.2] - 2026-11-03

### Fixed

- Fix `E_INTERNAL` render rejections under `node --test` and `node --input-type=module -e`. The render worker gets no `execArgv` key when no flag is removed. When a flag is removed, the worker gets the filtered `execArgv` list. If the Worker constructor throws `ERR_WORKER_INVALID_EXEC_ARGV`, the code constructs the worker again with an empty `execArgv`.

## [0.3.1] - 2026-11-03

### Fixed

- A render from `node --input-type=module -e` rejected with `E_INTERNAL`: the render worker inherited `--input-type` from the parent and could not load its entry. The worker now gets the parent's execArgv without the input and mode flags (`--input-type`, `-e`/`--eval`, `-p`/`--print`, `-i`, `-c`). Other flags, such as `--conditions` and `--enable-source-maps`, still pass to the worker.

## [0.3.0] - 2026-11-03

### Added

- Mermaid types other than class, state and sequence (for example flowchart and gantt) render through the browser stage, to svg, png and pdf. The pinned Mermaid 11.17.2 build ships in the package. The browser stage serves it to the page from the package bytes. Without a browser path these reject with `E_STAGE_MISSING`. Only a first word in the list of other Mermaid types routes to the browser stage. The router skips directives and front matter and never throws, so `lenient: true` still applies to the native types, and an unknown header rejects with `E_INPUT`.
- The engine holds the SHA-256 of the pinned Mermaid build. A copy with a different hash rejects with `E_INTEGRITY`. A page that cannot load the pinned build rejects with `E_INTERNAL`, not `E_INPUT`.
- A Mermaid `png` takes the option `scale` on both paths (above 0, not more than 8). The browser path sizes the page from the `viewBox` of the diagram, so a wide diagram is not clipped. The `svg` of the browser path has an explicit `width` and `height`.
- `capabilities` has an optional `note`. The Mermaid `svg` and `png` pairs note that types other than class, state and sequence need the browser stage.
- `THIRD_PARTY_NOTICES.md` lists the licences of the packages inside the pinned Mermaid build. `assets/licenses/mermaid-bundle.txt` holds their licence texts. `scripts/mermaid-licenses.mjs` writes that file.
- The formats `pdf` for `dot`, `mermaid`, `math`, `tikz`, `plot` and `sysml` list the browser stage. `dot` to `pdf` and `mermaid` to `pdf` are built in.
- The browser stage draws a page that reports its result: svg, png (a clip of the diagram) and pdf.
- The subpath `./browser`: a Chrome DevTools Protocol client over the built-in `WebSocket`, with no npm dependency. Each start uses a new temporary profile and runs headless. Each start uses the forced flags: a refusing proxy, the loopback bypass list, a DNS block and the WebRTC policy. Other flags stop the background requests of the browser. The client never passes `--no-sandbox`. The `Fetch` domain refuses each page request, except the page itself. The client attaches each frame in another process, each worker and each pop-up before it runs, and intercepts its requests. The load wait uses the loader of the navigation.
- The formats `html` to `png` (a screenshot of the page at a given width, height and device scale) and `html` to `pdf` (`Page.printToPDF`). Both need the browser stage. The browser path comes from `SCIENG_BROWSER` or the `browser` key. Without it, both reject with `E_STAGE_MISSING`, and `capabilities` reports them as not ready.
- The browser profile, the proxy and the browser process tree are removed before a render returns, on the success path and on each failure path. One deadline covers the cleanup. Each DevTools request has a deadline, so a page that does not stop rejects with `E_TIMEOUT`.
- The `html` to `png` options have limits: width and height to 16384, scale to 8, and 64 Mi device pixels. The warnings of refused requests stop at 50. Each URL is cut to 200 characters, and its control characters are escaped.

### Changed

- The browser gates run in CI on each system under Bun and under Node 22 (`test/node/browser-gates.mjs`). They sample the browser process tree during each render. They check that no socket leaves the host and that no process carries the sandbox-off flag. They also check a 4000 by 3000 screenshot. On Linux the gates run in a network namespace with only loopback, with a negative control. A positive control holds one loopback connection open, so the socket sampler must find it on each system. On macOS the sampler gives lsof one `-i` option, because `-a` ANDs two `-i` options and then lsof selects no socket. On Windows one PowerShell session takes all the samples, so at least 5 samples land during the large render.
- The refusing proxy of the browser stage handles socket errors. A reset from the browser no longer ends the process.
- The smoke test imports the `./browser` subpath. It no longer checks that the subpath is absent.
- The test page checker starts the browser with the forced flags of the browser stage and a refusing proxy. A test fails when a file in `src/` or `test/` names the flag that turns the sandbox off.

## [0.2.0] - 2026-11-03

### Added

- The `mermaid` input draws `classDiagram`, `stateDiagram-v2` and `sequenceDiagram` to SVG and PNG with no browser. A class diagram and a state diagram go through the graph stage. A sequence diagram has its own layout: one column for each participant and one row for each message.
- The option `lenient` for the `mermaid` input. A line outside the grammar rejects the render with `E_INPUT` and the line number. With `lenient: true`, the parser skips the line and the render gives one warning that names the line.
- The subpath `./mermaid`: the Mermaid parsers, the DOT builders, the sequence layout and the SVG render.
- The Mermaid corpus: nine sources and their expected SVG files. The approval manifest lists each expected file as approved by a maintainer.
- `assets/licenses/MIT-viz-js.txt`, the MIT licence text of the `@viz-js/viz` wrapper. The npm package of the wrapper does not ship this file. `THIRD_PARTY_NOTICES.md` names `assets/licenses/MIT-viz-js.txt`. `.gitattributes` stores the files of `assets/` without line-ending conversion.

### Changed

- The smoke test imports the `./mermaid` subpath and renders the three diagram types from the packed tarball. It checks that a flowchart rejects with `E_UNSUPPORTED`.
- The raster cap test uses one row of 1.5 billion pixels. The former square input drew a 1 GiB buffer without the cap, and the mutation audit timed out on that test.
- The README and the architecture documents describe the Mermaid stage and remove the increment-I0 and increment-I1 status claims.
- The mutation audit gives the full text of each mutant in its report. Each kill names its cause: an assertion, or an error that the code throws. The rejection helpers of the test suite fail as assertions. An assertion kills all 127 non-equivalent mutants.
- The Mermaid corpus test requires a maintainer approval for each expected SVG file. A maintainer records each approval in `test/corpus/mermaid/approval.json`. Nine expected SVG files await approval.

### Fixed

- The `mermaid` input replaces each character that XML 1.0 forbids with U+FFFD. The forbidden characters include a lone surrogate. Before this fix, the SVG kept the character, and the PNG render failed with `resvg cannot read the SVG`.
- The `mermaid` input warns once for each source line that holds a forbidden character.
- A class relation label accepts a colon with no space before it, as in `Driver --> Car: drives`.
- A sequence id accepts a hyphen between name parts, as in `User-1->>Web-2: hi`.
- The page checker starts the browser once before its timed checks. A first browser start on a fresh CI runner can exceed the 20 s start budget and fail a timed check. The warm-up has its own start budget of 60 s. The timed checks keep their 20 s budget.

## [0.1.1] - 2026-11-03

The asset root for bundled use. A bundle of the engine names the folder of its font and its WASM file.

### Added

- The configuration key `assetsUrl`, with the environment variable `SCIENG_ASSETS_URL`. The key names the folder URL that holds the `fonts` folder and the resvg WASM file `index_bg.wasm`. The default is the `assets/` folder of the package. A value without a trailing slash gets a trailing slash. A value that is not a `file:` URL rejects with `E_CONFIG`. A `file:` URL with a host other than `localhost` rejects with `E_CONFIG`. On Windows, such a URL names a network share. A value with a query, a fragment, or an encoded slash or backslash in its path rejects with `E_CONFIG`. A value that the operating system cannot open as a folder rejects the render with `E_CONFIG`. The configuration has nine keys.
- The build copies `index_bg.wasm` into `assets/`. The packed tarball ships the file. The smoke test checks that the shipped file equals the locked file. The smoke test renders a PNG from the packed package.

### Changed

- `scripts/prepare-build.mjs` writes the engine version to `src/version.ts` at build time. The loader reads no package file at run time, so a single-file bundle runs with no `node_modules` folder. A test checks the version against `package.json`.
- The PNG render reads the bundled font and the WASM file from `assetsUrl`. The raster function `svgToPng` takes an optional `assetsUrl`. The default is the `assets/` folder of the package.
- A WASM file that the runtime cannot compile, link or start rejects with `E_STAGE_MISSING`, and the message names `index_bg.wasm`.
- The build script runs `scripts/prepare-build.mjs` before `tsc`.
- Design, configuration: the design has the `assetsUrl` row. The adapter sets the key to `bundle/assets/`.

### Fixed

- A render error keeps its code in a bundled build. Each output file of a bundle holds its own copy of the error class. The worker checked the class, so an error from another copy reached the caller as `E_INTERNAL`. The worker now checks the name and the code. A missing font gives `E_STAGE_MISSING`, and a DOT syntax error gives `E_INPUT`.
- The smoke test starts npm with one quoted command on Windows, so Node prints no DEP0190 warning.
- The loader test compares the real path of the temporary folder. It passes on macOS, where that folder is a link.
- The generated file `src/version.ts` keeps LF line endings. The file `.gitattributes` sets `src/version.ts text eol=lf`. After `bun run build`, `git status` shows no change for the file. A clone made before this release keeps its CRLF copy. Run `git checkout -- src/version.ts` once in that clone.

## [0.1.0] - 2026-11-02

The first release on npm. The release renders Graphviz DOT to SVG and PNG.

### Removed

- The eight subpaths with no content (`./mermaid`, `./math`, `./tex`, `./plot`, `./sysml`, `./mesh`, `./browser`, `./html`). Each subpath returns with the increment that gives the subpath content. The smoke test checks that the package refuses each subpath.

### Changed

- README: the package page. The page gives the scope of the release, the install, the API with tested examples, the error codes, the configuration and the roadmap.
- Third-party notices: the TeX rows name the own WASM build of `tex.web` and refer to the design for the licence of each TeX input.
- Trial T6: the T5 compiler builds `tex.web` with `etex.ch` and five utility primitives (`\expanded`, `\filesize`, `\pdfstrcmp`, `\creationdate`, `\shellescape`). The build passes the e-TRIP gate. The build makes the LaTeX format in extended mode with the pgf driver `pgfsys-dvisvgm.def`. The build renders a `circuitikz` circuit with each glyph as a `<path>` under Bun and Node. Report: `docs/analysis/t6-etex-build.md`.
- Trial T5 tools: the tangler starts a module at a line that ends in `@`. The download, the program build and the trip steps move into shared modules. The T5 results do not change.

- Design, tex stage: the build tangles `tex.web` with `etex.ch`, then one engine change file per concern. The engine writes the utility primitives that the LaTeX kernel needs from their published behaviour. The build never uses the name TeX or e-TeX. CI runs the trip test and the e-TRIP test (trial T5).
- Build plan: trial T6 measures the e-TeX build, the primitive set and the pgf DVI driver. I12 takes its change files and format from T6. A new risk row covers the e-TRIP test.
- Design and build plan: STE fixes in the tex stage text and in two risk rows of the plan.
- Design, tex stage: the engine compiles `tex.web` to WASM with its own compiler and runtime, and CI runs the trip test on each build. Bundles hold only packages under the LPPL or in the public domain. The five packages with the GPL as their only licence leave the package set, each with a replacement. Glyphs become paths from the AMS Type 1 fonts (OFL) and Latin Modern (GFL) (trial T3).
- Build plan: trial T5 measures the TeX build of the engine. I12 builds on T5. The I12 gate adds the trip test, the glyph paths and the rejection of a GPL-only package.
- Design, browser stage: forced flags send all browser traffic to a refusing proxy in the engine process, and block DNS. The client never passes `--no-sandbox` (trial T4).
- Build plan, I4: gates for the network namespace, the socket sample, the sandbox and a large screenshot.
- Build plan, I9: face colors come from `brep_faces[].color`. A STEP part of 1.8 MB renders inside the default timeout. A new risk row records the read time of large parts (trial T2).
- Build plan, I1: `@viz-js/viz` makes the expected SVG files, not the Graphviz CLI. The gate checks that no `href` to an image file remains. Corpus graphs stay small for the default timeout. A new risk row records the layout time of large graphs (trial T1).
- Design, raster stage: the stage bundles a default font, so PNG text does not depend on the fonts of the host.

### Fixed

- Page checker: a browser that publishes no DevTools port now gives its exit state and the tail of its stderr in the error. Before, the error gave no cause.
- A render settles only after its worker has exited. A heap exhaustion rejects with `E_LIMIT`. Other worker crashes stay `E_INTERNAL`.
- A platform cache default is resolved only when no source gives `cacheDir` a value. Each platform folder needs only its own variable.
- A missing or failing browser path rejects with the path in the message. The page checker no longer waits for a DevTools port that never opens.
- An SVG drawing with no drawn child, or with only zero-size children, fails the drawing check.
- Node 22 runs the worker path of the built package: `test/node/worker.node.mjs`, run by `bun run test:node` and by the CI smoke job. Bun does not enforce the heap limit, so the heap limit holds only under Node.
- The SVG comparison and the config loader have mutation-audit tests. Each test kills a mutant that the earlier tests let through.
- The page checker stops the launched browser before it removes the profile. A Windows run no longer waits for a locked profile and loses its result.
- The page checker treats a locked DevTools port file as "not yet" and polls again.
- A render settles with `E_INTERNAL` when its worker does not stop cleanly. A stop that never resolves is bounded by `terminateWaitMs`.
- A file that exists but cannot start rejects with the browser path in the message.
- An svg whose only child is an empty `foreignObject` fails the drawing check.
- The profile removal retries `EPERM` and `ENOTEMPTY`. A port timeout names the last held read.
- The design and the architecture documents state that `E_LIMIT` covers the worker heap limit, and that `E_INTERNAL` covers other worker crashes.
- The platform-default tests write their Windows paths with escaped backslashes.
- The mutation audit runner and its mutant list are in `test/mutation/`.
- The mutation runner restores each mutated file on SIGINT, SIGTERM, an uncaught exception and exit. After a hard kill, the next run restores the file first, but only when the file still holds the recorded mutation. A file that a person edited is kept, and the run exits non-zero.
- The git ignore list covers the backup and hash files of the mutation runner.
- The leak check polls only the profile folder of its own check, for up to 5 seconds. A process of an earlier run cannot fail it.

### Added

- Trial T5 (tex build): the report `docs/analysis/t5-tex-build.md` and its sources in `trials/t5-tex-build/`. An own tangler and an own Pascal to WASM compiler build `tex.web`. The build passes the trip test; only the banner line differs. The build runs under Bun 1.4.4 and Node 22 on three systems and makes `plain.fmt`. Each glyph of the SVG is a `<path>` from the AMS Type 1 fonts. LaTeX, `tikz` and `circuitikz` need e-TeX, so the format of the design cannot build on `tex.web` alone.
- Increment I1 (graph and raster): `render` of `dot` to `svg` and of `dot` to `png`. The DOT stage uses `@viz-js/viz` 3.31.0. The raster stage uses `@resvg/resvg-wasm` 2.6.2. The subpaths `./graph` and `./raster` export `dotToSvg` and `svgToPng`.
- The DOT stage removes each `image` attribute and each `stylesheet` attribute of a source and reports one warning for each. It also removes any `xml-stylesheet` instruction from the SVG. A key or value that the source builds with the DOT `+` operator is read as one string. The output holds no external reference except the hyperlink of a `URL` or `href` attribute, and the stage opens no network connection.
- The PNG option `scale` (default 1). A PNG over `maxMemoryMb`, or over 1024 MB, rejects with `E_LIMIT`. The 1024 MB bound comes from a measure: a render holds two copies of the pixel buffer, and the WASM memory ends at 4 GiB.
- The PNG render reports one warning for bold text, one for italic text and one for characters that the raster font cannot draw. The package bundles one face.
- The PNG render frees its resvg handle on every path, retries a failed WASM start, and reports an SVG that resvg cannot read as `E_INPUT`. A bundled font that is missing or invalid rejects with `E_STAGE_MISSING`. A TrueType collection as `rasterFont` rejects with `E_CONFIG`.
- A DOT source with 20000 image attributes takes 70 ms to scan. The scan counted lines from the start for each attribute and took 20 s.
- The scope table of the design lists `dot` to `png` under `graph` and `dot` to `pdf` under `browser`. One rule explains the stage column.
- The raster font: Liberation Serif Regular 2.1.5 under the SIL Open Font License 1.1, in `assets/fonts/`. The configuration key `rasterFont` (environment variable `SCIENG_RASTER_FONT`) replaces the font. The configuration now has eight keys.
- The DOT corpus: eight sources and their expected SVG files in `test/corpus/dot/`.
- The mutation audit of the scanner, the PNG budget, the character map reader and the raster font setting adds 20 mutants. The audit kills 40 of 40 non-equivalent mutants.
- Trial T4 round 3: the client never passes `--no-sandbox`. Renders run with the Chrome sandbox on, on three systems.
- Trial T4 (browser): the report `docs/analysis/t4-browser.md` and its sources in `trials/t4-browser/`. The protocol client starts Chrome under Bun 1.4.4 and Node 22 on three systems. It renders a PNG and a PDF, and it refuses the page's unlisted requests. A forced refusing proxy and an Ubuntu network namespace close the connection gap (finding F1).
- Trial T1 (graph): the report `docs/analysis/t1-graph.md` and its sources in `trials/t1-graph/`. `@viz-js/viz` 3.31.0 renders DOT under Bun 1.4.4 and Node 22 on three systems, with the same SVG bytes in all six jobs. The layout differs from the Graphviz CLI 2.43.0. In the six CI jobs, the 200-node trial graph takes 13 s to 42 s for each warm render.
- Trial T2 (mesh): the report `docs/analysis/t2-mesh.md` and its sources in `trials/t2-mesh/`. `occt-import-js` 0.0.23 reads a STEP, an IGES and a BREP sample under Bun 1.4.4 and Node 22 on three systems. Each sample gives the same geometry hash in all six jobs. The option `linearUnit` scales the coordinates as the design states. The STEP and IGES readers return face colours.
- Trial T3 (tex): the report `docs/analysis/t3-tex.md` and its sources in `trials/t3-tex/`. The TikZJax format with `tikz` and `circuitikz` builds in CI. The format renders under Bun 1.4.4 and Node 22 on three systems. The SVG keeps text elements, not glyph paths.
- Create the package skeleton. Create `package.json` for `@danielsimonjr/sciengjs` 0.0.0. Create the subpath export map. Create stub modules for each stage.
- Implement `render` and `capabilities` with the types of the design. A render runs in a `worker_threads` worker with a time limit. A worker crash rejects with `E_INTERNAL`.
- Implement the configuration loader with the keys, environment variables, and defaults of the design. An unreadable or invalid source rejects with `E_CONFIG`.
- `RenderError` with the eight codes of the design.
- Implement the stage registry. Implement the pair table of the design. Implement a test-only backend.
- Implement a test-only SVG comparison harness. Implement a check that rejects the Bun global in `src/`. Implement a test-only page checker over the Chrome DevTools Protocol.
- The CI workflow: Bun tests on three systems, and a Node 22 smoke test of the built package on three systems.
- `THIRD_PARTY_NOTICES.md` and the architecture documents in `docs/architecture/`.
- The design of the engine: `docs/superpowers/specs/2026-11-01-scieng-engine-design.md`.
- The incremental, subagent-driven build plan: `docs/superpowers/plans/2026-11-01-scieng-engine-build.md`.
- `README.md`, `LICENSE` (MIT), `todo.md` and this changelog.
- The repository layout of memoryjs: `docs/architecture/`, `docs/development/`, `docs/guides/`, `docs/analysis/` and `docs/roadmap/`.
- The Agentic Context File Suite at the Standard tier: `AGENTS.md`, `CLAUDE.md` and `memory/`.
- `CONTRIBUTING.md`, `SECURITY.md` and `.github/pull_request_template.md`.
