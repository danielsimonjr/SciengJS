// Narrow fixture types for the historical projections. Production validation is in src/model.
import { readModel } from "../../src/model/reader.ts";
import type { Vocabulary } from "../../src/model/vocabulary.ts";
export type Scalar = string | number | boolean;
export interface Quantity { value: number; unit: string }
export type DType = "int8" | "int16" | "int32" | "int64" | "uint8" | "uint16" | "uint32" | "uint64" | "float32" | "float64" | "bool" | "string";
export const DTYPES: readonly DType[] = ["int8", "int16", "int32", "int64", "uint8", "uint16", "uint32", "uint64", "float32", "float64", "bool", "string"];
// A missing cell of a DMN rule has a false mask entry and empty text.
export interface InlineArray { dtype: DType; shape: number[]; dims: string[]; fill?: Scalar; unit?: string; values: Scalar[]; mask?: boolean[] }
export interface OpaqueField { language: string; text: string }
export interface End { ref: string; role: string; port?: string }
export type Value = Scalar | Quantity | InlineArray | OpaqueField;
export interface Point { line: number; column?: number; offset?: number }
export interface Position { start: Point; end?: Point }

export interface CoreNode {
  type: string;
  key?: string;
  ends?: End[];
  id?: string;
  children?: CoreNode[];
  props?: Record<string, Value | End[]>;
  data?: Record<string, Value>;
  levels?: Record<string, CoreNode>;
  position?: Position;
  derived?: string[] | true;
}

export interface Loss { code: string; detail: string; path: string; count: number }
export interface CoreDoc {
  scieng: { version: string; minVersion: string };
  vocabularies: Record<string, {id:string;version:string;minVersion:string;required:boolean}>;
  source: { type: string; bytes:number };

  root: CoreNode;
  request?: Record<string, Value>;
  losses: Loss[];
}

export function isQuantity(v: unknown): v is Quantity {
  return typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).sort().join() === "unit,value" && typeof (v as Quantity).value === "number" && typeof (v as Quantity).unit === "string";
}
export function isArray(v: unknown): v is InlineArray {
  return typeof v === "object" && v !== null && !Array.isArray(v) && "dtype" in v;
}
export function isOpaque(v: unknown): v is OpaqueField {
  return typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).sort().join() === "language,text";
}

export function validate(doc: CoreDoc, registry: Record<string,Vocabulary>) {
  try {
    readModel(JSON.stringify(doc),undefined,registry);
    return {errors:[]};
  } catch (error) {
    return {errors:[String(error)]};
  }
}
