// The change fragments (changes/*.md) and the command that builds the Unreleased section of CHANGELOG.md from them.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { KINDS, checkChange, main, mergeUnreleased, parseFragment, readFragments } from "../../scripts/build-changelog.mjs";
import { stepsOf, usesOf } from "../support/workflow-policy.mjs";

const repo = resolve(import.meta.dir, "..", "..");
const SCRIPT = join(repo, "scripts", "build-changelog.mjs");

const made = { files: [], folders: [] };
afterEach(() => {
  for (const file of made.files.splice(0)) unlinkSync(file);
  for (const folder of made.folders.splice(0).sort((a, b) => b.length - a.length)) rmdirSync(folder);
});

/** Writes the files of a fixture into a new folder. Each test deletes its own files and folders. */
function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "changelog-"));
  made.folders.push(root);
  for (const [name, text] of Object.entries(files)) {
    const path = join(root, name);
    for (let dir = dirname(path); dir !== root; dir = dirname(dir)) if (!made.folders.includes(dir)) made.folders.push(dir);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    made.files.push(path);
  }
  return root;
}
const fragmentText = (kind, text) => `kind: ${kind}\n\n${text}\n`;
const read = (root, name) => readFileSync(join(root, name), "utf8");
const exists = (root, name) => readdirSync(dirname(join(root, name))).includes(name.split("/").at(-1));

