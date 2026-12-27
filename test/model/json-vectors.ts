import assert from "node:assert/strict";
import { parseModelJson, writeModelJson } from "../../src/model/json.ts";
import { readFileSync } from "node:fs";
import { IdScope, makeId, type IdParts } from "../../src/model/names.ts";
import { numberValue, readNumber } from "../../src/model/numbers.ts";

interface Allocation {
  parts: IdParts[];
  written: string[];
  release: string[];
  repeat: number;
}

function vectors<T>(name: string): { input: T; expected: string }[] {
  return JSON.parse(readFileSync(new URL("./vectors/" + name + ".json",import.meta.url),"utf8"));
}

/** Use the same fixed inputs and expected texts on both runtimes. */
export function runVectors(): void {
  const ids = vectors<IdParts | Allocation>("id");
  assert(ids.length >= 18);
  for (const {input,expected} of ids) {
    if ("parts" in input) {
      const scope = new IdScope(input.written);
      scope.release(input.release);
      let id = "";
      for (let i = 0; i < input.repeat; i++) {
        id = "";
        for (const part of input.parts) id = scope.allocate({ ...part, parentId: id || part.parentId });
      }
      assert.equal(id,expected);
    } else assert.equal(makeId(input),expected);
  }
  const numbers = vectors<{sign:number;exponent:number}>("number");
  assert.equal(numbers.length,6);
  for (const {input,expected} of numbers) {
    const value = input.sign * 2 ** input.exponent;
    const wire = writeModelJson(numberValue("float32", value));
    assert.equal(wire, expected);
    assert.equal(readNumber("float32", parseModelJson(wire)), value);
  }
  assert.equal(numberValue("float32", Math.fround(0.1)), 0.1);
  assert.equal(readNumber("float32", 3.4028235e38), Math.fround(3.4028235e38));
  for (const bad of [1e-46, 3.5e38]) assert.throws(() => readNumber("float32", bad), { code: "E_INPUT" });
  for (const text of ["", " ", "[", "{", "{,}", "[1,]", "[,]", "[] []", '{"a" 1}', '{"a":0,}', '{"x":1,"\\u0078":2}',
    '"\\z"', '"\\u0xx0"', '"\\udc00"', '"a\nb"', '"', "null0", "01", "1.", ".1", "+1", "1e", "-0", "-0.0", "-1e-400", "1e-400", "1e400"]) {
    assert.throws(() => parseModelJson(text), { code: "E_INPUT" }, text);
  }
  for (const text of ["0e20", "1e-320", "-1E+22", "null", "[]", "{}", ' \t{"k":[true,false,null,"\\u0000"]}\n']) {
    assert.deepEqual(parseModelJson(text), JSON.parse(text));
  }
}

if (import.meta.main) runVectors();
