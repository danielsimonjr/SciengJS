/** The drawing of a chemical structure: the checked source, the toolkit, and the clean-up of its SVG. */
import { RenderError } from "../errors.ts";
import { stackOverflowError } from "../nesting.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import { describeThrown } from "../worker/thrown.ts";
import { checkMolfile, checkSmiles } from "./source.ts";

/** The input types of the chem stage. */
export type ChemType = "smiles" | "mol";

/** The width of the canvas of the toolkit, in CSS pixels. The drawing is cropped to the structure. */
export const CHEM_CANVAS_WIDTH = 800;

/** The height of the canvas of the toolkit, in CSS pixels. */
export const CHEM_CANVAS_HEIGHT = 600;

/** The margin around the cropped structure, in CSS pixels. */
export const CHEM_MARGIN = 10;

/** The identifier of the SVG. A fixed text, because the toolkit counts its own identifiers in a worker. */
const SVG_ID = "chem";

/** The canvas of one drawing: its size in CSS pixels, and the identifier of its SVG. */
export interface ChemCanvas {
  width: number;
  height: number;
  /** The `id` of the `svg` element. The style rules of the drawing name it. */
  id: string;
}

/** The canvas of a drawing of one structure. */
const CANVAS: ChemCanvas = { width: CHEM_CANVAS_WIDTH, height: CHEM_CANVAS_HEIGHT, id: SVG_ID };

/** The style element of a drawing. It replaces the style of the toolkit, which holds rules for pointer events. */
function styleOf(id: string): string {
  return `  <style> #${id} text {font-family: sans-serif;} #${id} line { stroke-linecap:round; } #${id} polygon { stroke-linejoin:round; } </style>`;
}

/**
 * The options of the SVG writer of the toolkit. The crop does not hold the chirality note that the toolkit writes
 * below a structure ("this enantiomer"), so the note is off. The wedge bonds and the CIP labels stay.
 */
const DRAW_OPTIONS = { autoCrop: true, autoCropMargin: CHEM_MARGIN, suppressChiralText: true } as const;

/** The SVG of one structure, with the warnings of the output sanitiser. */
export interface ChemSvg {
  svg: string;
  warnings: string[];
}

/** One molecule of the toolkit: the part of its interface that the stage calls. */
interface ToolkitMolecule {
  getAllAtoms(): number;
  toSVG(width: number, height: number, id: string, options: { autoCrop: boolean; autoCropMargin: number; suppressChiralText: boolean }): string;
}

/** The toolkit: the part of its interface that the stage calls. */
export interface ChemToolkit {
  Molecule: {
    fromSmiles(smiles: string): ToolkitMolecule;
    fromMolfile(molfile: string): ToolkitMolecule;
  };
}

let toolkit: Promise<ChemToolkit> | undefined;

/**
 * Loads the toolkit on first use, with a dynamic import. So a module that imports this file, and each other stage,
 * pays no start time of the toolkit. A toolkit that cannot load rejects with E_STAGE_MISSING.
 */
export function loadChemToolkit(): Promise<ChemToolkit> {
  if (toolkit === undefined) {
    const started = import("openchemlib").then(
      (module) => module as unknown as ChemToolkit,
      (err: unknown) => {
        throw new RenderError("E_STAGE_MISSING", "the chemistry toolkit openchemlib cannot load: " + describeThrown(err));
      },
    );
    toolkit = started;
    started.catch(() => {
      if (toolkit === started) toolkit = undefined;
    });
  }
  return toolkit;
}

/**
 * Removes the parts of the toolkit SVG that a static drawing does not need: each invisible pointer element (class
 * `event`), and the style element, which gets the fixed text of the stage. The toolkit writes one element on a line.
 * The style rules name `id`, the identifier of the drawing.
 */
export function cleanToolkitSvg(svg: string, id: string = SVG_ID): string {
  const style = styleOf(id);
  const lines: string[] = [];
  for (const line of svg.split("\n")) {
    if (line.includes('class="event"')) continue;
    lines.push(line.trimStart().startsWith("<style") ? style : line);
  }
  return lines.join("\n");
}

/**
 * Draws one checked source with the toolkit and returns the cleaned SVG, before the output sanitiser. `what` names
 * the source in a message. A source that the toolkit cannot read rejects with E_INPUT and the message of the toolkit.
 * A full call stack in the toolkit rejects with E_LIMIT.
 */
export function drawChecked(molecules: ChemToolkit["Molecule"], type: ChemType, text: string, what: string, canvas: ChemCanvas = CANVAS): string {
  let raw: string;
  try {
    const molecule = type === "smiles" ? molecules.fromSmiles(text) : molecules.fromMolfile(text);
    if (molecule.getAllAtoms() === 0) throw new Error("the structure has no atom");
    raw = molecule.toSVG(canvas.width, canvas.height, canvas.id, DRAW_OPTIONS);
  } catch (err) {
    const overflow = stackOverflowError(err);
    if (overflow !== undefined) throw overflow;
    throw new RenderError("E_INPUT", `the toolkit cannot read the ${what}: ${toolkitMessage(err)}`);
  }
  return cleanToolkitSvg(raw, canvas.id);
}

/**
 * Draws one structure to SVG. The source checks run first, then the toolkit loads. A source that the toolkit cannot
 * read rejects with E_INPUT and the message of the toolkit. A full call stack in the toolkit rejects with E_LIMIT. The SVG goes through the output sanitiser.
 */
export async function chemToSvg(type: ChemType, source: string, load: () => Promise<ChemToolkit> = loadChemToolkit): Promise<ChemSvg> {
  const checked = type === "smiles" ? checkSmiles(source) : checkMolfile(source);
  const { Molecule } = await load();
  const clean = sanitizeSvg(drawChecked(Molecule, type, checked.text, type === "smiles" ? "SMILES text" : "Molfile"));
  return { svg: clean.svg, warnings: clean.warnings };
}

/** The message of a toolkit error, without the class name that the compiled Java puts before it. */
export function toolkitMessage(err: unknown): string {
  return describeThrown(err).replace(/^Class\$\w+: /, "");
}