describe("parseFragment", () => {
  test("a fragment has a name, a kind line, a blank line and the text", () => {
    expect(parseFragment("fix-the-thing.md", fragmentText("Fixed", "The thing works."))).toEqual({ name: "fix-the-thing.md", kind: "Fixed", text: "The thing works." });
  });

  test("the lines of the text join into one entry", () => {
    expect(parseFragment("a.md", "kind: Added\n\nFirst line\nsecond line.\n").text).toBe("First line second line.");
  });

  test("it refuses a name that is not lower case letters, digits and hyphens, and the name of the README", () => {
    for (const name of ["A.md", "a_b.md", "-a.md", "a.txt", "a b.md", "README.md"]) {
      expect(() => parseFragment(name, fragmentText("Added", "x"))).toThrow(/name/);
    }
  });

  test("it refuses a missing kind line, an unknown kind, a missing blank line and an empty text", () => {
    expect(() => parseFragment("a.md", "Added\n\nx\n")).toThrow(/first line must be `kind: /);
    expect(() => parseFragment("a.md", fragmentText("Fix", "x"))).toThrow(/kind Fix is not one of/);
    expect(() => parseFragment("a.md", "kind: Added\nx\n")).toThrow(/blank line/);
    expect(() => parseFragment("a.md", "kind: Added\n\n  \n")).toThrow(/no text/);
  });

  test("it refuses a text that starts a bullet or a heading, because the command writes the bullet", () => {
    expect(() => parseFragment("a.md", fragmentText("Added", "- a bullet"))).toThrow(/must not start with/);
    expect(() => parseFragment("a.md", "kind: Added\n\nfine\n### Heading\n")).toThrow(/heading/);
  });

  test("white space around the kind is not part of the kind, and an asterisk bullet is refused too", () => {
    expect(() => parseFragment("a.md", "kind: Added  \n\nx\n")).not.toThrow();
    expect(parseFragment("a.md", "kind: Added  \n\nx\n").kind).toBe("Added");
    expect(() => parseFragment("a.md", fragmentText("Added", "* a star"))).toThrow(/must not start with/);
  });

  test("a name that has more after .md is refused", () => {
    expect(() => parseFragment("a.md.bak", fragmentText("Added", "x"))).toThrow(/name/);
    expect(() => parseFragment("a.mdx", fragmentText("Added", "x"))).toThrow(/name/);
  });

  test("a fragment of the kind None needs a reason and makes no entry", () => {
    expect(parseFragment("a.md", fragmentText("None", "A change of the CI only.")).kind).toBe("None");
    expect(() => parseFragment("a.md", "kind: None\n\n\n")).toThrow(/no text/);
  });
});

describe("readFragments", () => {
  test("it reads the fragments in the order of their names, and it skips the README", () => {
    const root = fixture({
      "changes/README.md": "# Changes\n",
      "changes/b-second.md": fragmentText("Added", "B"),
      "changes/a-first.md": fragmentText("Fixed", "A"),
    });
    expect(readFragments(join(root, "changes")).map((f) => f.name)).toEqual(["a-first.md", "b-second.md"]);
  });

  test("it refuses a file that is not a fragment, and it names the file", () => {
    const root = fixture({ "changes/notes.txt": "x" });
    expect(() => readFragments(join(root, "changes"))).toThrow(/notes\.txt is not a fragment/);
  });

  test("it refuses a folder that does not exist", () => {
    expect(() => readFragments(join(tmpdir(), "changelog-no-such-folder"))).toThrow(/cannot read the folder/);
  });
});

describe("mergeUnreleased", () => {
  const frag = (name, kind, text) => ({ name, kind, text });
  const log = ["# Changelog", "", "Intro.", "", "## [Unreleased]", "", "### Changed", "", "- old change one", "- old change two", "", "## [1.0.0] - 2026-01-01", "", "### Added", "", "- first release", ""].join("\n");

  test("a kind that has no subsection gets one, in the order of the kinds, before a later kind", () => {
    const out = mergeUnreleased(log, [frag("a.md", "Added", "new thing")]);
    expect(out.indexOf("### Added")).toBeLessThan(out.indexOf("### Changed"));
    expect(out).toContain("### Added\n\n- new thing\n\n### Changed\n");
  });

  test("a kind that has a subsection gets its bullets after the last bullet of it, and the release below stays", () => {
    const out = mergeUnreleased(log, [frag("b.md", "Changed", "second"), frag("a.md", "Changed", "first")]);
    expect(out).toContain("- old change two\n- first\n- second\n\n## [1.0.0] - 2026-01-01");
    expect(out.match(/### Changed/g)).toHaveLength(1);
    expect(out.endsWith("- first release\n")).toBe(true);
  });

  test("the bullets of one kind follow the order of the names, the subsections follow the order of the kinds, and None makes nothing", () => {
    const whole = mergeUnreleased(log, [frag("z.md", "Fixed", "fix"), frag("a.md", "Security", "sec"), frag("m.md", "None", "ci only"), frag("b.md", "Fixed", "fix two"), frag("c.md", "Removed", "rem")]);
    const out = whole.slice(0, whole.indexOf("## [1.0.0]"));
    expect(KINDS.filter((k) => out.includes(`### ${k}`))).toEqual(["Changed", "Removed", "Fixed", "Security"]);
    const order = KINDS.filter((k) => out.includes(`### ${k}`)).map((k) => out.indexOf(`### ${k}`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(out).toContain("### Fixed\n\n- fix two\n- fix\n");
    expect(whole).not.toContain("ci only");
    expect(whole).toContain("\n\n## [1.0.0] - 2026-01-01");
  });

  test("a new subsection goes before the first later kind that exists, and an existing subsection keeps the one after it", () => {
    const two = ["## [Unreleased]", "", "### Changed", "", "- c", "", "### Fixed", "", "- f", "", "## [1.0.0]", ""].join("\n");
    const out = mergeUnreleased(two, [frag("a.md", "Added", "new")]);
    expect(out).toBe(["## [Unreleased]", "", "### Added", "", "- new", "", "### Changed", "", "- c", "", "### Fixed", "", "- f", "", "## [1.0.0]", ""].join("\n"));
    const more = mergeUnreleased(two, [frag("a.md", "Changed", "c2")]);
    expect(more).toBe(["## [Unreleased]", "", "### Changed", "", "- c", "- c2", "", "### Fixed", "", "- f", "", "## [1.0.0]", ""].join("\n"));
  });

  test("a subsection that has no bullet yet gets the bullet after one blank line", () => {
    const out = mergeUnreleased("## [Unreleased]\n\n### Added\n\n## [1.0.0]\n", [frag("a.md", "Added", "x")]);
    expect(out).toBe("## [Unreleased]\n\n### Added\n\n- x\n\n## [1.0.0]\n");
  });

  test("a changelog with no Unreleased section is fine when no fragment makes an entry", () => {
    const text = "# Changelog\n\n## [1.0.0]\n";
    expect(() => mergeUnreleased(text, [frag("a.md", "None", "ci")])).not.toThrow();
    expect(() => mergeUnreleased(text, [])).not.toThrow();
    expect(mergeUnreleased(text, [frag("a.md", "None", "ci")])).toBe(text);
  });

  test("a changelog that has no line feed at its end gets one", () => {
    expect(mergeUnreleased("## [Unreleased]", [frag("a.md", "Added", "x")])).toBe("## [Unreleased]\n\n### Added\n\n- x\n");
  });

  test("a section that ends the file gets its new subsection at the end", () => {
    const out = mergeUnreleased("# Changelog\n\n## [Unreleased]\n", [frag("a.md", "Added", "x")]);
    expect(out).toBe("# Changelog\n\n## [Unreleased]\n\n### Added\n\n- x\n");
  });

  test("it refuses a changelog with no Unreleased section", () => {
    expect(() => mergeUnreleased("# Changelog\n\n## [1.0.0]\n", [frag("a.md", "Added", "x")])).toThrow(/no `## \[Unreleased\]`/);
  });

  test("with no entry it returns the text as it is", () => {
    expect(mergeUnreleased(log, [])).toBe(log);
    expect(mergeUnreleased(log, [frag("a.md", "None", "ci")])).toBe(log);
  });
});

describe("checkChange", () => {
  const add = (path) => ({ status: "A", path });
  const edit = (path) => ({ status: "M", path });

  test("a change that adds a fragment passes", () => {
    expect(checkChange({ changed: [add("changes/fix.md"), edit("src/a.ts")], versionChanged: false })).toEqual([]);
  });

  test("a change with no new fragment fails, and so does a fragment that only changes", () => {
    const noFragment = [expect.stringMatching(/adds no fragment/)];
    expect(checkChange({ changed: [edit("src/a.ts")], versionChanged: false })).toEqual(noFragment);
    expect(checkChange({ changed: [edit("changes/fix.md")], versionChanged: false })).toEqual(noFragment);
    expect(checkChange({ changed: [add("changes/README.md")], versionChanged: false })).toEqual(noFragment);
    expect(checkChange({ changed: [add("changes/deep/x.md")], versionChanged: false })).toEqual(noFragment);
  });

  test("an edit of CHANGELOG.md by hand fails, also with a fragment", () => {
    const problems = checkChange({ changed: [add("changes/fix.md"), edit("CHANGELOG.md")], versionChanged: false });
    expect(problems).toEqual([expect.stringMatching(/CHANGELOG\.md is edited by hand/)]);
  });

  test("a hand edit and a missing fragment give two problems", () => {
    const problems = checkChange({ changed: [edit("CHANGELOG.md")], versionChanged: false });
    expect(problems).toEqual([expect.stringMatching(/edited by hand/), expect.stringMatching(/adds no fragment/)]);
  });

  test("a change that moves the version is a release: it may edit CHANGELOG.md and it needs no fragment", () => {
    expect(checkChange({ changed: [edit("CHANGELOG.md"), edit("package.json")], versionChanged: true })).toEqual([]);
  });

  const bot = "dependabot[bot]";

  test("a pull request of the dependency bot needs no fragment", () => {
    expect(checkChange({ changed: [edit("package.json"), edit("bun.lock")], versionChanged: false, author: bot })).toEqual([]);
  });

  test("any other author, and no author, still needs a fragment", () => {
    const noFragment = [expect.stringMatching(/adds no fragment/)];
    for (const author of ["someone", "dependabot", "xdependabot[bot]", "", undefined]) {
      expect(checkChange({ changed: [edit("package.json")], versionChanged: false, author })).toEqual(noFragment);
    }
  });

  test("a list of exempt authors replaces the default list", () => {
    const changed = [edit("package.json")];
    expect(checkChange({ changed, versionChanged: false, author: "ci-bot", exemptAuthors: ["ci-bot"] })).toEqual([]);
    expect(checkChange({ changed, versionChanged: false, author: bot, exemptAuthors: ["ci-bot"] })).toEqual([expect.stringMatching(/adds no fragment/)]);
    expect(checkChange({ changed, versionChanged: false, author: bot, exemptAuthors: [] })).toEqual([expect.stringMatching(/adds no fragment/)]);
  });
});

describe("the command", () => {
  const LOG = "# Changelog\n\n## [Unreleased]\n\n### Changed\n\n- old\n\n## [1.0.0] - 2026-01-01\n";

  test("it writes the entries into CHANGELOG.md, removes each fragment and keeps the README", async () => {
    const root = fixture({
      "CHANGELOG.md": LOG,
      "changes/README.md": "# Changes\n",
      "changes/add-x.md": fragmentText("Added", "Added x."),
      "changes/ci-only.md": fragmentText("None", "CI only."),
    });
    await expect(main([`--root=${root}`], {}, {})).resolves.toBe(0);
    expect(read(root, "CHANGELOG.md")).toContain("### Added\n\n- Added x.\n\n### Changed\n\n- old\n");
    expect(exists(root, "changes/add-x.md")).toBe(false);
    expect(exists(root, "changes/ci-only.md")).toBe(false);
    expect(exists(root, "changes/README.md")).toBe(true);
    made.files.splice(made.files.findIndex((f) => f.endsWith("add-x.md")), 1);
    made.files.splice(made.files.findIndex((f) => f.endsWith("ci-only.md")), 1);
  });

  test("a second run finds no fragment and changes nothing", async () => {
    const root = fixture({ "CHANGELOG.md": LOG, "changes/README.md": "# Changes\n" });
    await expect(main([`--root=${root}`], {}, {})).resolves.toBe(0);
    expect(read(root, "CHANGELOG.md")).toBe(LOG);
  });

  test("with --check it validates the fragments and writes nothing", async () => {
    const root = fixture({ "CHANGELOG.md": LOG, "changes/a.md": fragmentText("Added", "x") });
    await expect(main([`--root=${root}`, "--check"], {}, {})).resolves.toBe(0);
    expect(read(root, "CHANGELOG.md")).toBe(LOG);
    expect(exists(root, "changes/a.md")).toBe(true);
    const bad = fixture({ "CHANGELOG.md": LOG, "changes/a.md": "no kind\n" });
    await expect(main([`--root=${bad}`, "--check"], {}, {})).resolves.toBe(2);
  });

  test("a bad fragment stops the build before it writes or deletes anything", async () => {
    const root = fixture({ "CHANGELOG.md": LOG, "changes/a-good.md": fragmentText("Added", "x"), "changes/b-bad.md": "kind: Wrong\n\nx\n" });
    await expect(main([`--root=${root}`], {}, {})).resolves.toBe(2);
    expect(read(root, "CHANGELOG.md")).toBe(LOG);
    expect(exists(root, "changes/a-good.md")).toBe(true);
  });

  test("the folder and the file are options, so another layout needs no edit of the command", async () => {
    const root = fixture({ "NEWS.md": LOG, "frag/a.md": fragmentText("Fixed", "x") });
    await expect(main([`--root=${root}`, "--changes=frag", "--changelog=NEWS.md"], {}, {})).resolves.toBe(0);
    expect(read(root, "NEWS.md")).toContain("### Fixed\n\n- x\n");
    made.files.splice(made.files.findIndex((f) => f.endsWith("a.md")), 1);
  });

  test("--check-change reads the changed paths and the version of the base and of the head from git", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    const git = (answers) => (args) => answers[args.join(" ")] ?? "";
    const base = "origin/main";
    const diff = `diff --name-status -M ${base}...HEAD`;
    const ok = git({ [diff]: "A\tchanges/x.md\nM\tsrc/a.ts\n", [`show ${base}:package.json`]: '{"version":"1.0.0"}', "show HEAD:package.json": '{"version":"1.0.0"}' });
    await expect(main([`--root=${root}`, "--check-change", `--base=${base}`], {}, { git: ok })).resolves.toBe(0);
    const hand = git({ [diff]: "M\tCHANGELOG.md\nA\tchanges/x.md\n", [`show ${base}:package.json`]: '{"version":"1.0.0"}', "show HEAD:package.json": '{"version":"1.0.0"}' });
    await expect(main([`--root=${root}`, "--check-change", `--base=${base}`], {}, { git: hand })).resolves.toBe(1);
    const release = git({ [diff]: "M\tCHANGELOG.md\nM\tpackage.json\n", [`show ${base}:package.json`]: '{"version":"1.0.0"}', "show HEAD:package.json": '{"version":"1.0.1"}' });
    await expect(main([`--root=${root}`, "--check-change", `--base=${base}`], {}, { git: release })).resolves.toBe(0);
  });

  test("--check-change names the problems and the rule that a fragment goes in changes/", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    const lines = [];
    const log = console.log;
    console.log = (line) => lines.push(String(line));
    try {
      const git = (args) => (args[0] === "diff" ? "M\tsrc/a.ts\n" : '{"version":"1.0.0"}');
      await expect(main([`--root=${root}`, "--check-change", "--base=origin/main"], {}, { git })).resolves.toBe(1);
    } finally {
      console.log = log;
    }
    expect(lines.join("\n")).toContain("adds no fragment");
    expect(lines.join("\n")).toContain("changes/");
  });

  test("the folder and the file also come from the environment", async () => {
    const root = fixture({ "NEWS.md": LOG, "frag/a.md": fragmentText("Fixed", "y") });
    await expect(main([`--root=${root}`], { CHANGES_FOLDER: "frag", CHANGELOG_FILE: "NEWS.md" }, {})).resolves.toBe(0);
    expect(read(root, "NEWS.md")).toContain("### Fixed\n\n- y\n");
    made.files.splice(made.files.findIndex((f) => f.endsWith("a.md")), 1);
  });

  test("with no fragment the command does not read the changelog", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    await expect(main([`--root=${root}`], {}, {})).resolves.toBe(0);
  });

  test("an unknown option, an option with a wrong value and a missing base exit 2", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    // Each call names the fixture as the root, so that no mutant of the command can reach this repository.
    await expect(main([`--root=${root}`, "--bogus"], {}, {})).resolves.toBe(2);
    await expect(main([`--root=${root}`, "bogus"], {}, {})).resolves.toBe(2);
    await expect(main([`--root=${root}`, "--check=yes"], {}, {})).resolves.toBe(2);
    await expect(main([`--root=${root}`, "--root"], {}, {})).resolves.toBe(2);
    await expect(main([`--root=${root}`, "--check-change"], {}, {})).resolves.toBe(2);
    await expect(main([`--root=${root}`, "--check-change", "--base=origin/main", "--author"], {}, {})).resolves.toBe(2);
    await expect(main([`--root=${root}`, "--check-change", "--base=origin/main", "--exempt-authors"], {}, {})).resolves.toBe(2);
  });

  test("a rename onto CHANGELOG.md is a hand edit", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    const git = (args) => (args[0] === "diff" ? "R100\tCHANGES.md\tCHANGELOG.md\nA\tchanges/x.md\n" : '{"version":"1.0.0"}');
    await expect(main([`--root=${root}`, "--check-change", "--base=origin/main"], {}, { git })).resolves.toBe(1);
  });

  test("--author exempts the dependency bot, and --exempt-authors and the environment name other authors", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    const git = (args) => (args[0] === "diff" ? "M\tsrc/a.ts\n" : '{"version":"1.0.0"}');
    const run = (extra, env = {}) => main([`--root=${root}`, "--check-change", "--base=origin/main", ...extra], env, { git });
    await expect(run(["--author=dependabot[bot]"])).resolves.toBe(0);
    await expect(run(["--author=someone"])).resolves.toBe(1);
    await expect(run([])).resolves.toBe(1);
    await expect(run(["--author=someone", "--exempt-authors=a,someone"])).resolves.toBe(0);
    await expect(run(["--author=someone", "--exempt-authors= a , someone "])).resolves.toBe(0);
    await expect(run(["--author=dependabot[bot]", "--exempt-authors=a"])).resolves.toBe(1);
    await expect(run(["--author=", "--exempt-authors="])).resolves.toBe(1);
    await expect(run(["--author=", "--exempt-authors=,"])).resolves.toBe(1);
    await expect(run(["--author=someone"], { CHANGE_EXEMPT_AUTHORS: "x, someone" })).resolves.toBe(0);
    await expect(run(["--author=dependabot[bot]", "--exempt-authors="], { CHANGE_EXEMPT_AUTHORS: "dependabot[bot]" })).resolves.toBe(1);
    await expect(run(["--author=dependabot[bot]"], { CHANGE_EXEMPT_AUTHORS: "x" })).resolves.toBe(1);
  });

  test("--author with an empty value is no author, and an exempt author is named in the output", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    const git = (args) => (args[0] === "diff" ? "M\tsrc/a.ts\n" : '{"version":"1.0.0"}');
    const lines = [];
    const log = console.log;
    console.log = (line) => lines.push(String(line));
    try {
      await expect(main([`--root=${root}`, "--check-change", "--base=origin/main", "--author="], {}, { git })).resolves.toBe(1);
      await expect(main([`--root=${root}`, "--check-change", "--base=origin/main", "--author=dependabot[bot]"], {}, { git })).resolves.toBe(0);
    } finally {
      console.log = log;
    }
    expect(lines.join("\n")).toContain("the author dependabot[bot] is exempt");
  });

  test("a failure that is not a fragment problem is not hidden", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    const git = () => {
      throw new Error("git is gone");
    };
    await expect(main([`--root=${root}`, "--check-change", "--base=origin/main"], {}, { git })).rejects.toThrow("git is gone");
  });

  test("a version that git cannot read exits 2", async () => {
    const root = fixture({ "changes/README.md": "# Changes\n" });
    const git = (args) => {
      if (args[0] === "show") throw new Error("bad revision");
      return "A\tchanges/x.md\n";
    };
    await expect(main([`--root=${root}`, "--check-change", "--base=origin/main"], {}, { git })).resolves.toBe(2);
  });

  test("the command line works the same as the function", () => {
    const root = fixture({ "CHANGELOG.md": LOG, "changes/README.md": "# Changes\n" });
    const r = spawnSync(process.execPath, [SCRIPT, `--root=${root}`], { encoding: "utf8", timeout: 60000 });
    expect(r.status).toBe(0);
  }, 60000);
});

