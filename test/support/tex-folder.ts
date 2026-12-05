import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The part of a TeX file tree that addFolder needs: a way to add a file by name with a reader that runs on first use. */
export interface FileTree {
  add(name: string, read: () => Uint8Array): void;
}

/**
 * Adds each file under a folder to a TeX file tree, under the name of the file and without its path. A file is read on first use.
 * The Node test backend loads this file by type stripping, so the file imports nothing from `src/`: the Node test keeps the
 * classes of the build in `dist/`.
 */
export function addFolder(tree: FileTree, dir: string): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) addFolder(tree, p);
    else tree.add(e.name, () => new Uint8Array(readFileSync(p)));
  }
}
