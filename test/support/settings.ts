// The backend settings of a test render. A test gives only the values that it changes.
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_ASSETS_URL } from "../../src/config.ts";
import type { BackendSettings } from "../../src/worker/protocol.ts";

/** The removal window of a browser profile in the default configuration, in milliseconds. */
export const TEST_PROFILE_REMOVE_MS = 15000;

/** The settings of the default configuration, with the given values in place of the defaults. */
export function testSettings(overrides: Partial<BackendSettings> = {}): BackendSettings {
  return {
    maxMemoryMb: 2048,
    rasterFont: undefined,
    assetsUrl: DEFAULT_ASSETS_URL,
    browser: undefined,
    timeoutMs: 60000,
    allowNetwork: "tex-bundles",
    imageTimeoutMs: 15000,
    profileRemoveMs: TEST_PROFILE_REMOVE_MS,
    maxImageBytes: 10485760,
    maxCadNodes: 10000,
    maxCadFacets: 2000000,
    maxChemChars: 1000,
    maxMathChars: 8000,
    maxDrawingFacets: 100000,
    cacheDir: path.join(tmpdir(), "scieng-test-cache"),
    texBundleUrl: "file:///scieng-test-no-bundles/",
    ...overrides,
  };
}
