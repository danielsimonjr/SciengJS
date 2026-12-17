/**
 * The JCAMP-DX corpus of the tests: own spectra that the encoder of the tests writes. No file comes from an
 * instrument or from a database. `test/corpus/regenerate-jcamp.ts` writes the files.
 */
import { ASDF_FORMS, infraredSpectrum, jcampFile, type TestSpectrum } from "./jcamp-encode.ts";

/** An ultraviolet test spectrum: one absorption band on a rising X axis, with an X factor. */
function ultravioletSpectrum(): TestSpectrum {
  const ys: number[] = [];
  for (let i = 0; i < 41; i += 1) ys.push(Math.round(100 + 8000 * Math.exp(-(((i - 14) / 6) ** 2)) + 2500 * Math.exp(-(((i - 30) / 4) ** 2))));
  return { title: "Test dye in water", dataType: "UV/VIS SPECTRUM", xUnits: "NANOMETERS", yUnits: "ABSORBANCE", firstX: 200, lastX: 600, xFactor: 0.5, yFactor: 0.0001, ys };
}

const MASS_SPECTRUM = `##TITLE=Test ketone, electron ionization
##JCAMP-DX=4.24
##DATA TYPE=MASS SPECTRUM
##ORIGIN=the test corpus of the engine $$ no instrument made this file
##OWNER=public domain
##XUNITS=M/Z
##YUNITS=RELATIVE ABUNDANCE
##NPOINTS=12
##PEAK TABLE=(XY..XY)
15,180 27,90 29,45 39,60
41,120; 42,75; 43,1000; 44,24
57,15 58,270 59,9 71,6
##END=
`;

/** The good sources of the corpus, by file name. */
export function jcampCorpus(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const form of ASDF_FORMS) files[`infrared-${form}.jdx`] = jcampFile(infraredSpectrum(), form);
  files["ultraviolet-difdup.jdx"] = jcampFile(ultravioletSpectrum(), "difdup", 10);
  files["mass-peaks.jdx"] = MASS_SPECTRUM;
  return files;
}

/** Replaces the first line that starts with `start`. */
function swap(text: string, start: string, line: string | undefined): string {
  const lines = text.split("\n");
  const at = lines.findIndex((candidate) => candidate.startsWith(start));
  if (at < 0) throw new Error(`no line starts with ${start}`);
  if (line === undefined) lines.splice(at, 1);
  else lines[at] = line;
  return lines.join("\n");
}

/** The bad sources of the corpus, by file name, with the code and the line of the rejection. */
export function jcampBadCorpus(): Record<string, { source: string; code: string; line?: number }> {
  const dif = jcampFile(infraredSpectrum(), "dif");
  const affn = jcampFile(infraredSpectrum(), "affn");
  const lines = dif.split("\n");
  // Line 13 is the second data line. Its first Y value is the check of line 12.
  const wrongCheck = [...lines];
  wrongCheck[12] = wrongCheck[12]!.replace(/^(\d+)([@A-Ia-i])/, (_all, x: string, c: string) => x + (c === "I" ? "H" : "I"));
  const wrongStep = [...lines];
  wrongStep[11] = `${wrongStep[11]!.slice(0, -1)}${wrongStep[11]!.endsWith("0") ? "1" : "0"}`;
  const wrongX = affn.split("\n");
  wrongX[12] = wrongX[12]!.replace(/^\d+/, "3650");
  return {
    "y-check.jdx": { source: wrongCheck.join("\n"), code: "E_INPUT", line: 13 },
    "dif-step.jdx": { source: wrongStep.join("\n"), code: "E_INPUT", line: 13 },
    "x-check.jdx": { source: wrongX.join("\n"), code: "E_INPUT", line: 13 },
    "count.jdx": { source: swap(affn, "1200 ", undefined), code: "E_INPUT", line: 19 },
    "no-npoints.jdx": { source: swap(affn, "##NPOINTS=", undefined), code: "E_INPUT", line: 10 },
    "no-end.jdx": { source: swap(affn, "##END=", undefined), code: "E_INPUT" },
    "character.jdx": { source: swap(affn, "4000 ", "4000 95?4 9530"), code: "E_INPUT", line: 12 },
    "link.jdx": { source: swap(affn, "##DATA TYPE=", "##DATA TYPE=LINK"), code: "E_UNSUPPORTED", line: 3 },
    "blocks.jdx": { source: swap(affn, "##XUNITS=", "##BLOCKS=2"), code: "E_UNSUPPORTED", line: 4 },
    "ntuples.jdx": { source: swap(affn, "##XYDATA=", "##NTUPLES=NMR SPECTRUM"), code: "E_UNSUPPORTED", line: 11 },
    "xypoints.jdx": { source: swap(affn, "##XYDATA=", "##XYPOINTS=(XY..XY)"), code: "E_UNSUPPORTED", line: 11 },
    "peak-odd.jdx": { source: swap(MASS_SPECTRUM, "57,15", "57,15 58,270 59,9 71"), code: "E_INPUT", line: 12 },
  };
}
