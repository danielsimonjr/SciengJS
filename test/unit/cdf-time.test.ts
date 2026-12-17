/** The time conversions of the CDF stage. Each constant of a test comes from a hand calculation with the calendar. */
import { describe, expect, test } from "bun:test";
import { EPOCH_UNIX_MS, LEAP_SECONDS, LEAP_TABLE_END_MS, TT2000_NO_VALUE, epoch16ToUnixMs, epochToUnixMs, hasEpoch, tt2000ToUnixMs } from "../../src/cdf/time.ts";

const iso = (ms: number | undefined) => (ms === undefined ? "none" : new Date(ms).toISOString());
/** The TT2000 count of a UTC date and time: the UTC count, plus 32.184 s, plus the difference of TAI and UTC, from 2000-01-01T12:00. */
const tt = (utc: string, leap: number, extraNs = 0n) => BigInt(Date.parse(utc) - Date.UTC(2000, 0, 1, 12) + 32184 + leap * 1000) * 1000000n + extraNs;

describe("the epoch types", () => {
  test("CDF_EPOCH counts milliseconds from the year 0", () => {
    // 719528 days from 0000-01-01 to 1970-01-01: 1970 years of 365 days, plus 478 leap days (years 0 to 1968).
    expect(EPOCH_UNIX_MS).toBe(719528 * 86400000);
    expect(EPOCH_UNIX_MS).toBe(62167219200000);
    expect(iso(epochToUnixMs(62167219200000))).toBe("1970-01-01T00:00:00.000Z");
    expect(iso(epochToUnixMs(63113904000000))).toBe("2000-01-01T00:00:00.000Z");
    expect(epochToUnixMs(63113904000000.5)).toBe(946684800000.5);
    expect(iso(epochToUnixMs(31622400000))).toBe("0001-01-01T00:00:00.000Z");
  });
  test("a CDF_EPOCH value outside the years 1 to 9999, or not finite, has no value", () => {
    expect(hasEpoch(31622400000)).toBe(true);
    expect(hasEpoch(31622399999)).toBe(false);
    expect(hasEpoch(0)).toBe(false);
    expect(hasEpoch(-1e31)).toBe(false);
    expect(hasEpoch(Number.NaN)).toBe(false);
    expect(hasEpoch(Number.POSITIVE_INFINITY)).toBe(false);
    // 9999-12-31T23:59:59.999 is the last value.
    const last = Date.UTC(9999, 11, 31, 23, 59, 59, 999) + EPOCH_UNIX_MS;
    expect(last).toBe(315569519999999);
    expect([hasEpoch(last), hasEpoch(last + 1)]).toEqual([true, false]);
    expect([epochToUnixMs(0), epochToUnixMs(last + 1), iso(epochToUnixMs(last))]).toEqual([undefined, undefined, "9999-12-31T23:59:59.999Z"]);
  });
  test("CDF_EPOCH16 counts seconds from the year 0 and picoseconds in the second", () => {
    expect(iso(epoch16ToUnixMs(63113904000, 0))).toBe("2000-01-01T00:00:00.000Z");
    expect(epoch16ToUnixMs(63113904000, 5e11)).toBe(946684800500);
    expect(epoch16ToUnixMs(63113904001, 1.5e9)).toBe(946684801001.5);
    expect(epoch16ToUnixMs(63113904000, 999999999999)).toBe(946684800000 + 999.999999999);
  });
  test("a CDF_EPOCH16 value with a bad part has no value", () => {
    expect(epoch16ToUnixMs(-1e31, -1e31)).toBeUndefined();
    expect(epoch16ToUnixMs(63113904000, -1)).toBeUndefined();
    expect(epoch16ToUnixMs(63113904000, 1e12)).toBeUndefined();
    expect(epoch16ToUnixMs(63113904000, Number.NaN)).toBeUndefined();
    expect(epoch16ToUnixMs(Number.NaN, 0)).toBeUndefined();
    expect(epoch16ToUnixMs(31622399, 0)).toBeUndefined();
    expect(epoch16ToUnixMs(315569520000, 0)).toBeUndefined();
    expect(iso(epoch16ToUnixMs(31622400, 0))).toBe("0001-01-01T00:00:00.000Z");
    expect(iso(epoch16ToUnixMs(315569519999, 0))).toBe("9999-12-31T23:59:59.000Z");
  });
});

