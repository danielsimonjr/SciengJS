// The verdict of the render-time gate (test/node/tex-render-time.mjs). The gate measures five lists of times in one process, in turn
// (kernel, reference render, circuit render, first load of the core bundle). A busy host slows the times of one job by about the same
// factor, so the verdict uses ratios between times of that job and never compares one time with a fixed number of milliseconds.
//   kernel      a fixed piece of plain JavaScript work: the speed of the host
//   ref         the warm TeX time of a minimal picture: the cost of the engine, with the same format and the same bundles
//   circuitTex  the warm TeX time of the sample of the budget file
//   circuitSvg  the warm time of the SVG step for that sample
//   load        the time to read, unpack and compile the core bundle
// picture = circuitTex / ref     the cost of the picture relative to a minimal one. A uniform slowdown of the engine does not change it.
// engine  = ref / kernel         the cost of the engine relative to the host. This check finds a slowdown of the whole engine.
// svg     = circuitSvg / ref     the cost of the SVG step relative to a minimal TeX run.
// load    = load / kernel        the cost of the first load of the core bundle relative to the host.

/**
 * The median of a list of numbers.
 * @param {number[]} xs
 * @returns {number}
 */
export function median(xs) {
  if (xs.length === 0) throw new Error("median: no value");
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/**
 * The four ratios of one measurement.
 * @param {{ kernel: number[], ref: number[], circuitTex: number[], circuitSvg: number[], load: number[] }} m
 * @returns {{ picture: number, engine: number, svg: number, load: number }}
 */
export function ratios(m) {
  const kernel = median(m.kernel);
  const ref = median(m.ref);
  return { picture: median(m.circuitTex) / ref, engine: ref / kernel, svg: median(m.circuitSvg) / ref, load: median(m.load) / kernel };
}

const NAMES = ["picture", "engine", "svg", "load"];

/**
 * Judge one measurement against the row of the budget file for this runtime.
 * The limit of a check is the calibrated ratio of the row times (1 + margin). The margin is budget.margins[name] when the budget
 * has one for the check, and budget.marginRatio otherwise. A value equal to the limit passes.
 * @param {{ kernel: number[], ref: number[], circuitTex: number[], circuitSvg: number[], load: number[] }} measured
 * @param {Record<string, number>} row The calibrated ratios: pictureRatio, engineRatio, svgRatio, loadRatio.
 * @param {{ marginRatio: number }} budget
 * @returns {{ lines: string[], problems: string[] }} A line for each check, and a problem for each check that fails.
 */
export function judge(measured, row, budget) {
  const got = ratios(measured);
  const lines = [];
  const problems = [];
  for (const name of NAMES) {
    const calibrated = row[`${name}Ratio`];
    if (typeof calibrated !== "number") {
      problems.push(`${name}: the budget row has no ratio, so the gate cannot judge`);
      continue;
    }
    const margin = budget.margins?.[name] ?? budget.marginRatio;
    const factor = 1 + margin;
    const limit = calibrated * factor;
    lines.push(`${name} ratio ${got[name].toFixed(2)} (limit ${limit.toFixed(2)} = ${calibrated} * ${factor})`);
    if (got[name] > limit) {
      problems.push(`${name} ratio ${got[name].toFixed(2)} is over the limit ${limit.toFixed(2)} (calibrated ${calibrated}, margin ratio ${margin})`);
    }
  }
  return { lines, problems };
}
