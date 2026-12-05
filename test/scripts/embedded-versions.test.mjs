import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { versionStrings } from "../../scripts/embedded-versions.mjs";

const root = resolve(import.meta.dir, "..", "..");
const data = JSON.parse(readFileSync(join(root, "test/support/embedded-floors.json"), "utf8"));
const asset = readFileSync(join(root, data.asset), "utf8");
const notices = readFileSync(join(root, "THIRD_PARTY_NOTICES.md"), "utf8");
const licences = readFileSync(join(root, "assets/licenses/mermaid-bundle.txt"), "utf8");

const parts = (v) => v.split(".").map(Number);
/** Negative, zero or positive: the order of two versions of the form x.y.z. */
const compare = (a, b) => parts(a).reduce((acc, n, i) => (acc !== 0 ? acc : n - parts(b)[i]), 0);
const embedded = (component) => versionStrings(component, asset);

describe("the components that mermaid.min.js embeds", () => {
  test("each component has one version string in the build", () => {
    for (const c of data.components) expect([c.name, embedded(c).length]).toEqual([c.name, 1]);
  });

  test("the version of each component is not below its floor", () => {
    for (const c of data.components) expect([c.name, compare(embedded(c)[0], c.floor) >= 0]).toEqual([c.name, true]);
  });

  test("an advisory that the embedded version does not pass has a written reachability", () => {
    for (const c of data.components) {
      const version = embedded(c)[0];
      for (const a of c.advisories.filter((x) => compare(version, x.fixedIn) < 0)) {
        expect([a.id, typeof a.reachability === "string" && a.reachability.length > 40]).toEqual([a.id, true]);
      }
    }
  });

  test("an advisory that the embedded version does not pass has the verdict not reachable, and a test file that pins it", () => {
    for (const c of data.components) {
      const version = embedded(c)[0];
      for (const a of c.advisories.filter((x) => compare(version, x.fixedIn) < 0)) {
        expect([a.id, a.verdict]).toEqual([a.id, "not reachable"]);
        expect([a.id, typeof a.pinnedBy === "string" && existsSync(join(root, a.pinnedBy))]).toEqual([a.id, true]);
      }
    }
  });

  test("the advisory identifiers are unique and have the GHSA form", () => {
    const ids = data.components.flatMap((c) => c.advisories.map((a) => a.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect([id, /^GHSA(-[a-z0-9]{4}){3}$/.test(id)]).toEqual([id, true]);
  });

  test("an advisory entry names a fixed version", () => {
    for (const c of data.components) for (const a of c.advisories) expect([a.id, /^\d+\.\d+\.\d+$/.test(a.fixedIn)]).toEqual([a.id, true]);
  });

  test("the notices state the embedded versions of the build", () => {
    for (const c of data.components) expect(notices).toContain(`${c.noticesLine}${embedded(c)[0]}`);
  });

  test("the licence file names the embedded version of each component, and no other version of it", () => {
    for (const c of data.components) {
      const named = [...licences.matchAll(new RegExp(`^==== ${c.name}@(\\S+) `, "gm"))].map((m) => m[1]);
      expect([c.name, named]).toEqual([c.name, embedded(c)]);
    }
  });

  test("the floor is not above the embedded version, so a lower build fails and the current build passes", () => {
    for (const c of data.components) expect([c.name, compare(c.floor, embedded(c)[0]) <= 0]).toEqual([c.name, true]);
  });
});
