/** The date axis of the plot stage: the tick steps, the labels, the limits of the years and the keys that reject. */
import { describe, expect, test } from "bun:test";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { readPlotFigure } from "../../src/plot/reader.ts";
import { plotStructure } from "../../src/plot/structure.ts";
import { DATE_END_MS, DATE_START_MS, MAX_DATE_TICKS, dateTicks } from "../../src/plot/ticks.ts";
import { rejection } from "../support/rejections.ts";

const at = (text: string) => Date.parse(text);
const labels = (from: string, to: string) => dateTicks(at(from), at(to)).map((tick) => tick.label);
const values = (from: string, to: string) => dateTicks(at(from), at(to)).map((tick) => new Date(tick.value).toISOString());
/** The text content of each text element, in document order. */
const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1] as string);
const figure = (x: number[], layout: Record<string, unknown> = {}) => ({ data: [{ type: "scatter", mode: "lines", x, y: x.map((_v, k) => k) }], layout: { xaxis: { type: "date" }, ...layout } });

describe("dateTicks: the step", () => {
  test("the limits of a date axis are the years 1 to 9999", () => {
    expect([DATE_START_MS, DATE_END_MS, MAX_DATE_TICKS]).toEqual([-62135596800000, 253402300800000, 6]);
    const first = new Date(0);
    first.setUTCFullYear(1, 0, 1);
    first.setUTCHours(0, 0, 0, 0);
    expect(first.getTime()).toBe(DATE_START_MS);
    expect(new Date(DATE_END_MS - 1).toISOString()).toBe("9999-12-31T23:59:59.999Z");
  });
  test("a range of milliseconds uses a step of 1, 2, 5, 10, 20, 50, 100, 200 or 500 milliseconds", () => {
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:00.005Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.001", "10:00:00.002", "10:00:00.003", "10:00:00.004", "10:00:00.005"]);
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:00.006Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.002", "10:00:00.004", "10:00:00.006"]);
    expect(labels("2020-03-01T10:00:00.001Z", "2020-03-01T10:00:00.024Z")).toEqual(["2020-03-01 10:00:00.005", "10:00:00.010", "10:00:00.015", "10:00:00.020"]);
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:00.050Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.010", "10:00:00.020", "10:00:00.030", "10:00:00.040", "10:00:00.050"]);
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:00.110Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.020", "10:00:00.040", "10:00:00.060", "10:00:00.080", "10:00:00.100"]);
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:00.290Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.050", "10:00:00.100", "10:00:00.150", "10:00:00.200", "10:00:00.250"]);
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:00.590Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.100", "10:00:00.200", "10:00:00.300", "10:00:00.400", "10:00:00.500"]);
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:01.190Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.200", "10:00:00.400", "10:00:00.600", "10:00:00.800", "10:00:01.000"]);
    expect(labels("2020-03-01T10:00:00.000Z", "2020-03-01T10:00:02.900Z")).toEqual(["2020-03-01 10:00:00.000", "10:00:00.500", "10:00:01.000", "10:00:01.500", "10:00:02.000", "10:00:02.500"]);
  });
  test("a range of seconds uses a step of 1, 2, 5, 10, 15 or 30 seconds", () => {
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:00:05Z")).toEqual(["2020-03-01 10:00:00", "10:00:01", "10:00:02", "10:00:03", "10:00:04", "10:00:05"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:00:11Z")).toEqual(["2020-03-01 10:00:00", "10:00:02", "10:00:04", "10:00:06", "10:00:08", "10:00:10"]);
    expect(labels("2020-03-01T10:00:01Z", "2020-03-01T10:00:29Z")).toEqual(["2020-03-01 10:00:05", "10:00:10", "10:00:15", "10:00:20", "10:00:25"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:00:59Z")).toEqual(["2020-03-01 10:00:00", "10:00:10", "10:00:20", "10:00:30", "10:00:40", "10:00:50"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:01:29Z")).toEqual(["2020-03-01 10:00:00", "10:00:15", "10:00:30", "10:00:45", "10:01:00", "10:01:15"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:02:59Z")).toEqual(["2020-03-01 10:00:00", "10:00:30", "10:01:00", "10:01:30", "10:02:00", "10:02:30"]);
  });
  test("a range of minutes uses a step of 1, 2, 5, 10, 15 or 30 minutes", () => {
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:05:59Z")).toEqual(["2020-03-01 10:00", "10:01", "10:02", "10:03", "10:04", "10:05"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:11:00Z")).toEqual(["2020-03-01 10:00", "10:02", "10:04", "10:06", "10:08", "10:10"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:29:00Z")).toEqual(["2020-03-01 10:00", "10:05", "10:10", "10:15", "10:20", "10:25"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T10:59:00Z")).toEqual(["2020-03-01 10:00", "10:10", "10:20", "10:30", "10:40", "10:50"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T11:29:00Z")).toEqual(["2020-03-01 10:00", "10:15", "10:30", "10:45", "11:00", "11:15"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T12:59:00Z")).toEqual(["2020-03-01 10:00", "10:30", "11:00", "11:30", "12:00", "12:30"]);
  });
  test("a range of hours uses a step of 1, 2, 3, 6 or 12 hours", () => {
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T15:59:00Z")).toEqual(["2020-03-01 10:00", "11:00", "12:00", "13:00", "14:00", "15:00"]);
    expect(labels("2020-03-01T10:00:00Z", "2020-03-01T21:00:00Z")).toEqual(["2020-03-01 10:00", "12:00", "14:00", "16:00", "18:00", "20:00"]);
    expect(labels("2020-03-01T09:00:00Z", "2020-03-02T02:00:00Z")).toEqual(["2020-03-01 09:00", "12:00", "15:00", "18:00", "21:00", "00:00"]);
    expect(labels("2020-03-01T00:00:00Z", "2020-03-02T11:00:00Z")).toEqual(["2020-03-01 00:00", "06:00", "12:00", "18:00", "00:00", "06:00"]);
    expect(labels("2020-03-01T00:00:00Z", "2020-03-03T23:00:00Z")).toEqual(["2020-03-01 00:00", "12:00", "00:00", "12:00", "00:00", "12:00"]);
  });
  test("a range of days uses a step of 1, 2, 5 or 10 days from 1 January 1970", () => {
    expect(labels("2020-03-01T00:00:00Z", "2020-03-06T23:00:00Z")).toEqual(["2020-03-01", "2020-03-02", "2020-03-03", "2020-03-04", "2020-03-05", "2020-03-06"]);
    expect(values("2020-03-01T00:00:00Z", "2020-03-06T23:00:00Z")[5]).toBe("2020-03-06T00:00:00.000Z");
    // 2020-03-01 is day 18322 from 1970, an even number.
    expect(labels("2020-03-01T00:00:00Z", "2020-03-12T00:00:00Z")).toEqual(["2020-03-01", "2020-03-03", "2020-03-05", "2020-03-07", "2020-03-09", "2020-03-11"]);
    expect(labels("2020-03-01T00:00:00Z", "2020-03-25T00:00:00Z")).toEqual(["2020-03-04", "2020-03-09", "2020-03-14", "2020-03-19", "2020-03-24"]);
    expect(labels("2020-03-01T00:00:00Z", "2020-04-25T00:00:00Z")).toEqual(["2020-03-09", "2020-03-19", "2020-03-29", "2020-04-08", "2020-04-18"]);
  });
  test("a range of months uses a step of 1, 2, 3 or 6 months, on the first day of a month", () => {
    expect(values("2020-01-15T00:00:00Z", "2020-07-10T00:00:00Z")).toEqual(["2020-02-01", "2020-03-01", "2020-04-01", "2020-05-01", "2020-06-01", "2020-07-01"].map((d) => `${d}T00:00:00.000Z`));
    expect(labels("2020-01-15T00:00:00Z", "2020-07-10T00:00:00Z")).toEqual(["2020-02", "2020-03", "2020-04", "2020-05", "2020-06", "2020-07"]);
    expect(labels("2020-01-01T00:00:00Z", "2020-12-31T00:00:00Z")).toEqual(["2020-01", "2020-03", "2020-05", "2020-07", "2020-09", "2020-11"]);
    expect(labels("2020-02-01T00:00:00Z", "2021-06-30T00:00:00Z")).toEqual(["2020-04", "2020-07", "2020-10", "2021-01", "2021-04"]);
    expect(labels("2020-02-01T00:00:00Z", "2022-12-31T00:00:00Z")).toEqual(["2020-07", "2021-01", "2021-07", "2022-01", "2022-07"]);
  });
  test("a range of years uses a step of 1, 2 or 5 years times a power of ten", () => {
    expect(labels("2020-02-01T00:00:00Z", "2025-12-31T00:00:00Z")).toEqual(["2021", "2022", "2023", "2024", "2025"]);
    expect(values("2020-02-01T00:00:00Z", "2022-12-31T00:00:00Z").length).toBe(5);
    expect(labels("2001-01-01T00:00:00Z", "2012-06-01T00:00:00Z")).toEqual(["2002", "2004", "2006", "2008", "2010", "2012"]);
    expect(labels("2001-01-01T00:00:00Z", "2027-06-01T00:00:00Z")).toEqual(["2005", "2010", "2015", "2020", "2025"]);
    expect(labels("1961-01-01T00:00:00Z", "2020-06-01T00:00:00Z")).toEqual(["1970", "1980", "1990", "2000", "2010", "2020"]);
    expect(labels("1901-01-01T00:00:00Z", "2020-06-01T00:00:00Z")).toEqual(["1920", "1940", "1960", "1980", "2000", "2020"]);
    expect(labels("1701-01-01T00:00:00Z", "2020-06-01T00:00:00Z")).toEqual(["1750", "1800", "1850", "1900", "1950", "2000"]);
    expect(labels("1401-01-01T00:00:00Z", "2020-06-01T00:00:00Z")).toEqual(["1500", "1600", "1700", "1800", "1900", "2000"]);
    expect(dateTicks(DATE_START_MS, DATE_END_MS - 1).map((tick) => tick.label)).toEqual(["2000", "4000", "6000", "8000"]);
    expect(dateTicks(DATE_START_MS, at("5001-01-01T00:00:00Z")).map((tick) => tick.label)).toEqual(["1000", "2000", "3000", "4000", "5000"]);
    expect(dateTicks(DATE_START_MS, at("2600-01-01T00:00:00Z")).map((tick) => tick.label)).toEqual(["0500", "1000", "1500", "2000", "2500"]);
    expect(dateTicks(DATE_START_MS, at("0006-01-01T00:00:00Z")).map((tick) => tick.label)).toEqual(["0001", "0002", "0003", "0004", "0005", "0006"]);
    expect(dateTicks(DATE_START_MS, at("1300-01-01T00:00:00Z")).map((tick) => tick.label)).toEqual(["0200", "0400", "0600", "0800", "1000", "1200"]);
    expect(dateTicks(DATE_START_MS, at("7000-06-01T00:00:00Z")).map((tick) => tick.label)).toEqual(["2000", "4000", "6000"]);
    expect(dateTicks(DATE_START_MS, at("6000-06-01T00:00:00Z")).map((tick) => tick.label)).toEqual(["1000", "2000", "3000", "4000", "5000", "6000"]);
  });
  test("a tick of a year below 100 is on 1 January of that year", () => {
    const ticks = dateTicks(DATE_START_MS, at("0006-01-01T00:00:00Z"));
    expect(ticks[0]!.value).toBe(DATE_START_MS);
    expect(new Date(ticks[5]!.value).toISOString()).toBe("0006-01-01T00:00:00.000Z");
    const months = dateTicks(at("0050-11-15T00:00:00Z"), at("0051-02-15T00:00:00Z"));
    expect(months.map((tick) => `${tick.label} ${new Date(tick.value).toISOString()}`)).toEqual(["0050-12 0050-12-01T00:00:00.000Z", "0051-01 0051-01-01T00:00:00.000Z", "0051-02 0051-02-01T00:00:00.000Z"]);
  });
  test("the ticks stay in the years 1 to 9999 when the range is wider", () => {
    expect(dateTicks(DATE_START_MS - 86400000 * 400, at("0004-06-01T00:00:00Z")).map((tick) => tick.label)).toEqual(["0001", "0002", "0003", "0004"]);
    expect(dateTicks(at("9996-06-01T00:00:00Z"), DATE_END_MS + 86400000 * 400).map((tick) => tick.label)).toEqual(["9997", "9998", "9999"]);
    expect(dateTicks(DATE_END_MS, DATE_END_MS + 1000)).toEqual([]);
    expect(dateTicks(DATE_END_MS - 3, DATE_END_MS + 5).map((tick) => tick.label)).toEqual(["9999-12-31 23:59:59.997", "23:59:59.998", "23:59:59.999"]);
    expect(dateTicks(DATE_START_MS - 5, DATE_START_MS + 2).map((tick) => tick.label)).toEqual(["0001-01-01 00:00:00.000", "00:00:00.001", "00:00:00.002"]);
  });
  test("a range below one millisecond gives the ticks that it holds", () => {
    expect(dateTicks(1000.25, 1000.75)).toEqual([]);
    expect(dateTicks(999.5, 1000.5)).toEqual([{ value: 1000, label: "1970-01-01 00:00:01.000" }]);
    expect(dateTicks(1000, 1000)).toEqual([{ value: 1000, label: "1970-01-01 00:00:01.000" }]);
  });
  test("a range that is not finite, or with its ends in the wrong order, rejects", () => {
    for (const [min, max] of [[Number.NaN, 1], [0, Number.POSITIVE_INFINITY], [2, 1]] as const) {
      const err = rejection(() => dateTicks(min, max));
      expect([err.code, err.message]).toEqual(["E_INPUT", `dateTicks: min and max must be finite with min <= max (got ${min}, ${max})`]);
    }
  });
});

