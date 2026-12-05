import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addFolder } from "../support/tex-folder.ts";
import { makeScratch, removeScratch } from "../support/assets-fixture.ts";

const scratch = makeScratch("scieng-tex-folder-");
afterAll(() => removeScratch(scratch));

/** A tree that records each file that addFolder gives it. */
function recordingTree(): { files: Map<string, () => Uint8Array>; add: (name: string, read: () => Uint8Array) => void } {
  const files = new Map<string, () => Uint8Array>();
  return { files, add: (name, read) => void files.set(name, read) };
}

describe("addFolder gives each file of a folder tree to a TeX tree", () => {
  test("adds each file under its own name, from the top folder and from each folder below it", () => {
    const top = join(scratch, "nested");
    mkdirSync(join(top, "a", "b"), { recursive: true });
    writeFileSync(join(top, "one.tex"), "1");
    writeFileSync(join(top, "a", "two.tfm"), "22");
    writeFileSync(join(top, "a", "b", "three.pfb"), "333");
    const tree = recordingTree();
    addFolder(tree, top);
    expect([...tree.files.keys()].sort()).toEqual(["one.tex", "three.pfb", "two.tfm"]);
    expect(new TextDecoder().decode(tree.files.get("three.pfb")!())).toBe("333");
  });

  test("reads a file on first use and not when it is added", () => {
    const top = join(scratch, "lazy");
    mkdirSync(top);
    const file = join(top, "late.tex");
    writeFileSync(file, "before");
    const tree = recordingTree();
    addFolder(tree, top);
    writeFileSync(file, "after");
    expect(new TextDecoder().decode(tree.files.get("late.tex")!())).toBe("after");
  });

  test("gives a fresh array on each read, so a caller cannot change the next read", () => {
    const top = join(scratch, "fresh");
    mkdirSync(top);
    writeFileSync(join(top, "f.tex"), "abc");
    const tree = recordingTree();
    addFolder(tree, top);
    const first = tree.files.get("f.tex")!();
    first[0] = 0;
    expect(new TextDecoder().decode(tree.files.get("f.tex")!())).toBe("abc");
  });

  test("a folder with no file, and a folder with only empty folders, add nothing", () => {
    const top = join(scratch, "empty");
    mkdirSync(join(top, "x", "y"), { recursive: true });
    const tree = recordingTree();
    addFolder(tree, top);
    expect(tree.files.size).toBe(0);
  });

  test("a folder that does not exist throws and adds nothing", () => {
    const tree = recordingTree();
    expect(() => addFolder(tree, join(scratch, "missing"))).toThrow();
    expect(tree.files.size).toBe(0);
  });
});

describe("the two users of addFolder share one definition", () => {
  const root = new URL("../../", import.meta.url);
  const sourceOf = (path: string): string => readFileSync(new URL(path, root), "utf8");

  test("the support loader and the Node test backend import it and define no copy", () => {
    for (const path of ["test/support/tex-engine.ts", "test/node/backends/tex-source.mjs"]) {
      const text = sourceOf(path);
      expect(`${path}: ${/\bfunction addFolder\b/.test(text)}`).toBe(`${path}: false`);
      expect(`${path}: ${/import \{[^}]*\baddFolder\b[^}]*\} from "[./]*(?:support\/)?tex-folder\.ts"/.test(text)}`).toBe(`${path}: true`);
    }
  });

  test("the shared file imports nothing from src, so the Node test keeps the dist classes", () => {
    expect(sourceOf("test/support/tex-folder.ts")).not.toMatch(/from "[./]*src\//);
  });
});
