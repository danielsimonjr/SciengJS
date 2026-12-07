import { capabilitiesWithRegistry, renderWithRegistry } from "./core.ts";
import { DEFAULT_REGISTRY } from "./registry.ts";
import type { SciengConfig } from "./config.ts";
import type { Capability, InputType, OutputFormat, RenderRequest, RenderResult, TypedRenderRequest } from "./types.ts";

export { RenderError, RENDER_ERROR_CODES, type RenderErrorCode } from "./errors.ts";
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
export { loadConfig, type SciengConfig, type NetworkPolicy } from "./config.ts";
export {
  INPUT_TYPES,
  BINARY_INPUT_TYPES,
  OUTPUT_FORMATS,
  type InputType,
  type OutputFormat,
  type RenderOptions,
  type RenderRequest,
  type TypedRenderRequest,
  type RenderResult,
  type RenderAsset,
  type Capability,
  type CapabilityRoute,
} from "./types.ts";

/** Renders one source to the requested format. Rejects with a RenderError. Never falls back to another format. */
export function render<T extends InputType, F extends OutputFormat>(req: TypedRenderRequest<T, F>, config?: Partial<SciengConfig>): Promise<RenderResult> {
  return renderWithRegistry(req as RenderRequest, config ?? {}, DEFAULT_REGISTRY);
}

/** Reports each supported pair, its stage and whether that stage is ready on this machine. */
export function capabilities(config?: Partial<SciengConfig>): Promise<Capability[]> {
  return capabilitiesWithRegistry(config ?? {}, DEFAULT_REGISTRY);
}
