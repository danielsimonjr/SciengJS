import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { render as hdf5 } from "../../src/hdf5/backend.ts";
import { render as netcdf } from "../../src/netcdf/backend.ts";
import { isJpeg, isWebp, jpegSize, webpSize } from "../support/image-size.ts";
import { testSettings } from "../support/settings.ts";

const classic = readFileSync(new URL("../corpus/netcdf/classic5.nc", import.meta.url));
const hdf = readFileSync(new URL("../corpus/hdf5/v3.h5", import.meta.url));
const browser = process.env.SCIENG_BROWSER ?? "";

for (const format of ["jpeg", "webp"] as const) {
  test(`only model vectors can use the plot stage for ${format}`, async () => {
    for (const type of ["netcdf", "hdf5", "netcdf4"] as const) {
      const render = type === "netcdf" ? netcdf : hdf5;
      const source = type === "netcdf" ? classic : hdf;
      const options = type === "netcdf" ? {} : { variable: "scan/line" };
      const job = { type, source, options, format, settings: testSettings() };
      await expect(render(job)).rejects.toThrow("needs at least two dimensions");
      await expect(render({ ...job, fromModel: true })).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
      await expect(render({ ...job, fromModel: true, options: { ...options, quality: 0 } })).rejects.toThrow("option quality");
    }
  });

  test.skipIf(!existsSync(browser))(`the model ${format} uses the plot for a vector and the colour map for a plane`, async () => {
    const job = { type: "netcdf" as const, source: classic, fromModel: true, format, settings: testSettings({ browser }) };
    const plot = await netcdf({ ...job, options: {} });
    const size = format === "jpeg" ? jpegSize : webpSize;
    expect((format === "jpeg" ? isJpeg : isWebp)(plot.bytes)).toBe(true);
    expect(size(plot.bytes)).toEqual({ width: 700, height: 450 });
    expect(plot.warnings).toContain("the plot omits 1 missing point(s)");
    const plane = await netcdf({ ...job, options: { variable: "grid" } });
    expect(size(plane.bytes)).toEqual({ width: 3, height: 3 });
  }, 60000);
}