describe("CDF_TIME_TT2000", () => {
  test("the table of leap seconds has 28 entries from 1972 to 2017", () => {
    expect(LEAP_SECONDS).toHaveLength(28);
    expect(LEAP_SECONDS.map(([date, seconds]) => `${new Date(date).toISOString().slice(0, 10)} ${seconds}`)).toEqual([
      "1972-01-01 10",
      "1972-07-01 11",
      "1973-01-01 12",
      "1974-01-01 13",
      "1975-01-01 14",
      "1976-01-01 15",
      "1977-01-01 16",
      "1978-01-01 17",
      "1979-01-01 18",
      "1980-01-01 19",
      "1981-07-01 20",
      "1982-07-01 21",
      "1983-07-01 22",
      "1985-07-01 23",
      "1988-01-01 24",
      "1990-01-01 25",
      "1991-01-01 26",
      "1992-07-01 27",
      "1993-07-01 28",
      "1994-07-01 29",
      "1996-01-01 30",
      "1997-07-01 31",
      "1999-01-01 32",
      "2006-01-01 33",
      "2009-01-01 34",
      "2012-07-01 35",
      "2015-07-01 36",
      "2017-01-01 37",
    ]);
    expect(new Date(LEAP_TABLE_END_MS).toISOString()).toBe("2026-07-01T00:00:00.000Z");
  });
  test("the count 0 is 2000-01-01 at 11:58:55.816 UTC", () => {
    // 12:00:00 TT minus 32.184 s is 11:59:27.816 TAI, and TAI minus 32 s is UTC.
    expect(tt2000ToUnixMs(0n)).toEqual({ ms: Date.parse("2000-01-01T11:58:55.816Z"), note: "" });
  });
  test("a count gives its UTC date with the difference of its entry", () => {
    expect(iso(tt2000ToUnixMs(tt("2000-01-01T12:00:00.000Z", 32)).ms)).toBe("2000-01-01T12:00:00.000Z");
    expect(iso(tt2000ToUnixMs(tt("2010-06-15T08:30:00.250Z", 34)).ms)).toBe("2010-06-15T08:30:00.250Z");
    expect(iso(tt2000ToUnixMs(tt("1980-03-01T00:00:00.000Z", 19)).ms)).toBe("1980-03-01T00:00:00.000Z");
    expect(iso(tt2000ToUnixMs(tt("2020-02-29T23:59:59.999Z", 37)).ms)).toBe("2020-02-29T23:59:59.999Z");
    expect(tt2000ToUnixMs(tt("2020-02-29T23:59:59.999Z", 37, 500000n)).ms).toBe(Date.parse("2020-02-29T23:59:59.999Z") + 0.5);
    // A known count: 2017-01-01T00:00:00 UTC is 536500869184000000 ns.
    expect(tt("2017-01-01T00:00:00.000Z", 37)).toBe(536500869184000000n);
    expect(iso(tt2000ToUnixMs(536500869184000000n).ms)).toBe("2017-01-01T00:00:00.000Z");
  });
  test("each entry of the table starts at midnight UTC of its date", () => {
    for (let k = 1; k < LEAP_SECONDS.length; k++) {
      const [date, seconds] = LEAP_SECONDS[k]!;
      const midnight = new Date(date).toISOString();
      expect(iso(tt2000ToUnixMs(tt(midnight, seconds)).ms)).toBe(midnight);
      expect(tt2000ToUnixMs(tt(midnight, seconds, 1000000n)).ms).toBe(date + 1);
      // Two seconds before midnight, with the difference of the entry before: 23:59:59.
      expect(tt2000ToUnixMs(tt(midnight, seconds - 1, -1000000000n)).ms).toBe(date - 1000);
    }
  });
  test("a count in a leap second shows as the last millisecond of the day", () => {
    // 2016-12-31T23:59:60.500 UTC: half a second before the entry of 2017 starts.
    const inLeap = tt("2017-01-01T00:00:00.000Z", 37, -500000000n);
    expect(tt2000ToUnixMs(inLeap)).toEqual({ ms: Date.parse("2016-12-31T23:59:59.999Z"), note: "" });
    // The first instant of the leap second, and the instant one nanosecond before it.
    const start = tt("2017-01-01T00:00:00.000Z", 37, -1000000000n);
    expect(iso(tt2000ToUnixMs(start).ms)).toBe("2016-12-31T23:59:59.999Z");
    expect(tt2000ToUnixMs(start - 1000000n).ms).toBe(Date.parse("2016-12-31T23:59:59.999Z"));
    expect(tt2000ToUnixMs(start - 2000000n).ms).toBe(Date.parse("2016-12-31T23:59:59.998Z"));
    // A count between the last two milliseconds of the day keeps its part of a millisecond.
    expect(tt2000ToUnixMs(start - 1500000n).ms).toBe(Date.parse("2016-12-31T23:59:59.998Z") + 0.5);
    expect(iso(tt2000ToUnixMs(tt("2017-01-01T00:00:00.000Z", 37, -1n)).ms)).toBe("2016-12-31T23:59:59.999Z");
  });
  test("a count before 1972 uses 10 seconds and gives a note", () => {
    expect(tt2000ToUnixMs(tt("1971-12-31T23:59:59.000Z", 10))).toEqual({ ms: Date.parse("1971-12-31T23:59:59.000Z"), note: "before" });
    expect(tt2000ToUnixMs(tt("1960-01-01T00:00:00.000Z", 10))).toEqual({ ms: Date.parse("1960-01-01T00:00:00.000Z"), note: "before" });
    expect(tt2000ToUnixMs(tt("1972-01-01T00:00:00.000Z", 10)).note).toBe("");
  });
  test("a count after the end of the table uses 37 seconds and gives a note", () => {
    expect(tt2000ToUnixMs(tt("2026-06-30T23:59:59.999Z", 37))).toEqual({ ms: Date.parse("2026-06-30T23:59:59.999Z"), note: "" });
    expect(tt2000ToUnixMs(tt("2026-07-01T00:00:00.000Z", 37))).toEqual({ ms: Date.parse("2026-07-01T00:00:00.000Z"), note: "after" });
    expect(tt2000ToUnixMs(tt("2100-01-01T00:00:00.000Z", 37))).toEqual({ ms: Date.parse("2100-01-01T00:00:00.000Z"), note: "after" });
  });
  test("a count in the range of the fill value has no value", () => {
    expect(TT2000_NO_VALUE).toBe(-9223372036854775800n);
    expect(tt2000ToUnixMs(-9223372036854775808n)).toEqual({ ms: undefined, note: "" });
    expect(tt2000ToUnixMs(-9223372036854775807n)).toEqual({ ms: undefined, note: "" });
    expect(tt2000ToUnixMs(-9223372036854775801n)).toEqual({ ms: undefined, note: "" });
    // The first count with a value is about 292 years before 2000. The engine gives this date; no hand calculation checks its last digits.
    expect(iso(tt2000ToUnixMs(-9223372036854775800n).ms)).toBe("1707-09-22T12:12:00.962Z");
    // The largest count is about 292 years after 2000.
    expect(iso(tt2000ToUnixMs(9223372036854775807n).ms)).toBe("2292-04-11T11:46:07.670Z");
  });
});
