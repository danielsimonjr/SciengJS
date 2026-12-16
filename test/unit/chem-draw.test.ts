import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chemToSvg, cleanToolkitSvg, CHEM_CANVAS_HEIGHT, CHEM_CANVAS_WIDTH, CHEM_MARGIN, toolkitMessage, type ChemToolkit } from "../../src/chem/draw.ts";
import { sanitizeSvg } from "../../src/svg/safe.ts";
import { rejectionOf } from "../support/rejections.ts";

const ETHANOL_MOL = readFileSync(fileURLToPath(new URL("../corpus/mol/ethanol.mol", import.meta.url)), "utf8");

describe("chemToSvg with the toolkit", () => {
  const size = (svg: string): number[] => /^<svg id="chem" [^>]*width="(\d+)px" height="(\d+)px" viewBox="(-?\d+) (-?\d+) /.exec(svg)!.slice(1).map(Number);

  test("the canvas is 800 by 600, and the margin is 10", () => {
    expect([CHEM_CANVAS_WIDTH, CHEM_CANVAS_HEIGHT, CHEM_MARGIN]).toEqual([800, 600, 10]);
  });

  test("the drawing is cropped: methane is a small picture in the middle of the canvas", async () => {
    const [width, height, left, top] = size((await chemToSvg("smiles", "C")).svg);
    expect(width!).toBeLessThan(80);
    expect(height!).toBeLessThan(60);
    // The label is at the centre of the canvas of 800 by 600.
    expect(left! + width! / 2).toBeGreaterThan(380);
    expect(left! + width! / 2).toBeLessThan(420);
    expect(top! + height! / 2).toBeGreaterThan(280);
    expect(top! + height! / 2).toBeLessThan(320);
  });

  test("the margin of the crop is 10 pixels: benzene has no label, and its lines start 10 pixels from the left side", async () => {
    const svg = (await chemToSvg("smiles", "c1ccccc1")).svg;
    const [, , left] = size(svg);
    const xs = [...svg.matchAll(/ x[12]="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(xs.length).toBeGreaterThan(11);
    expect(Math.min(...xs) - left!).toBeGreaterThan(9);
    expect(Math.min(...xs) - left!).toBeLessThan(14);
  });

  test("a charge and a stereo centre are in the drawing", async () => {
    const acetate = (await chemToSvg("smiles", "CC(=O)[O-].[Na+]")).svg;
    expect(acetate).toContain(">-</text>");
    expect(acetate).toContain(">+</text>");
    expect(acetate).toContain(">Na</text>");
    const alanine = (await chemToSvg("smiles", "C[C@H](N)C(=O)O")).svg;
    const plain = (await chemToSvg("smiles", "CC(N)C(=O)O")).svg;
    // The toolkit draws the hashed wedge bond of this stereo centre as lines in the colour of its stereo marks.
    expect(alanine).toContain('stroke="rgb(160,0,0)"');
    expect(alanine).toContain(">S</text>");
    expect(plain).not.toContain('stroke="rgb(160,0,0)"');
    expect(plain).toContain(">?</text>");
    // The crop does not hold the chirality note of the toolkit, so the note is off.
    expect(alanine + plain).not.toMatch(/enantiomer|chirality/);
  });

  test("the SVG holds no pointer element, one style element and one identifier", async () => {
    for (const [type, source] of [["smiles", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"], ["mol", ETHANOL_MOL]] as const) {
      const svg = (await chemToSvg(type, source)).svg;
      expect(svg).not.toContain("event");
      expect(svg).not.toContain('opacity="0"');
      expect(svg).not.toContain("<circle");
      expect(svg.match(/id="[^"]*"/g)).toEqual(['id="chem"']);
      expect(svg.match(/<style/g)?.length).toBe(1);
    }
  });

  test("a Molfile and a SMILES text of the same structure give the same labels", async () => {
    const label = (svg: string): string[] => [...svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]!).sort();
    expect(label((await chemToSvg("mol", ETHANOL_MOL)).svg)).toEqual(label((await chemToSvg("smiles", "CCO")).svg));
  });
});

describe("chemToSvg with a toolkit of the test", () => {
  const fake = (svg: string, atoms = 1): (() => Promise<ChemToolkit>) => {
    const molecule = { getAllAtoms: () => atoms, toSVG: () => svg };
    return async () => ({ Molecule: { fromSmiles: () => molecule, fromMolfile: () => molecule } });
  };

  test("the checks run before the toolkit loads", async () => {
    let loads = 0;
    const load = async (): Promise<ChemToolkit> => {
      loads++;
      return fake("<svg xmlns=\"http://www.w3.org/2000/svg\"/>")();
    };
    await rejectionOf(chemToSvg("smiles", "C(", load));
    await rejectionOf(chemToSvg("mol", "not a Molfile", load));
    expect(loads).toBe(0);
    await chemToSvg("smiles", "C", load);
    expect(loads).toBe(1);
  });

  test("the toolkit gets the checked text: the trimmed SMILES, and the Molfile to M  END", async () => {
    const seen: string[] = [];
    const molecule = { getAllAtoms: () => 1, toSVG: () => "<svg xmlns=\"http://www.w3.org/2000/svg\"/>" };
    const load = async (): Promise<ChemToolkit> => ({
      Molecule: {
        fromSmiles: (s) => (seen.push("smiles:" + s), molecule),
        fromMolfile: (s) => (seen.push("mol:" + s), molecule),
      },
    });
    await chemToSvg("smiles", " CCO\n", load);
    await chemToSvg("mol", ETHANOL_MOL + "> <x>\n1\n$$$$\n", load);
    expect(seen).toEqual(["smiles:CCO", "mol:" + ETHANOL_MOL]);
  });

  test("a structure with no atom after the parse rejects with E_INPUT", async () => {
    const err = await rejectionOf(chemToSvg("smiles", "C", fake("<svg xmlns=\"http://www.w3.org/2000/svg\"/>", 0)));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toBe("the toolkit cannot read the SMILES text: the structure has no atom");
  });

  test("an error of the toolkit rejects with E_INPUT and names the type", async () => {
    const load = async (): Promise<ChemToolkit> => ({
      Molecule: {
        fromSmiles: () => {
          throw new Error("Class$S18: SmilesParser: bad");
        },
        fromMolfile: () => {
          throw new TypeError("undefined is not an object");
        },
      },
    });
    const smiles = await rejectionOf(chemToSvg("smiles", "C", load));
    expect(smiles.code).toBe("E_INPUT");
    expect(smiles.message).toBe("the toolkit cannot read the SMILES text: SmilesParser: bad");
    const mol = await rejectionOf(chemToSvg("mol", ETHANOL_MOL, load));
    expect(mol.code).toBe("E_INPUT");
    expect(mol.message).toBe("the toolkit cannot read the Molfile: undefined is not an object");
  });

  test("a full call stack in the toolkit rejects with E_LIMIT", async () => {
    const load = async (): Promise<ChemToolkit> => ({
      Molecule: {
        fromSmiles: () => {
          throw new RangeError("Maximum call stack size exceeded");
        },
        fromMolfile: () => {
          throw new Error("unused");
        },
      },
    });
    expect((await rejectionOf(chemToSvg("smiles", "C", load))).code).toBe("E_LIMIT");
  });

  test("the SVG of the toolkit goes through the output sanitiser", async () => {
    const hostile = '<svg xmlns="http://www.w3.org/2000/svg" width="10px" height="10px">\n  <script>alert(1)</script>\n  <line x1="0" y1="0" x2="1" y2="1" onclick="x()" />\n</svg>';
    const out = await chemToSvg("smiles", "C", fake(hostile));
    expect(out.svg).not.toContain("script");
    expect(out.svg).not.toContain("onclick");
    expect(out.svg).toContain("<line ");
    expect(out.warnings.length).toBeGreaterThan(0);
    expect(out.svg).toBe(sanitizeSvg(hostile).svg);
  });

  test("a character that XML forbids in the SVG of the toolkit becomes U+FFFD with a warning", async () => {
    const out = await chemToSvg("smiles", "C", fake('<svg xmlns="http://www.w3.org/2000/svg"><text>a\uFFFFb</text></svg>'));
    expect(out.svg).toContain("a\uFFFDb");
    expect(out.warnings).toEqual(["each character outside the XML 1.0 range is shown as U+FFFD"]);
  });

  test("an SVG of the toolkit that is not well-formed rejects with E_INPUT", async () => {
    expect((await rejectionOf(chemToSvg("smiles", "C", fake("<svg><text></svg>")))).code).toBe("E_INPUT");
  });
});

describe("cleanToolkitSvg and toolkitMessage", () => {
  test("removes each line of class event and replaces the style line", () => {
    const raw = [
      '<svg id="chem">',
      '  <style> #chem text {font-family: sans-serif;} #chem { pointer-events:none; } #chem .event  { pointer-events:all; } </style>',
      '  <line x1="1" />',
      '  <line id="chem:Bond:0" class="event" x1="1" opacity="0" />',
      '  <circle id="chem:Atom:0" class="event" cx="1" opacity="0" />',
      "</svg>",
    ].join("\n");
    expect(cleanToolkitSvg(raw)).toBe(
      [
        '<svg id="chem">',
        "  <style> #chem text {font-family: sans-serif;} #chem line { stroke-linecap:round; } #chem polygon { stroke-linejoin:round; } </style>",
        '  <line x1="1" />',
        "</svg>",
      ].join("\n"),
    );
  });

  test("the class name of the compiled Java leaves the message", () => {
    expect(toolkitMessage(new Error("Class$S18: SmilesParser: x"))).toBe("SmilesParser: x");
    expect(toolkitMessage(new Error("a Class$S18: b"))).toBe("a Class$S18: b");
    expect(toolkitMessage("text")).toContain("text");
  });
});
