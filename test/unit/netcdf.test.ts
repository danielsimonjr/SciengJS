import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readNetcdf } from "../../src/netcdf/reader.ts";
import { render } from "../../src/netcdf/backend.ts";
import { checkSource } from "../../src/check/stages.ts";
import { testSettings } from "../support/settings.ts";
import expected from "../corpus/netcdf/expected.json" with { type: "json" };

const bytes = (name: string) => new Uint8Array(readFileSync(new URL("../corpus/netcdf/" + name, import.meta.url)));

for (const [name, entry] of Object.entries(expected)) {
  test(name + " matches the official netCDF library writer", () => {
    const file = readNetcdf(bytes(name));
    expect(file.header.format).toBe(entry.format);
    expect(file.header.variables).toHaveLength(entry.variables);
    expect(file.header.dimensions[0]).toEqual({ name: "time", length: 3, unlimited: true });
    const values = (key: string, length = 3) => Array.from({ length }, (_, i) => file.variables.find((v) => v.name === key)!.value(i));
    if (name === "single.nc") {
      expect(values("small")).toEqual([7, 8, 9]);
      return;
    }
    expect(file.header.attributes[0]?.values).toEqual(["Observation"]);
    expect(values("time")).toEqual([0, 10, 20]);
    expect(values("temperature")).toEqual([280, NaN, 300]);
    expect(values("x")).toEqual([4, 5, 6]);
    expect(values("grid", 9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    for (const variable of file.variables.filter((v) => v.name.startsWith("type"))) expect(values(variable.name)).toEqual([10, 20, 30]);
    expect(file.variables.some((v) => v.name === "code")).toBe(false);
  });
}

test("truncated files, invalid tags, counts, offsets, shapes and types reject", () => {
  const source = bytes("single.nc");
  for (let i = 0; i < source.length; i++) expect(() => readNetcdf(source.subarray(0, i))).toThrow();
  for (const [at, value] of [[0, 0], [8, 9], [12, 4097], [16, 257], [32, 1], [56, 17], [60, 1], [72, 7], [76, 8], [80, 80], [80, 1000]] as const) {
    const bad = source.slice();
    new DataView(bad.buffer).setUint32(at, value);
    expect(() => readNetcdf(bad)).toThrow();
  }
});

test("the worker gives the header, a labeled plot, a plane and check mode", async () => {
  const source = bytes("classic5.nc");
  const settings = testSettings();
  const job = { source, type: "netcdf" as const, options: {}, settings };
  const header = await render({ ...job, format: "json" });
  expect(JSON.parse(new TextDecoder().decode(header.bytes))).toMatchObject({ source: "netcdf", schema: "dataset", format: "CDF-5" });
  const plot = await render({ ...job, format: "svg" });
  const svg = new TextDecoder().decode(plot.bytes);
  expect(svg).toContain("Air temperature (K)");
  expect(svg).toContain("time (s)");
  const plane = await render({ ...job, format: "png", options: { variable: "grid" } });
  expect([...plane.bytes.subarray(16, 24)]).toEqual([0, 0, 0, 3, 0, 0, 0, 3]);
  expect(await checkSource("netcdf", source, settings)).toEqual([]);
  expect((await checkSource("netcdf", source.subarray(0, 16), settings))[0]?.code).toBe("E_INPUT");
});
