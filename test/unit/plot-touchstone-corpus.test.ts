import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { readTouchstone, touchstoneToFigure, type TouchstoneOptions } from "../../src/plot/touchstone.ts";
import { xmlErrors } from "../support/xml-wellformed.ts";

const DIR = fileURLToPath(new URL("../corpus/touchstone/", import.meta.url));

interface Approval {
  entries: { source: string; options: TouchstoneOptions }[];
}

const approval = JSON.parse(readFileSync(join(DIR, "approval.json"), "utf8")) as Approval;
const read = (file: string): string => readFileSync(join(DIR, file), "utf8");

describe("touchstone corpus", () => {
  test("each source of the folder has an entry in approval.json", () => {
    const sources = readdirSync(DIR).filter((file) => file.endsWith(".snp")).sort();
    expect(approval.entries.map((entry) => entry.source).sort()).toEqual(sources);
  });

  for (const entry of approval.entries) {
    test(`${entry.source}: output is byte-exact with its expected svg and is well formed`, () => {
      const expected = read(entry.source.replace(/\.snp$/, ".expected.svg"));
      const { figure, warnings } = touchstoneToFigure(read(entry.source), entry.options);
      const svg = plotToSvg(figure).svg;
      expect(warnings).toEqual([]);
      expect(svg).toBe(expected);
      expect(xmlErrors(svg)).toEqual([]);
    });
  }

  test("the corpus holds each number format and each port count", () => {
    const files = approval.entries.map((entry) => readTouchstone(read(entry.source)));
    expect([...new Set(files.map((data) => data.format))].sort()).toEqual(["DB", "MA", "RI"]);
    expect([...new Set(files.map((data) => data.ports))].sort()).toEqual([1, 2, 3, 4]);
  });

  test("the header of each file is read", () => {
    expect(readTouchstone(read("antenna.snp"))).toMatchObject({ unit: "MHz", parameter: "S", format: "RI", resistance: 75, ports: 1 });
    expect(readTouchstone(read("coupler.snp"))).toMatchObject({ unit: "kHz", parameter: "S", format: "DB", resistance: 50, ports: 4 });
    expect(readTouchstone(read("divider.snp"))).toMatchObject({ unit: "GHz", format: "MA", ports: 3 });
    expect(readTouchstone(read("antenna.snp")).frequencies.length).toBe(21);
    expect(readTouchstone(read("coupler.snp")).frequencies).toEqual([100, 150, 200, 250, 300, 350, 400, 450, 500]);
    expect(readTouchstone(read("divider.snp")).lines.slice(0, 3)).toEqual([4, 7, 10]);
  });

  test("the three number formats of one filter give the same curves", () => {
    // The three files hold the same filter. Each file has 4 to 6 decimals, so the curves agree to 0.01 dB and 0.01 degrees.
    const curve = (file: string, view: "db" | "phase", name: string): number[] =>
      (touchstoneToFigure(read(file), { view, params: name }).figure.data[0] as { y: number[] }).y;
    for (const name of ["S11", "S21", "S12", "S22"]) {
      for (const view of ["db", "phase"] as const) {
        const ma = curve("filter-ma.snp", view, name);
        const db = curve("filter-db.snp", view, name);
        const ri = curve("filter-ri.snp", view, name);
        expect(ma.length).toBe(25);
        // The first points of S11 have a magnitude near 0.001, where 6 decimals limit the result.
        const from = name === "S11" || name === "S22" ? 4 : 0;
        for (let j = from; j < ma.length; j += 1) {
          expect(Math.abs(db[j]! - ma[j]!)).toBeLessThan(0.01);
          expect(Math.abs(ri[j]! - ma[j]!)).toBeLessThan(0.01);
        }
      }
    }
  });

  test("the filter has -3.01 dB at its cutoff, from the closed form of the filter", () => {
    // A Butterworth filter has the magnitude 1/sqrt(2) at its cutoff: 20*log10(1/sqrt(2)) = -3.0103 dB. The cutoff is record 10.
    const s21 = (touchstoneToFigure(read("filter-ri.snp"), { params: "S21" }).figure.data[0] as { x: number[]; y: number[] });
    expect(s21.x[9]).toBe(1);
    expect(s21.y[9]).toBeCloseTo(-3.0103, 3);
    // Far over the cutoff the slope is 60 dB for each decade: at 2 GHz the value is -10*log10(1 + 2^6) = -18.129 dB.
    expect(s21.y[19]).toBeCloseTo(-18.129, 2);
  });

  test("the antenna has its lowest VSWR of 1.2 at 915 MHz", () => {
    // The file holds the reflection of the impedance 1.2 + jq, and q is 0 at 915 MHz. So the VSWR there is 1.2.
    const trace = touchstoneToFigure(read("antenna.snp"), { view: "vswr" }).figure.data[0] as { x: number[]; y: number[] };
    const low = Math.min(...trace.y);
    expect(trace.x[trace.y.indexOf(low)]).toBe(915);
    expect(low).toBeCloseTo(1.2, 4);
  });
});

describe("touchstone corpus: bad rows", () => {
  const dir = join(DIR, "bad");
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line?: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".snp")).sort());
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code}${want.line === undefined ? "" : ` on line ${want.line}`}`, () => {
      let caught: { code?: string; line?: number } = {};
      try {
        touchstoneToFigure(readFileSync(join(dir, file), "utf8"), {});
      } catch (error) {
        caught = error as { code?: string; line?: number };
      }
      expect({ code: caught.code, line: caught.line }).toEqual({ code: want.code, line: want.line });
    });
  }
});
