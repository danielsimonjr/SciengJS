// The run of one engine program (src/tex/run.ts) and the WASM entry (src/tex/wasm.ts), with small hand-made
// modules. Each module imports `env.hostexit`, and exports `memory` and `main`. No TeX build is needed.
import { describe, expect, test } from "bun:test";
import { runProgram, type EngineSymbols } from "../../src/tex/run.ts";
import { instantiate } from "../../src/tex/wasm.ts";
import { TexTree } from "../../src/tex/vfs.ts";
import { rejectionOf } from "../support/rejections.ts";

/** One section of a WASM module: the id, the byte length and the content. The content here is under 128 bytes. */
function section(id: number, content: number[]): number[] {
  return [id, content.length, ...content];
}

/** The bytes of a name: the length and the ASCII codes. */
function name(text: string): number[] {
  return [text.length, ...[...text].map((c) => c.charCodeAt(0))];
}

/**
 * Builds a module. Function 0 is the import `env.hostexit` of the type (i32) to (). Function 1 is `main` of the
 * type () to (), and `body` is its code without the end byte. The module exports `main` and one page of `memory`.
 */
function moduleBytes(body: number[]): Uint8Array {
  const code = [0x00, ...body, 0x0b];
  return Uint8Array.from([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, [0x02, 0x60, 0x01, 0x7f, 0x00, 0x60, 0x00, 0x00]),
    ...section(2, [0x01, ...name("env"), ...name("hostexit"), 0x00, 0x00]),
    ...section(3, [0x01, 0x01]),
    ...section(5, [0x01, 0x00, 0x01]),
    ...section(7, [0x02, ...name("memory"), 0x02, 0x00, ...name("main"), 0x00, 0x01]),
    ...section(10, [0x01, code.length, ...code]),
  ]);
}

const EXIT_7 = [0x41, 0x07, 0x10, 0x00];
const RETURN = [] as number[];
const TRAP = [0x00];
const RECURSE = [0x10, 0x01];

const SYMBOLS = { symbols: { input: { addr: 1000 }, output: { addr: 2000 } } };

async function compile(body: number[]): Promise<object> {
  return WebAssembly.compile(moduleBytes(body));
}

describe("instantiate", () => {
  test("it gives the exports of the module and calls the import", async () => {
    const codes: number[] = [];
    const instance = await instantiate(await compile(EXIT_7), { env: { hostexit: (code) => codes.push(code!) } });
    expect(Object.keys(instance.exports).sort()).toEqual(["main", "memory"]);
    (instance.exports.main as () => void)();
    expect(codes).toEqual([7]);
  });

  test("a missing import rejects", async () => {
    const module = await compile(EXIT_7);
    await expect(instantiate(module, { env: {} })).rejects.toBeInstanceOf(Error);
  });
});

describe("runProgram", () => {
  test("a program that calls hostexit ends with that exit code", async () => {
    const out = await runProgram({ module: await compile(EXIT_7), symbols: SYMBOLS, files: new TexTree() });
    expect(out.exit).toBe(7);
    expect(out.terminal).toBe("");
    expect(out.refused).toEqual([]);
    expect(out.instantiateMs).toBeGreaterThanOrEqual(0);
    expect(out.runMs).toBeGreaterThanOrEqual(0);
  });

  test("a program that returns ends with exit code 0", async () => {
    const out = await runProgram({ module: await compile(RETURN), symbols: SYMBOLS, files: new TexTree() });
    expect(out.exit).toBe(0);
  });

  test("a trap of the program rejects with E_INTERNAL", async () => {
    const err = await rejectionOf(runProgram({ module: await compile(TRAP), symbols: SYMBOLS, files: new TexTree() }));
    expect(err.code).toBe("E_INTERNAL");
    expect(err.message).toStartWith("the TeX engine failed: ");
  });

  test("a program that uses all of the stack rejects with E_LIMIT", async () => {
    const err = await rejectionOf(runProgram({ module: await compile(RECURSE), symbols: SYMBOLS, files: new TexTree() }));
    expect(err.code).toBe("E_LIMIT");
    expect(err.message).toStartWith("the TeX engine ran out of stack: ");
  });

  test("a symbol table with no input or no output file rejects with E_INTERNAL before the module starts", async () => {
    const tables: EngineSymbols[] = [{ symbols: {} }, { symbols: { input: { addr: 1 } } }, { symbols: { output: { addr: 1 } } }];
    for (const symbols of tables) {
      const err = await rejectionOf(runProgram({ module: {}, symbols, files: new TexTree() }));
      expect(err.code).toBe("E_INTERNAL");
      expect(err.message).toBe("the engine symbol table has no input or output file");
    }
  });
});
