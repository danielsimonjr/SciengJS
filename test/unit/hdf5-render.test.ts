import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { check, render } from "../../src/index.ts";

const load = (name: string) => readFileSync(new URL(`../corpus/hdf5/${name}`, import.meta.url));
for (const [type, name, variable] of [["hdf5", "v3.h5", "scan/image"], ["netcdf4", "example.nc", "temperature"]] as const) {
  test(`${type} has a header, a plot, an image and a check`, async () => {
    const source = load(name);
    const options = { variable };
    const header = await render({ type, source, format: "json" });
    const data = JSON.parse(new TextDecoder().decode(header.bytes));
    expect(data.source).toBe(type);
    expect(data.schema).toBe("dataset");
    expect(data.variables).toContainEqual(expect.objectContaining({ name: variable, shape: [3, 4], type: "int16" }));
    const image = await render({ type, source, options, format: "png" });
    expect([...image.bytes.slice(16, 24)]).toEqual([0, 0, 0, 4, 0, 0, 0, 3]);
    const plot = await render({ type, source, options: { ...options, slice: 1 }, format: "svg" });
    expect(new TextDecoder().decode(plot.bytes)).toContain(variable);
    expect((await check({ type, source })).diagnostics.filter(item => item.severity === "error")).toEqual([]);
    expect((await check({ type, source: load("cycle.h5") })).diagnostics[0].code).toBe("E_INPUT");
  }, 30000);
}
