import { expect, test } from "bun:test";
import { science } from "./science.ts";
import { scienceCaps, scienceNotes, scienceSize } from "./science-size.ts";

test("each science type has a generator note or a reason for no measurement", () => {
  expect(Object.keys(scienceNotes).sort()).toEqual(Object.keys(science).sort());
});

for (const name of ["plot", "csv", "tsv", "jcamp", "wavedrom", "vcd", "touchstone", "fits", "las", "dicom", "netcdf"]) {
  test("the " + name + " generator extends the pinned fixture with readable data", async () => {
    const target = Math.min(32 * 1024, scienceCaps[name]?.bytes ?? Infinity);
    const source = await scienceSize[name](target);
    expect(source.length).toBeLessThanOrEqual(target);
    expect(source.length).toBeGreaterThan(target * 0.9);
    expect(await science[name](source)).toBeDefined();
    const next = await scienceSize[name](target * 2);
    if (scienceCaps[name]?.bytes === target) expect(next).toEqual(source);
    else expect(next.length).toBeGreaterThan(source.length);
  });
}

test("VCD keeps the additional declarations in both samples", async () => {
  for (const target of [102400,1048576]) {
    const source = await scienceSize.vcd(target);
    const native = await science.vcd(source) as { variables: unknown[] };
    expect(source.length).toBeGreaterThan(target * 0.98);
    expect(native.variables.length).toBeGreaterThan(target / 100);
  }
});

for (const type of ["cdf", "hdf5", "netcdf4"]) {
  if (!process.env.SCIENG_SIZE_PYTHON) continue;
  test(type + " retains multiple rows from the optional corpus writer", async () => {
    const data = await scienceSize[type](102400);
    expect(data.length).toBeGreaterThan(95000);
    expect(data.length).toBeLessThanOrEqual(102400);
    const model = await science[type](data);
    expect(model).toHaveProperty("variables.0.values");
  }, 65000);
}
