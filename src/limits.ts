import { limitError, RenderError } from "./errors.ts";

const MIB = 2 ** 20;
const SAFE = Number.MAX_SAFE_INTEGER;

function bound<K extends string | null>(stage: string, key: K, value: number, maximum = SAFE, minimum = 1) {
  return { stage, key, default: value, minimum, maximum };
}

// Only these limits are configurable in the internal model validator.
const model = {
  maxModelBytes: bound("model", "maxModelBytes", 64 * MIB),
  maxJsonValues: bound("model", "maxJsonValues", 8_000_000),
  maxModelDepth: bound("model", "maxModelDepth", 288, 1024),
  maxModelElements: bound("model", "maxModelElements", 1_000_000),
  maxStringBytes: bound("model", "maxStringBytes", 10 * MIB),
  maxEnds: bound("model", "maxEnds", 1024),
  maxVocabularies: bound("model", "maxVocabularies", 64),
  maxAxes: bound("model", "maxAxes", 1024),
  maxArrayDim: bound("model", "maxArrayDim", 2 ** 31 - 1),
  maxArrayElements: bound("model", "maxArrayElements", 2 ** 31 - 1),
  maxArrayBytes: bound("model", "maxArrayBytes", 512 * MIB, SAFE, MIB),
  maxChunks: bound("model", "maxChunks", 65536, 2 ** 24),
  maxInlineBytes: bound("model", "maxInlineBytes", MIB),
  maxUseDepth: bound("model", "maxUseDepth", 16),
  maxExpansion: bound("model", "maxExpansion", 500_000),
  maxEmbeds: bound("model", "maxEmbeds", 64),
  maxEmbedDepth: bound("model", "maxEmbedDepth", 4),
  maxSourceBytes: bound("source", "maxSourceBytes", 10 * MIB),
  maxReportErrors: bound("model", "maxReportErrors", 100),
  maxWarnings: bound("model", "maxWarnings", 100),
};

/** The limit registry. A fixed bound has no key. The array byte default here assumes the default worker memory. */
export const LIMITS = {
  ...model,
  maxJsonDepth: bound("model", null, 32768),
  maxArrayRank: bound("model", null, 32),
  maxFromLinks: bound("model", null, 16),
  maxMemoryMb: bound("worker", "maxMemoryMb", 2048, SAFE, 16),
  maxBatchRequests: bound("batch", "maxBatchRequests", 100, 10_000),
  maxMathChars: bound("math", "maxMathChars", 8000),
  maxChemChars: bound("math", "maxChemChars", 1000),
  maxCadFacets: bound("mesh", "maxCadFacets", 2_000_000),
  maxDrawingFacets: bound("mesh", "maxDrawingFacets", 100_000),
  maxCadNodes: bound("mesh", "maxCadNodes", 10_000),
  maxCheckErrors: bound("check", null, 100),
  maxNesting: bound("source", null, 256),
  maxLeanEntries: bound("lean", null, 10_000),
  maxLeanName: bound("lean", null, 512),
  maxYamlNodes: bound("yaml", null, 100_000),
  maxYamlLines: bound("yaml", null, 100_000),
  maxOutlineRows: bound("outline", null, 200),
  maxMdzEntries: bound("mdz", null, 1024),
  maxMdzValues: bound("mdz", null, 100_000),
  maxMdzLines: bound("mdz", null, 100_000),
  maxMdzCells: bound("mdz", null, 100_000),
  maxMdzNameBytes: bound("mdz", null, 1021),
  maxMdzBytes: bound("mdz", null, 32 * MIB),
  maxImageSide: bound("image", null, 8192),
  maxImagePixels: bound("image", null, 16_777_216),
  maxEmbeddedImageBytes: bound("image", null, 4 * MIB),
  maxEmbeddedImages: bound("image", null, 256),
  maxTotalImageBytes: bound("image", null, 16 * MIB),
} as const;

/** An id of a limit in the registry. */
export type LimitId = keyof typeof LIMITS;

/** The resolved internal model limits. No model settings are public before the go decision. */
export type ModelLimits = Record<keyof typeof model, number>;

function check(id: LimitId, value: number): void {
  const { minimum, maximum } = LIMITS[id];
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new RenderError("E_CONFIG", `${id} must be an integer from ${minimum} to ${maximum}`);
  }
}

function reserve(maxMemoryMb: number, requested?: number): number {
  check("maxMemoryMb", maxMemoryMb);
  if (requested !== undefined) {
    check("maxArrayBytes", requested);
    if (Math.ceil(requested / MIB) > maxMemoryMb - LIMITS.maxMemoryMb.minimum) {
      throw new RenderError("E_CONFIG", "maxArrayBytes must leave at least 16 MiB for the heap");
    }
    return requested;
  }
  const mb = Math.floor(maxMemoryMb / 4);
  if (maxMemoryMb - mb < LIMITS.maxMemoryMb.minimum) {
    throw limitError("maxMemoryMb", "the model array reserve leaves less than 16 MiB for the worker heap");
  }
  return Math.min(SAFE, mb * MIB);
}

/** The heap size in MiB after the reserve for array buffers. Check this before the worker starts. */
export function modelHeapMb(maxMemoryMb: number, maxArrayBytes?: number): number {
  return maxMemoryMb - Math.ceil(reserve(maxMemoryMb, maxArrayBytes) / MIB);
}

/** The checked limits of one model document, with a memory reserve that depends on the size of the worker. */
export function modelLimits(overrides: Partial<ModelLimits> = {}, maxMemoryMb = LIMITS.maxMemoryMb.default): ModelLimits {
  const limits = {} as ModelLimits;
  for (const id of Object.keys(model) as (keyof ModelLimits)[]) limits[id] = model[id].default;
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(model, key)) throw new RenderError("E_CONFIG", `unknown model limit ${key}`);
    const id = key as keyof ModelLimits;
    check(id, value);
    limits[id] = value;
  }
  limits.maxArrayBytes = reserve(maxMemoryMb, Object.hasOwn(overrides, "maxArrayBytes") ? limits.maxArrayBytes : undefined);
  return limits;
}
