import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * The runtime closure of a list of packages: each package that the lookup of Node finds from `root`, with its version
 * and its licence. The walk follows `dependencies` and `optionalDependencies`. A package of `dependencies` that is not
 * installed is an error. A package of `optionalDependencies` that is not installed is skipped: the platform did not
 * install it, for example the native packages of another operating system.
 */
export function runtimeClosure(root, dependencies) {
  const found = new Map();
  const resolveFrom = (name, from) => {
    for (let dir = from; ; dir = dirname(dir)) {
      const file = join(dir, "node_modules", name, "package.json");
      if (existsSync(file)) return file;
      if (dirname(dir) === dir) return undefined;
    }
  };
  const walk = (name, from, optional) => {
    const file = resolveFrom(name, from);
    if (file === undefined) {
      if (optional) return;
      throw new Error(`cannot resolve ${name} from ${from}`);
    }
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    const key = `${pkg.name}@${pkg.version}`;
    if (found.has(key)) return;
    found.set(key, { name: pkg.name, version: pkg.version, licence: pkg.license });
    const optionals = pkg.optionalDependencies ?? {};
    for (const dep of Object.keys({ ...pkg.dependencies, ...optionals })) walk(dep, dirname(file), dep in optionals);
  };
  for (const name of Object.keys(dependencies)) walk(name, root, false);
  return [...found.values()];
}
