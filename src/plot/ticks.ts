import { RenderError } from "../errors.ts";

/** One tick of a logarithmic axis. */
export interface LogTick {
  value: number;
  major: boolean;
}

/** The most ticks that one axis draws. A larger request rejects with E_INPUT. */
export const MAX_TICKS = 1000;

/** Pads a range by 5 percent of its span on each side. */
export function paddedRange(min: number, max: number): [number, number] {
  const pad = (max - min) * 0.05;
  return [min - pad, max + pad];
}

/** Returns nice linear tick values covering [min, max], about five intervals. */
export function linearTicks(min: number, max: number): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
    throw new RenderError(
      "E_INPUT",
      `linearTicks: min and max must be finite with min <= max (got ${min}, ${max})`,
    );
  }
  let lo = min;
  let hi = max;
  if (lo === hi) {
    lo = min - 1;
    hi = max + 1;
  }
  const raw = (hi - lo) / 4;
  const exp = Math.floor(Math.log10(raw));
  const mag = Math.pow(10, exp);
  const f = raw / mag;
  let nf: number;
  if (f < 1.5) nf = 1;
  else if (f < 3) nf = 2;
  else if (f < 7) nf = 5;
  else nf = 10;
  const step = nf * mag;
  const first = Math.ceil(lo / step);
  const last = Math.floor(hi / step);
  const den = exp < 0 ? Math.pow(10, -exp) : 1;
  const ticks: number[] = [];
  for (let k = first; k <= last; k++) {
    ticks.push(exp < 0 ? (k * nf) / den : k * nf * mag);
  }
  return ticks;
}

/** Returns logarithmic ticks covering [min, max]: k * 10^n for k in 1..9, k = 1 is major. More than MAX_TICKS ticks rejects with E_INPUT. */
export function logTicks(min: number, max: number): LogTick[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || min > max) {
    throw new RenderError(
      "E_INPUT",
      `logTicks: min and max must be finite, positive, with min <= max (got ${min}, ${max})`,
    );
  }
  const firstDecade = Math.floor(Math.log10(min));
  const lastDecade = Math.ceil(Math.log10(max));
  if ((lastDecade - firstDecade + 1) * 9 > MAX_TICKS) {
    throw new RenderError("E_INPUT", `logTicks: the range ${min} to ${max} needs more than ${MAX_TICKS} ticks`);
  }
  const ticks: LogTick[] = [];
  for (let n = firstDecade; n <= lastDecade; n++) {
    const base = Math.pow(10, Math.abs(n));
    for (let k = 1; k <= 9; k++) {
      const value = n < 0 ? k / base : k * base;
      if (value < min || value > max) continue;
      if (ticks.length > 0 && ticks[ticks.length - 1]!.value === value) continue;
      ticks.push({ value, major: k === 1 });
    }
  }
  return ticks;
}

/** One tick of a date axis: its value in milliseconds from 1970 in UTC, and its label. */
export interface DateTick {
  value: number;
  label: string;
}

/** The first value of a date axis: 1 January of the year 1, 00:00 UTC, in milliseconds from 1970. */
export const DATE_START_MS = -62135596800000;
/** The first value after a date axis: 1 January of the year 10000, 00:00 UTC. */
export const DATE_END_MS = 253402300800000;
/** The most ticks of a date axis. The axis uses the smallest step that gives this count or less. */
export const MAX_DATE_TICKS = 6;

const SECOND_MS = 1000;
const MINUTE_MS = 60000;
const HOUR_MS = 3600000;
const DAY_MS = 86400000;
/** The steps of a fixed length, in milliseconds: milliseconds, seconds, minutes, hours and days. */
const FIXED_STEPS: readonly number[] = [
  ...[1, 2, 5, 10, 20, 50, 100, 200, 500],
  ...[1, 2, 5, 10, 15, 30].map((n) => n * SECOND_MS),
  ...[1, 2, 5, 10, 15, 30].map((n) => n * MINUTE_MS),
  ...[1, 2, 3, 6, 12].map((n) => n * HOUR_MS),
  ...[1, 2, 5, 10].map((n) => n * DAY_MS),
];
/**
 * The steps of months: 1, 2, 3 and 6 months, then 1, 2 or 5 years times a power of ten. The last step is 2000 years:
 * it gives 4 ticks or less in the years 1 to 9999, so the list needs no longer step.
 */
const MONTH_STEPS: readonly number[] = [1, 2, 3, 6, ...[1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].map((years) => years * 12)];

function two(value: number): string {
  return String(value).padStart(2, "0");
}

/** The first instant of a month. The index of a month is its year times 12, plus its month from 0. */
function monthStart(index: number): number {
  const date = new Date(0);
  // Date.UTC reads a year below 100 as a year of the century 1900, so the year is set here.
  date.setUTCFullYear(Math.floor(index / 12), index % 12, 1);
  return date.getTime();
}

/** The date of an instant as YYYY-MM-DD, or a shorter form with `length` 4 or 7. */
function dateText(ms: number, length = 10): string {
  const date = new Date(ms);
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}`.slice(0, length);
}

/**
 * Returns the ticks of a date axis that covers [min, max], in milliseconds from 1970 in UTC. The step is the smallest
 * step of the fixed list that gives MAX_DATE_TICKS ticks or less. A step of days or less is a multiple from 1970.
 * A step of months or years is on the first day of a month. The ticks stay in the years 1 to 9999.
 */
export function dateTicks(min: number, max: number): DateTick[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
    throw new RenderError("E_INPUT", `dateTicks: min and max must be finite with min <= max (got ${min}, ${max})`);
  }
  const lo = Math.max(min, DATE_START_MS);
  const hi = Math.min(max, DATE_END_MS - 1);
  if (lo > hi) return [];
  for (const step of FIXED_STEPS) {
    const head = Math.ceil(lo / step);
    const tail = Math.floor(hi / step);
    if (tail - head + 1 > MAX_DATE_TICKS) continue;
    const ticks: DateTick[] = [];
    for (let k = head; k <= tail; k++) {
      const value = k * step;
      const date = new Date(value);
      let label = dateText(value);
      if (step < DAY_MS) {
        let time = `${two(date.getUTCHours())}:${two(date.getUTCMinutes())}`;
        if (step < MINUTE_MS) time += `:${two(date.getUTCSeconds())}`;
        if (step < SECOND_MS) time += `.${String(date.getUTCMilliseconds()).padStart(3, "0")}`;
        label = k === head ? `${label} ${time}` : time;
      }
      ticks.push({ value, label });
    }
    return ticks;
  }
  const indexOf = (ms: number): number => {
    const date = new Date(ms);
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
  };
  const from = monthStart(indexOf(lo)) < lo ? indexOf(lo) + 1 : indexOf(lo);
  const to = indexOf(hi);
  const step = MONTH_STEPS.find((months) => Math.floor(to / months) - Math.ceil(from / months) + 1 <= MAX_DATE_TICKS)!;
  const ticks: DateTick[] = [];
  for (let k = Math.ceil(from / step); k <= Math.floor(to / step); k++) {
    const value = monthStart(k * step);
    ticks.push({ value, label: dateText(value, step < 12 ? 7 : 4) });
  }
  return ticks;
}
