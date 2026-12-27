import { expect, test } from "bun:test";
import { fixture } from "./fixtures.ts";
import { science, positions } from "./science.ts";

test("the science adapters keep all native data and identify source locations", () => {
  expect(Object.keys(science).length).toBe(14);
  expect(positions.slice().sort()).toEqual(["cdf", "csv", "fits", "jcamp", "las", "touchstone", "tsv", "vcd"]);
});

test("tables preserve quoted cells, headings and source lines before plotting", async () => {
  const csv = await science.csv(fixture("csv"));
  expect(csv).toHaveLength(5);
  expect(csv).toHaveProperty("0", { line: 1, fields: ["time, s", 'load "max"', "temp"] });
  expect(csv).toHaveProperty("4", { line: 5, fields: ["3", "0.5", "21"] });
  const tsv = await science.tsv(fixture("tsv"));
  expect(tsv).toHaveProperty("4", { line: 5, fields: ["3", "1", "1"] });
});

test("plot and measurement readers retain traces, samples and record lines", async () => {
  const plot = await science.plot(fixture("plot"));
  expect(plot).toHaveProperty("figure.data.2.y", [6.1, 7.9, 9.8, 12.2]);
  const spectrum = await science.jcamp(fixture("jcamp"));
  expect(spectrum).toHaveProperty("records.0.line", 1);
  expect(spectrum).toHaveProperty("x.60", 1000);
  const network = await science.touchstone(fixture("touchstone"));
  expect(network).toHaveProperty("lines.0", 4);
  expect(network).toHaveProperty("a.3.length", 25);
  expect(network).toHaveProperty("b.0.0", -0.00098);
});

test("wave readers retain all rows, scope lines and signal changes", async () => {
  expect(await science.wavedrom(fixture("wavedrom"))).toHaveProperty("rows.length", 11);
  const dump = await science.vcd(fixture("vcd"));
  expect(dump).toHaveProperty("scopes.0.line", 3);
  expect(dump).toHaveProperty("variables.length", 8);
  expect(dump).toHaveProperty("signals.length", 8);
});

test("FITS keeps cards, image samples and the columns of both table types", async () => {
  const file = await science.fits(fixture("fits"));
  expect(file).toHaveProperty("units.0.cards.0.keyword", "SIMPLE");
  expect(file).toHaveProperty("units.1.planes.0.values", new Float64Array([1, 2, 3, 4]));
  expect(file).toHaveProperty("units.2.table.columns.1.values.length", 3);
  expect(file).toHaveProperty("units.3.table.columns.0.values", new Float64Array([12.5, 13.25]));
});

test("CDF, LAS and DICOM retain values along with the native headers", async () => {
  const cdf = await science.cdf(fixture("cdf"));
  expect(cdf).toHaveProperty("variables.0.name", "series");
  expect(cdf).toHaveProperty("variables.0.values.numbers.length", 20000);
  expect(cdf).toHaveProperty("variables.0.values.numbers.19999", 11);
  const las = await science.las(fixture("las"));
  expect(las).toHaveProperty("header.pointCount", 5);
  expect(las).toHaveProperty("points.positions.length", 15);
  expect(las).toHaveProperty("rgb.length", 15);
  const image = await science.dicom(fixture("dicom"));
  expect(image).toHaveProperty("header.rows", 2);
  expect(image).toHaveProperty("native.length", 4);
  expect(image).toHaveProperty("native.buffer.byteLength", 4);
});

for (const [type, count, index, size] of [
  ["netcdf", 10, 2, 9],
  ["hdf5", 3, 2, 12],
  ["netcdf4", 1, 0, 12],
] as const) {
  test(type + " materializes every dataset with no retained accessor", async () => {
    const file = await science[type](fixture(type));
    expect(file).toHaveProperty("variables.length", count);
    expect(file).toHaveProperty("variables." + index + ".values.length", size);
    expect(file).not.toHaveProperty("variables.0.value");
    expect(() => structuredClone(file)).not.toThrow();
    if (type === "netcdf") {
      expect(file).toHaveProperty("variables.1.units", "K");
      expect(file).toHaveProperty("variables.1.values.0", 280);
      expect(file).toHaveProperty("variables.1.values.1", NaN);
      expect(file).toHaveProperty("variables.1.values.2", 300);
    }
    if (type === "netcdf4") expect(file).toHaveProperty("warnings.0", expect.stringContaining("skipped attributes"));
  });
}