describe("a date axis in a figure", () => {
  const day = at("2021-05-04T00:00:00Z");
  test("the plotter draws the date labels, and the json output gives the type", () => {
    const fig = figure([day, day + 3600000, day + 7200000]);
    const { svg, warnings } = plotToSvg(fig);
    expect(warnings).toEqual([]);
    // The padded range is 23:54 to 02:06, so the step is 30 minutes.
    expect(texts(svg).filter((label) => label.includes(":"))).toEqual(["2021-05-04 00:00", "00:30", "01:00", "01:30", "02:00"]);
    expect(plotStructure(readPlotFigure(JSON.stringify(fig)).figure, "plot").axes[0]).toEqual({ id: "x", type: "date" });
  });
  test("a date axis on the vertical side draws the same labels", () => {
    const { svg } = plotToSvg({ data: [{ type: "scatter", x: [0, 1], y: [day, day + 86400000 * 4] }], layout: { yaxis: { type: "date" } } });
    expect(texts(svg).filter((label) => label.startsWith("2021"))).toEqual(["2021-05-04", "2021-05-05", "2021-05-06", "2021-05-07", "2021-05-08"]);
  });
  test("a date axis has no zero line, and a linear axis keeps it", () => {
    const zero = (type: string) => plotToSvg({ data: [{ type: "scatter", x: [-1000, 1000], y: [1, 2] }], layout: { xaxis: { type, zerolinecolor: "#abcdef" } } }).svg.includes("#abcdef");
    expect([zero("linear"), zero("date")]).toEqual([true, false]);
  });
  test("a range of a date axis sets the ends", () => {
    const { svg } = plotToSvg(figure([day], { xaxis: { type: "date", range: [at("2021-01-01T00:00:00Z"), at("2021-06-01T00:00:00Z")] } }));
    expect(texts(svg).filter((label) => label.startsWith("2021"))).toEqual(["2021-01", "2021-02", "2021-03", "2021-04", "2021-05", "2021-06"]);
  });
  test("a value or a range end outside the years 1 to 9999 rejects", () => {
    const message = (fig: unknown) => {
      const err = rejection(() => plotToSvg(fig as object));
      return `${err.code}: ${err.message}`;
    };
    expect(message(figure([day, DATE_END_MS]))).toBe("E_INPUT: data[0].x[1] must be a date of the years 1 to 9999 on a date axis");
    expect(message(figure([DATE_START_MS - 1, day]))).toBe("E_INPUT: data[0].x[0] must be a date of the years 1 to 9999 on a date axis");
    expect(plotToSvg(figure([DATE_START_MS, DATE_END_MS - 1])).warnings).toEqual([]);
    expect(message(figure([day], { xaxis: { type: "date", range: [DATE_START_MS - 1, day] } }))).toBe("E_INPUT: layout.xaxis.range must hold dates of the years 1 to 9999 on a date axis");
    expect(message(figure([day], { xaxis: { type: "date", range: [day, DATE_END_MS] } }))).toBe("E_INPUT: layout.xaxis.range must hold dates of the years 1 to 9999 on a date axis");
    expect(plotToSvg(figure([day], { xaxis: { type: "date", range: [DATE_END_MS - 1, DATE_START_MS] } })).warnings).toEqual([]);
  });
  test("a date axis takes no dtick and no tickformat", () => {
    const message = (axis: Record<string, unknown>) => {
      const err = rejection(() => plotToSvg(figure([day, day + 1000], { xaxis: { type: "date", ...axis } })));
      return `${err.code}: ${err.message}`;
    };
    expect(message({ dtick: 1000 })).toBe("E_INPUT: layout.xaxis.dtick is not permitted on a date axis");
    expect(message({ tickformat: ".1f" })).toBe("E_INPUT: layout.xaxis.tickformat is not permitted on a date axis");
  });
  test("the reader accepts the type date and rejects another type", () => {
    expect(readPlotFigure(JSON.stringify(figure([day]))).warnings).toEqual([]);
    const err = rejection(() => readPlotFigure(JSON.stringify(figure([day], { xaxis: { type: "category" } }))));
    expect(err.message).toContain("layout.xaxis.type");
  });
});