describe("this repository", () => {
  // The test only reads. A command that builds by mistake must never consume the fragments of the repository.
  test("each fragment is valid", () => {
    expect(() => readFragments(join(repo, "changes"))).not.toThrow();
    expect(readFragments(join(repo, "changes")).every((f) => f.kind === "None" || KINDS.includes(f.kind))).toBe(true);
  });

  test("the script `changelog:build` runs the command, and the contributor document and the template name the fragment", () => {
    const pkg = JSON.parse(readFileSync(join(repo, "package.json"), "utf8"));
    expect(pkg.scripts["changelog:build"]).toBe("node scripts/build-changelog.mjs");
    const doc = readFileSync(join(repo, "CONTRIBUTING.md"), "utf8");
    expect(doc).toContain("changes/");
    expect(doc).not.toMatch(/Add an entry under `## \[Unreleased\]` in `CHANGELOG\.md`/);
    const template = readFileSync(join(repo, ".github", "pull_request_template.md"), "utf8");
    expect(template).toContain("changes/");
    expect(template).not.toContain("`CHANGELOG.md` has an entry");
  });

  test("the fragment README names the exempt author", () => {
    const doc = readFileSync(join(repo, "changes", "README.md"), "utf8");
    expect(doc).toContain("dependabot[bot]");
  });

  test("the release procedure runs the command before it renames the Unreleased heading", () => {
    const plan = readFileSync(join(repo, "docs", "superpowers", "plans", "2026-11-01-scieng-engine-build.md"), "utf8");
    const step = plan.split("\n").find((line) => line.startsWith("4. Set `version`"));
    expect(step).toBeDefined();
    expect(step.indexOf("changelog:build")).toBeGreaterThan(-1);
    expect(step.indexOf("changelog:build")).toBeLessThan(step.indexOf("rename"));
  });

  test("the CI job `changes` runs on pull requests only, takes the base from the environment, and fetches the history", () => {
    const text = readFileSync(join(repo, ".github", "workflows", "ci.yml"), "utf8").replace(/\r\n/g, "\n");
    const job = /^ {2}changes:\n((?: {4,}.*\n|\n)*)/m.exec(text)?.[1] ?? "";
    expect(job).toContain("if: github.event_name == 'pull_request'");
    expect(job).toContain("fetch-depth: 0");
    expect(job).toContain("BASE_REF: ${{ github.base_ref }}");
    expect(job).toContain("PR_AUTHOR: ${{ github.event.pull_request.user.login }}");
    expect(job).toContain('node scripts/build-changelog.mjs --check-change --base="origin/$BASE_REF" --author="$PR_AUTHOR"');
    expect(job).not.toMatch(/run:[^\n]*github\./);
    expect(stepsOf(job).length).toBeGreaterThan(0);
    expect(usesOf(job).every((u) => /@[0-9a-f]{40}$/.test(u.value))).toBe(true);
  });
});
