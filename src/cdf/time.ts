/** The count of milliseconds from the year 0, 1 January, to 1 January 1970: 719528 days. */
export const EPOCH_UNIX_MS = 62167219200000;
/** The first CDF_EPOCH value with a date: 1 January of the year 1. The year 0 has 366 days. */
const EPOCH_FIRST = 31622400000;
/** The CDF_EPOCH value of 1 January of the year 10000: the first value after the range of a date axis. */
const EPOCH_END = 315569520000000;
/** The count of picoseconds in one second. */
const PICO_IN_SECOND = 1e12;

/**
 * The difference of TAI and UTC in seconds from a UTC date, as the count of milliseconds from 1970. The table ends
 * with the leap second of the end of 2016. The author knows of no later leap second up to LEAP_TABLE_END_MS; this
 * knowledge is not verified against the bulletins of the IERS.
 */
export const LEAP_SECONDS: ReadonlyArray<readonly [number, number]> = (
  [
    [1972, 1, 10],
    [1972, 7, 11],
    [1973, 1, 12],
    [1974, 1, 13],
    [1975, 1, 14],
    [1976, 1, 15],
    [1977, 1, 16],
    [1978, 1, 17],
    [1979, 1, 18],
    [1980, 1, 19],
    [1981, 7, 20],
    [1982, 7, 21],
    [1983, 7, 22],
    [1985, 7, 23],
    [1988, 1, 24],
    [1990, 1, 25],
    [1991, 1, 26],
    [1992, 7, 27],
    [1993, 7, 28],
    [1994, 7, 29],
    [1996, 1, 30],
    [1997, 7, 31],
    [1999, 1, 32],
    [2006, 1, 33],
    [2009, 1, 34],
    [2012, 7, 35],
    [2015, 7, 36],
    [2017, 1, 37],
  ] as const
).map(([year, month, seconds]) => [Date.UTC(year, month - 1, 1), seconds] as const);

/** The UTC date after which the table can be old: 1 July 2026. A later value gives a warning. */
export const LEAP_TABLE_END_MS = Date.UTC(2026, 6, 1);
/** A CDF_TIME_TT2000 count below this number has no value. The fill value and the pad value of the library are below it. */
export const TT2000_NO_VALUE = -9223372036854775800n;

/** 1 January 2000, 12:00, as a count of milliseconds from 1970 with no time scale. */
const J2000_MS = Date.UTC(2000, 0, 1, 12);
/** The difference of Terrestrial Time and TAI in milliseconds. */
const TT_MINUS_TAI_MS = 32184;
const NS_IN_MS = 1000000n;
/** The TT2000 count at which each entry of the table starts. */
const LEAP_STARTS: readonly bigint[] = LEAP_SECONDS.map(([date, seconds]) => BigInt(date - J2000_MS + TT_MINUS_TAI_MS + seconds * 1000) * NS_IN_MS);

/** True when a CDF_EPOCH value is a date of the years 1 to 9999. The fill value of the library and the value 0 are not. */
export function hasEpoch(value: number): boolean {
  return value >= EPOCH_FIRST && value < EPOCH_END;
}

/** The UTC count of milliseconds from 1970 of a CDF_EPOCH value, or undefined for a value with no date. */
export function epochToUnixMs(value: number): number | undefined {
  return hasEpoch(value) ? value - EPOCH_UNIX_MS : undefined;
}

/** True when the two parts of a CDF_EPOCH16 value give a date of the years 1 to 9999. */
export function hasEpoch16(seconds: number, pico: number): boolean {
  return hasEpoch(seconds * 1000) && pico >= 0 && pico < PICO_IN_SECOND;
}

/** The UTC count of milliseconds from 1970 of a CDF_EPOCH16 value, or undefined for a value with no date. */
export function epoch16ToUnixMs(seconds: number, pico: number): number | undefined {
  return hasEpoch16(seconds, pico) ? (seconds - EPOCH_UNIX_MS / 1000) * 1000 + pico / 1e9 : undefined;
}

/** The UTC date of a TT2000 count. `note` is `before` for a count before the table, and `after` for a count after its end. */
export interface Tt2000Date {
  ms: number | undefined;
  note: "" | "before" | "after";
}

/**
 * The UTC count of milliseconds from 1970 of a CDF_TIME_TT2000 count. The count is nanoseconds of Terrestrial Time
 * from 1 January 2000, 12:00. UTC is that time minus 32.184 seconds, minus the difference of TAI and UTC of the
 * table. A count before 1972 uses the first difference. A count in a leap second gives the last millisecond of its day.
 */
export function tt2000ToUnixMs(count: bigint): Tt2000Date {
  if (count < TT2000_NO_VALUE) return { ms: undefined, note: "" };
  let entry = -1;
  while (entry + 1 < LEAP_STARTS.length && count >= LEAP_STARTS[entry + 1]!) entry += 1;
  const seconds = LEAP_SECONDS[Math.max(entry, 0)]![1];
  // The whole milliseconds are exact. A number cannot hold each count of nanoseconds.
  const tt = Number(count / NS_IN_MS) + Number(count % NS_IN_MS) / 1e6;
  let ms = J2000_MS + tt - TT_MINUS_TAI_MS - seconds * 1000;
  const next = LEAP_SECONDS[entry + 1];
  if (next !== undefined && ms > next[0] - 1) ms = next[0] - 1;
  return { ms, note: entry < 0 ? "before" : ms >= LEAP_TABLE_END_MS ? "after" : "" };
}
