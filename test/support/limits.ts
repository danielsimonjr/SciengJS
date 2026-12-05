/**
 * The one table of explicit test limits.
 *
 * Each limit holds the measured worst time and the load of the measurement.
 * The load "48 busy" means 48 busy loops on a 12-core host, with the test run at the same time.
 * Set a limit to about three times the measured worst time.
 * Measure again before you change a limit.
 */
export const LIMITS = {
  /** The page-checker teardown test: one check and up to two listings. Worst 24.2 s per listing at 48 busy; the check is a browserRenderMs case. */
  pageCheckerTestMs: 180000,
  /** One git ls-files scan of src and test (the sandbox flag test). Worst not measured under load; idle runs take about 1.3 s. */
  sourceScanMs: 60000,
  /** One browser render in a test. Worst 48.6 s (mesh-viewer) at 48 busy. */
  browserRenderMs: 170000,
  /** One test that holds one browser render. The render limit plus 10 s for the setup. */
  browserTestMs: 180000,
  /** The default for a file of plot-html or three-pinned tests. Worst 12.7 s at 48 busy. */
  lightFileDefaultMs: 60000,
  /** The default for a file of mesh-viewer or mesh-png-order tests. Worst 48.6 s at 48 busy. */
  heavyFileDefaultMs: 180000,
  /** One stage of the SVG payload matrix (svg-output-safety). Worst 19.8 s idle (dot), 429 s at 48 busy (mermaid state). */
  payloadMatrixTestMs: 1300000,
  /** The wait for the helper processes of a stopped browser to exit, and its poll step. Not measured under load; the test fails loudly when a helper outlives it. */
  helperExitWaitMs: 5000,
  helperExitPollMs: 250,
  /** One `node` child of the small stack tests (cad-deep-nesting): the start, the import of the TypeScript source and one document. Idle 0.26 to 0.40 s. Worst 10.4 s at 48 busy (48 spinning threads in the spawning process, 12 cores). A Windows CI runner held one child for 5 s or more in one run (the next child 4.3 s, a command line test 6.4 times slower in the same minute). */
  smallStackChildMs: 30000,
  /** One test of the small stack tests. The control test starts two children, so the limit is two child limits plus 10 s for the setup. */
  smallStackTestMs: 70000,
} as const;
