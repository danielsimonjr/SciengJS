import { inputError, limitError } from "../errors.ts";
import { LIMITS } from "../limits.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { headers } from "./headers.ts";

/** A named command, with its namespace prefix and the one-based line of its keyword. */
export interface LeanDeclaration {
  kind: string;
  name: string;
  line: number;
}

/** Imports and named declarations in source order. A name keeps its original spelling. */
export interface LeanOutline {
  imports: string[];
  declarations: LeanDeclaration[];
}

const kinds = new Set(["abbrev", "def", "theorem", "lemma", "opaque", "axiom", "inductive", "coinductive", "structure", "class", "instance"]);
const nameLimit = LIMITS.maxLeanName.default;
const entryLimit = LIMITS.maxLeanEntries.default;

function checkedName(name: string | undefined, line: number): string {
  if (!name) throw inputError(line, "expected a Lean name");
  if (name.length > nameLimit) throw limitError("maxLeanName", `Lean name exceeds ${nameLimit} characters`, { line });
  return name;
}

// An escaped identifier can contain dots. Each part of a dotted namespace opens a scope.
function parts(name: string): string[] {
  return name.match(/«[^»]+»|[^.]+/g) ?? [];
}

/** Reads the command headers of a Lean 4 module. Does not elaborate terms or resolve imports. */
export function parseLean(source: string): LeanOutline {
  if (Buffer.byteLength(source) > LIMITS.maxSourceBytes.default) {
    throw limitError("maxSourceBytes", "Lean source exceeds the source byte limit");
  }
  const imports: string[] = [];
  const declarations: LeanDeclaration[] = [];
  const scopes: { label: string; prior: string }[] = [];
  let prefix = "";

  function open(label: string, namespace: boolean, line: number): void {
    if (scopes.length === MAX_NESTING) throw nestingError("Lean scope", line);
    scopes.push({ label, prior: prefix });
    if (namespace) prefix = checkedName(prefix ? prefix + "." + label : label, line);
  }

  for (const { line, words } of headers(source)) {
    const [head, second, third] = words;
    if (head === "section" || head === "namespace" || head === "end") {
      if (second === "" || third !== undefined) throw inputError(line, "invalid Lean scope name");
    }
    if (head === "namespace") {
      for (const name of parts(checkedName(second, line))) open(name, true, line);
    } else if (head === "section" || head === "mutual") {
      const labels = second ? parts(checkedName(second, line)) : [""];
      for (const label of labels) open(label, false, line);
    } else if (head === "end") {
      const labels = second ? parts(checkedName(second, line)).reverse() : [""];
      for (const label of labels) {
        const scope = scopes.pop();
        if (!scope || scope.label !== label) throw inputError(line, "unmatched Lean end");
        prefix = scope.prior;
      }
    } else if (head === "import" || kinds.has(head)) {
      if (head === "instance" && !second) continue;
      if (imports.length + declarations.length === entryLimit) {
        throw limitError("maxLeanEntries", `Lean outline exceeds ${entryLimit} entries`, { line });
      }
      if (head === "import") {
        const index = second === "all" ? 2 : 1;
        if (words.length > index + 1) throw inputError(line, "expected one Lean module per import");
        imports.push(checkedName(words[index], line));
      } else {
        const composite = head === "class" && second === "inductive";
        const kind = composite ? "class inductive" : head;
        const local = checkedName(composite ? third : second, line);
        const name = local.startsWith("_root_.") ? local.slice(7) : prefix ? prefix + "." + local : local;
        declarations.push({ kind, name: checkedName(name, line), line });
      }
    }
  }
  if (!imports.length && !declarations.length) throw inputError(1, "expected a Lean import or named declaration");
  return { imports, declarations };
}
