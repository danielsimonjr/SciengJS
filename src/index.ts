import { capabilitiesWithRegistry, checkWithDeps, renderAllWithRegistry, renderWithRegistry } from "./core.ts";
import { loadConfig as loadConfigOf, type ConfigDeps } from "./config.ts";
import { returnedError } from "./diagnostics.ts";
import { isRenderError } from "./errors.ts";
import { DEFAULT_REGISTRY } from "./registry.ts";
import type { SciengConfig } from "./config.ts";
import type { Capability, CheckRequest, CheckResult, RenderInputType, OutputFormat, RenderRequest, RenderResult, RenderSettled, TypedRenderRequest } from "./types.ts";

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
export { type SciengConfig, type NetworkPolicy } from "./config.ts";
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
  return renderWithRegistry(req as RenderRequest, config ?? {}, DEFAULT_REGISTRY);
}

/**
 * Checks one source with the reader of its stage and returns the diagnostics. The call makes no output. A fault of
 * the source is a diagnostic. A bad request or a bad configuration rejects with a RenderError.
 */
export function check(req: CheckRequest, config?: Partial<SciengConfig>): Promise<CheckResult> {
  return checkWithDeps(req, config ?? {});
}

/**
 * Renders a list of requests and resolves with one settled result for each request, in order: `{ ok: true, result }`
 * or `{ ok: false, error }`. One failure does not stop the others. The call rejects only for a list that is not an
 * array (E_INPUT), a bad configuration (E_CONFIG), or more requests than `maxBatchRequests` (E_LIMIT).
 */
export function renderAll(requests: readonly RenderRequest[], config?: Partial<SciengConfig>): Promise<RenderSettled[]> {
  return renderAllWithRegistry(requests, config ?? {}, DEFAULT_REGISTRY);
}

/** Reports each supported pair, its stage and whether that stage is ready on this machine. */
export function capabilities(config?: Partial<SciengConfig>): Promise<Capability[]> {
  return capabilitiesWithRegistry(config ?? {}, DEFAULT_REGISTRY);
}

/**
 * Resolves the configuration: the call options, then the environment, then the configuration file, then the defaults.
 * Rejects with a RenderError (E_CONFIG) whose message goes through the text rule of the API boundary.
 */
export async function loadConfig(options: Partial<SciengConfig> = {}, deps: Partial<ConfigDeps> = {}): Promise<SciengConfig> {
  try {
    return await loadConfigOf(options, deps);
  } catch (err) {
    throw isRenderError(err) ? returnedError(err) : err;
  }
}
