import { INPUT_TYPES, type InputType } from "../types.ts";

// The two outline writers also include parsed data and already have their own pairs.
type FileInput = Exclude<InputType, "lean" | "yaml">;
type Storage = "model" | "scng";
const sources = INPUT_TYPES.filter((type): type is FileInput => type !== "lean" && type !== "yaml");

/** One list for the registry, capability inventory and typed options of the generic file writers. */
export const SOURCE_PAIRS = sources.flatMap(type =>
  (["scng", "model"] as const).map(format => ({ type, format, stage: "model" as const })),
);

/** Build a typed row for each source writer, including a distinct object per key. */
export function sourceEntries<T>(make: () => T): Record<`${FileInput}:${Storage}`, T> {
  return Object.fromEntries(SOURCE_PAIRS.map(({ type, format }) => [`${type}:${format}`, make()])) as Record<`${FileInput}:${Storage}`, T>;
}
