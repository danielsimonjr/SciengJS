import { STRUCTURE_VERSION, type CdfStructure } from "../structure/types.ts";
import type { CdfFile } from "./records.ts";

/**
 * The `cdf` structure of a file: the format numbers, the encoding, the majority, each global attribute with its
 * entries, and each variable with its type, its sizes and the entries of its attributes. The structure holds no value
 * of a variable and no position in the file.
 */
export function cdfStructure(file: CdfFile): CdfStructure {
  return {
    schema: "cdf",
    version: STRUCTURE_VERSION,
    source: "cdf",
    format: { version: file.version, release: file.release, increment: file.increment },
    encoding: file.littleEndian ? "little-endian" : "big-endian",
    majority: file.rowMajority ? "row" : "column",
    attributes: file.attributes,
    variables: file.variables.map((variable) => ({
      name: variable.name,
      kind: variable.kind,
      number: variable.number,
      type: variable.type.name,
      elements: variable.elements,
      dims: variable.dims,
      dimVarys: variable.dimVarys,
      records: variable.records,
      recordVariance: variable.recordVariance,
      compression: variable.compression,
      sparse: variable.sparse,
      attributes: variable.attributes,
    })),
  };
}
