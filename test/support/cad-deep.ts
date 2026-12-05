// Deep CAD documents for the tests. The tree grows from the inside out in a loop, so the generator itself needs no
// call stack, and the Node script of the small stack test imports the same file (it holds only erasable types).

/** One node of a document as plain data. */
export type CadData = Record<string, unknown>;

/** The shape of the levels of a deep document. */
export type DeepShape = "chain" | "mixed" | "nest-first" | "nest-last" | "translate" | "rotate" | "scale" | "mirror";

/** The shapes in the order of the tests. */
export const DEEP_SHAPES: DeepShape[] = ["chain", "mixed", "nest-first", "nest-last", "translate", "rotate", "scale", "mirror"];

/** The unit cube at the bottom of a deep document. */
export const CUBE: CadData = { type: "cube", size: 1 };

function wrap(shape: DeepShape, level: number, inner: CadData): CadData {
  switch (shape) {
    case "chain":
      return { type: level % 3 === 0 ? "difference" : level % 3 === 1 ? "union" : "intersection", children: [inner] };
    case "mixed":
      return level % 2 === 0 ? { type: "union", children: [inner] } : { type: "translate", offset: [0, 0, 0], child: inner };
    case "nest-first":
      return { type: "union", children: [inner, CUBE] };
    case "nest-last":
      return { type: "union", children: [CUBE, inner] };
    case "translate":
      return { type: "translate", offset: [0, 0, 0], child: inner };
    case "rotate":
      return { type: "rotate", angles: [0, 0, 0], child: inner };
    case "scale":
      return { type: "scale", factor: 1, child: inner };
    default:
      return { type: "mirror", normal: [1, 0, 0], child: inner };
  }
}

/**
 * A document with `depth` levels of one shape around a bottom node. `chain` is a boolean node with one child, `mixed`
 * alternates a union and a translate, and `nest-first` and `nest-last` are unions of two children with the deep child
 * first or last.
 */
export function deep(shape: DeepShape, depth: number, bottom: CadData = CUBE): { version: 1; model: CadData } {
  let node = bottom;
  for (let level = 0; level < depth; level++) node = wrap(shape, level, node);
  return { version: 1, model: node };
}

/** The JSON text of a level: the text before the inner node and the text after it. */
function levelText(shape: DeepShape, level: number): [string, string] {
  const cube = JSON.stringify(CUBE);
  switch (shape) {
    case "chain":
      return [`{"type":"${level % 3 === 0 ? "difference" : level % 3 === 1 ? "union" : "intersection"}","children":[`, "]}"];
    case "mixed":
      return level % 2 === 0 ? ['{"type":"union","children":[', "]}"] : ['{"type":"translate","offset":[0,0,0],"child":', "}"];
    case "nest-first":
      return ['{"type":"union","children":[', `,${cube}]}`];
    case "nest-last":
      return [`{"type":"union","children":[${cube},`, "]}"];
    case "translate":
      return ['{"type":"translate","offset":[0,0,0],"child":', "}"];
    case "rotate":
      return ['{"type":"rotate","angles":[0,0,0],"child":', "}"];
    case "scale":
      return ['{"type":"scale","factor":1,"child":', "}"];
    default:
      return ['{"type":"mirror","normal":[1,0,0],"child":', "}"];
  }
}

/**
 * The JSON text of `deep(shape, depth)`. `JSON.stringify` recurses on the depth and overflows the stack of Bun at about
 * 20000 levels, so the text is joined from the pieces of the levels.
 */
export function deepSource(shape: DeepShape, depth: number, bottom: CadData = CUBE): string {
  const opens: string[] = [];
  const closes: string[] = [];
  for (let level = 0; level < depth; level++) {
    const [open, close] = levelText(shape, level);
    opens.push(open);
    closes.push(close);
  }
  return `{"version":1,"model":${opens.reverse().join("")}${JSON.stringify(bottom)}${closes.join("")}}`;
}
