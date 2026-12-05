// Finds the test files that no CI job runs. The rules are data in test/support/ci-coverage.json.
// The functions do no I/O: the caller passes the file list, a reader and the text of each workflow.

/** The kind of a tracked file: `bun` (found by `bun test`), `node` (a `node --test` file), `script` (a gate script) or null. */
export function kindOf(path, config) {
  if (new RegExp(config.bunTestFiles).test(path)) return "bun";
  if (new RegExp(config.nodeTestFiles).test(path)) return "node";
  const folder = config.gateScriptFolders.find((f) => path.startsWith(f) && !path.slice(f.length).includes("/"));
  if (folder !== undefined && path.endsWith(".mjs")) return "script";
  return null;
}

/** The text of the job block `job` of a workflow, or an empty string. A job is a key with two spaces of indent. */
export function jobBlock(text, job) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l === `  ${job}:`);
  if (start < 0) return "";
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(lines[i]) || /^\S/.test(lines[i])) { end = i; break; }
  }
  return lines.slice(start, end).join("\n");
}

/**
 * Returns one `{ path, reason }` for each tracked test file that no job runs.
 * @param {{ files: string[], read: (path: string) => string, workflows: { name: string, text: string }[], packageJson: object, config: object }} input
 */
export function findUncovered({ files, read, workflows, packageJson, config }) {
  const problems = [];
  const lines = workflows.flatMap((w) => w.text.split(/\r?\n/).map((line) => ({ workflow: w.name, line })));
  const helpers = new Set(config.helpers.map((h) => h.path));
  const exceptions = new Set(config.gateExceptions.map((e) => `${e.path}\n${e.env}`));
  const nodeList = String(packageJson.scripts?.[config.nodeScript] ?? "");
  const runsNodeScript = lines.some(({ line }) => new RegExp(`run ${config.nodeScript}(\\s|$)`).test(line));
  const bunRunsAll = lines.some(({ line }) => new RegExp(config.bunTestLine).test(line));
  const named = (path) => lines.some(({ line }) => line.includes(path)) || (runsNodeScript && nodeList.includes(path));

  for (const path of files) {
    if (helpers.has(path)) continue;
    const kind = kindOf(path, config);
    if (kind === null) continue;
    if (kind === "bun" && !bunRunsAll) problems.push({ path, reason: "no workflow step runs `bun test` without a path" });
    if (kind !== "bun" && !named(path)) problems.push({ path, reason: "no workflow step names this file" });
    const text = read(path);
    for (const gate of config.gates) {
      if (!new RegExp(gate.reads).test(text) || exceptions.has(`${path}\n${gate.env}`)) continue;
      if (gate.job !== undefined) {
        const workflow = workflows.find((w) => w.name === gate.workflow);
        if (!jobBlock(workflow?.text ?? "", gate.job).includes(`${gate.env}:`)) problems.push({ path, reason: `the job ${gate.job} of ${gate.workflow} does not set ${gate.env}` });
      } else if (!lines.some(({ line }) => line.includes(path) && line.includes(`${gate.env}=`))) {
        problems.push({ path, reason: `the file skips without ${gate.env}, and no workflow line sets ${gate.env} on the same line as the path` });
      }
    }
  }

  return problems;
}

/**
 * Returns one `{ path, reason }` for each workflow line that names a test file that git does not track.
 * @param {{ files: string[], workflows: { name: string, text: string }[] }} input
 */
export function staleReferences({ files, workflows }) {
  const known = new Set(files);
  const problems = [];
  for (const { name, text } of workflows) {
    for (const line of text.split(/\r?\n/)) {
      for (const match of line.matchAll(/\btest\/[A-Za-z0-9_./-]+\.(?:ts|mjs|json)\b/g)) {
        if (!known.has(match[0])) problems.push({ path: match[0], reason: `${name} names a file that git does not track` });
      }
    }
  }
  return problems;
}
