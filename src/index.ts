import type { ConfigDeps, SciengConfig } from "./config.ts";
import { returnedError } from "./diagnostics.ts";
import { isRenderError } from "./errors.ts";
import type { Capability, CheckRequest, CheckResult, RenderInputType, OutputFormat, RenderRequest, RenderResult, RenderSettled, TypedRenderRequest } from "./types.ts";

type CoreModule = typeof import("./core.ts");
type RegistryModule = typeof import("./registry.ts");
type ConfigModule = typeof import("./config.ts");

let coreMod: CoreModule | undefined;
let coreLoading: Promise<CoreModule> | undefined;
let registryMod: RegistryModule | undefined;
let registryLoading: Promise<RegistryModule> | undefined;
let configMod: ConfigModule | undefined;
let configLoading: Promise<ConfigModule> | undefined;

function getCore(): Promise<CoreModule> {
  return (coreLoading ??= import("./core.ts").then((m) => (coreMod = m)));
}

function getRegistry(): Promise<RegistryModule> {
  return (registryLoading ??= import("./registry.ts").then((m) => (registryMod = m)));
}

function getConfig(): Promise<ConfigModule> {
  return (configLoading ??= import("./config.ts").then((m) => (configMod = m)));
}

export { RenderError, RENDER_ERROR_CODES, type RenderErrorCode } from "./errors.ts";
export { DIAGNOSTIC_CODES, type Diagnostic, type DiagnosticCode, type DiagnosticSeverity } from "./diagnostics.ts";
export { toSarif, type SarifLocation, type SarifLog, type SarifOptions, type SarifResult, type SarifRule } from "./sarif.ts";
export {
  OPTION_TABLE,
  type BooleanSpec,
  type EnumSpec,
  type NumberSpec,
  type OptionSpec,
  type OptionsFor,
  type OptionsOf,
  type PairKey,
  type StringSpec,
} from "./options.ts";
export {
  STRUCTURE_VERSION,
  type DecisionEdge,
  type DecisionInput,
  type DecisionNode,
  type DecisionOutput,
  type DecisionRule,
  type DecisionStructure,
  type DecisionTable,
  type DrawingBox,
  type DrawingKindCount,
  type DrawingLayer,
  type DrawingStructure,
  type GraphEdge,
  type GraphGroup,
  type GraphNode,
  type FitsCardStructure,
  type FitsStructure,
  type FitsUnitStructure,
  type CdfAttributeStructure,
  type CdfEntryStructure,
  type LasHeader,
  type LasStructure,
  type PlySummary,
  type DicomStructure,
  type CdfStructure,
  type DatasetStructure,
  type DatasetAttribute,
  type CdfVariableStructure,
  type GraphStructure,
  type LeanStructure,
  type YamlStructure,
  type MdzStructure,
  type PlotAxis,
  type PlotStructure,
  type PlotTrace,
  type RecordField,
  type RecordsStructure,
  type SequenceActor,
  type SequenceMessage,
  type SequenceNote,
  type SequenceStructure,
  type SolidNode,
  type SolidStructure,
  type TreeNode,
  type TreeStructure,
  type MapStructure,
  type Structure,
  type StructureRecord,
  type WaveformScope,
  type WaveformSignal,
  type WaveformStructure,
  type WaveformVariable,
  type MoleculeAtomEntry,
  type MoleculeCellEntry,
  type MoleculeStructure,
} from "./structure/types.ts";
export { MODEL_BASIC_FORMATS, modelBasicRoutes, type ModelBasicFormat, type ModelBasicRoute } from "./interchange/basic-routes.ts";
export { packSourceFile, unpackSourceFile, type SourceFormat } from "./interchange/files.ts";
export { STRUCTURE_SCHEMAS } from "./structure/schemas.ts";
export type { SciengConfig, NetworkPolicy } from "./config.ts";
export {
  INPUT_TYPES,
  MODEL_INPUT_TYPES,
  type RenderInputType,
  BINARY_INPUT_TYPES,
  OUTPUT_FORMATS,
  type InputType,
  type OutputFormat,
  type RenderOptions,
  type RenderRequest,
  type TypedRenderRequest,
  type RenderResult,
  type RenderSettled,
  type RenderAsset,
  type CheckRequest,
  type CheckResult,
  type Capability,
  type CapabilityRoute,
} from "./types.ts";

/** Renders one source to the requested format. Rejects with a RenderError. Never falls back to another format. */
export function render<T extends RenderInputType, F extends OutputFormat>(req: TypedRenderRequest<T, F>, config?: Partial<SciengConfig>): Promise<RenderResult> {
  if (coreMod !== undefined && registryMod !== undefined) {
    return coreMod.renderWithRegistry(req as RenderRequest, config ?? {}, registryMod.DEFAULT_REGISTRY);
  }
  return Promise.all([getCore(), getRegistry()]).then(([core, reg]) =>
    core.renderWithRegistry(req as RenderRequest, config ?? {}, reg.DEFAULT_REGISTRY),
  );
}

/**
 * Checks one source with the reader of its stage and returns the diagnostics. The call makes no output. A fault of
 * the source is a diagnostic. A bad request or a bad configuration rejects with a RenderError.
 */
export function check(req: CheckRequest, config?: Partial<SciengConfig>): Promise<CheckResult> {
  if (coreMod !== undefined) {
    return coreMod.checkWithDeps(req, config ?? {});
  }
  return getCore().then((core) => core.checkWithDeps(req, config ?? {}));
}

/**
 * Renders a list of requests and resolves with one settled result for each request, in order: `{ ok: true, result }`
 * or `{ ok: false, error }`. One failure does not stop the others. The call rejects only for a list that is not an
 * array (E_INPUT), a bad configuration (E_CONFIG), or more requests than `maxBatchRequests` (E_LIMIT).
 */
export function renderAll(requests: readonly RenderRequest[], config?: Partial<SciengConfig>): Promise<RenderSettled[]> {
  if (coreMod !== undefined && registryMod !== undefined) {
    return coreMod.renderAllWithRegistry(requests, config ?? {}, registryMod.DEFAULT_REGISTRY);
  }
  return Promise.all([getCore(), getRegistry()]).then(([core, reg]) =>
    core.renderAllWithRegistry(requests, config ?? {}, reg.DEFAULT_REGISTRY),
  );
}

/** Reports each supported pair, its stage and whether that stage is ready on this machine. */
export function capabilities(config?: Partial<SciengConfig>): Promise<Capability[]> {
  if (coreMod !== undefined && registryMod !== undefined) {
    return coreMod.capabilitiesWithRegistry(config ?? {}, registryMod.DEFAULT_REGISTRY);
  }
  return Promise.all([getCore(), getRegistry()]).then(([core, reg]) =>
    core.capabilitiesWithRegistry(config ?? {}, reg.DEFAULT_REGISTRY),
  );
}

/**
 * Resolves the configuration: the call options, then the environment, then the configuration file, then the defaults.
 * Rejects with a RenderError (E_CONFIG) whose message goes through the text rule of the API boundary.
 */
export async function loadConfig(options: Partial<SciengConfig> = {}, deps: Partial<ConfigDeps> = {}): Promise<SciengConfig> {
  try {
    const cfg = configMod ?? (await getConfig());
    return await cfg.loadConfig(options, deps);
  } catch (err) {
    throw isRenderError(err) ? returnedError(err) : err;
  }
}
