// Crashpad settings.dat: partial reads wait for the next poll, and complete reads keep the upload settings.
import { expect, test } from "bun:test";
import { checkCrashpadSamples, parseCrashpadSettings, recordCrashpadSettings } from "../support/crashpad-settings.mjs";

function settingsBuffer(options = 0, lastUpload = 0n, length = 24) {
  const bytes = Buffer.alloc(length);
  bytes.writeUInt32LE(options, 8);
  bytes.writeBigInt64LE(lastUpload, 16);
  return bytes;
}

test("an empty settings.dat is not parsed", () => {
  expect(parseCrashpadSettings(Buffer.alloc(0))).toBeNull();
});

test("a truncated settings.dat is not parsed at any length below 24 bytes", () => {
  const complete = settingsBuffer(1, 123n);
  for (let length = 1; length < 24; length++) {
    expect(parseCrashpadSettings(complete.subarray(0, length))).toBeNull();
  }
});

test("a complete settings.dat with uploads off", () => {
  expect(parseCrashpadSettings(settingsBuffer(0))).toEqual({ uploadsEnabled: false, lastUpload: 0 });
  expect(parseCrashpadSettings(settingsBuffer(2))).toEqual({ uploadsEnabled: false, lastUpload: 0 });
});

test("a complete settings.dat with uploads on", () => {
  expect(parseCrashpadSettings(settingsBuffer(1))).toEqual({ uploadsEnabled: true, lastUpload: 0 });
  expect(parseCrashpadSettings(settingsBuffer(1, 123n, 32))).toEqual({ uploadsEnabled: true, lastUpload: 123 });
});

test("a partial read is retried on the next poll and keeps an earlier complete sample", () => {
  const samples = new Map();
  const partial = new Map();
  const file = "settings.dat";
  recordCrashpadSettings(file, settingsBuffer(1).subarray(0, 10), samples, partial);
  expect(samples.size).toBe(0);
  expect(partial.get(file)).toBe(10);
  expect(() => checkCrashpadSamples(samples, partial)).toThrow(/no complete Crashpad settings\.dat sample/);

  recordCrashpadSettings(file, settingsBuffer(1, 456n), samples, partial);
  expect(samples.get(file)).toEqual({ uploadsEnabled: true, lastUpload: 456 });
  expect(partial.size).toBe(0);
  expect(() => checkCrashpadSamples(samples, partial)).not.toThrow();

  recordCrashpadSettings(file, Buffer.alloc(0), samples, partial);
  expect(samples.get(file)).toEqual({ uploadsEnabled: true, lastUpload: 456 });
  expect(partial.size).toBe(0);
});

test("no complete sample fails even when no settings.dat was read", () => {
  expect(() => checkCrashpadSamples(new Map(), new Map())).toThrow(/no complete Crashpad settings\.dat sample/);
});

test("a file that is only ever partial fails even when another file is complete", () => {
  const samples = new Map();
  const partial = new Map();
  recordCrashpadSettings("a/settings.dat", settingsBuffer(0), samples, partial);
  recordCrashpadSettings("b/settings.dat", settingsBuffer(1).subarray(0, 23), samples, partial);
  expect(() => checkCrashpadSamples(samples, partial)).toThrow(/b\/settings\.dat \(23 bytes\)/);
});
