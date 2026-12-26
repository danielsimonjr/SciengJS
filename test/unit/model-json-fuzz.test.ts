import { expect, test } from "bun:test";
import { isRenderError } from "../../src/errors.ts";
import { readModel } from "../../src/model/reader.ts";
import { parseModelJson, writeModelJson } from "../../src/model/json.ts";

const dictionary = ["__proto__", "constructor", "prototype", "toString", "hasOwnProperty",
  "root", "graph:graph", "x", "#root", "\0", "a/b", "", "😀", "\ud800", "\udfff"];
const version = { version: "0.1", minVersion: "0.1" };
const vocabularies = { graph: { ...version, id: "graph", required: true } };

function sample(seed: number): string {
  let state = seed;
  const next = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % n;
  };
  const name = dictionary[next(dictionary.length)];
  const node = { type: "graph:node", id: "n", key: name };
  const make = (child: object) => JSON.stringify({ scieng: version, vocabularies, root: { type: "graph:graph", children: [child] } });
  switch (seed % 8) {
    case 0: return make({ ...node, id: name });
    case 1: return make({ ...node, props: { [name]: name } });
    case 2: return make({ ...node, [name]: next(100) });
    case 3: return make({ ...node, type: "graph:" + name });
    case 4: return make(node).replace('"n"', '"n","\\u0069d":"x"');
    case 5: return make({ ...node, data: { ["graph:" + name]: { [name]: null } } });
    case 6: return make(node).slice(0, next(220));
    default: {
      const text = make(node);
      const i = next(text.length);
      return text.slice(0, i) + name + text.slice(i + 1);
    }
  }
}

function exercise(text: string, seed: number): void {
  // A successful scan must also have the native JSON meaning.
  let value: unknown;
  try {
    value = parseModelJson(text);
  } catch (error) {
    if (!isRenderError(error) || !["E_INPUT", "E_LIMIT"].includes(error.code)) throw new Error("scanner seed " + seed, { cause: error });
  }
  if (value !== undefined) {
    expect(writeModelJson(value), "seed " + seed).toBe(writeModelJson(JSON.parse(text)));
  }
  try {
    readModel(text);
  } catch (error) {
    if (!isRenderError(error) || !["E_INPUT", "E_LIMIT", "E_UNSUPPORTED"].includes(error.code)) {
      throw new Error("reader seed " + seed, { cause: error });
    }
  }
}

test("seeded JSON and model inputs always give controlled results", () => {
  const count = Number(process.env.MODEL_FUZZ_SEEDS ?? 256);
  expect(Number.isSafeInteger(count) && count > 0).toBe(true);
  for (let seed = 0; seed < count; seed++) exercise(sample(seed), seed);
}, 120000);

test("depth and width amplifiers reach the model reader and the scanner", () => {
  const head = '{"scieng":' + JSON.stringify(version) + ',"vocabularies":' + JSON.stringify(vocabularies) +
    ',"root":{"type":"graph:graph","children":[';
  const leaf = '{"type":"graph:node"}';
  for (const depth of [288, 289, 1024, 16385]) {
    exercise(head + '{"type":"graph:node","children":['.repeat(depth) + leaf + "]}".repeat(depth) + "]}}", depth);
  }
  for (const width of [100, 10000]) {
    exercise(head + Array(width).fill(leaf).join(",") + "]}}", width);
    exercise('{' + Array.from({ length: width }, (_, i) => '"field' + i + '":0').join(",") + '}', width);
  }
}, 30000);
