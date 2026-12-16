/**
 * The STL reader (design section "STL and glTF binary"): the test for a binary file, the ASCII grammar, the facet limit
 * and the rejections. The files come from the builders of test/support/mesh-files.ts, not from the STL writer.
 */
import { describe, expect, test } from "bun:test";
import { binaryFacetCount, readStl, startsWithSolid } from "../../src/mesh/read-stl.ts";
import { asciiSolid, binaryStl, boxTriangles, bounds, bytesOf, volume6, type Triangle } from "../support/mesh-files.ts";
import { rejection, returned } from "../support/rejections.ts";

/** Reads a file that the reader must accept. A throw fails as an assertion. */
const read = (bytes: Uint8Array, maxFacets: number) => returned(() => readStl(bytes, maxFacets))!;

const BOX = boxTriangles([10, 20, 30]);
const ONE: Triangle = [0, 0, 0, 1, 0, 0, 0, 1, 0];
const where = (fn: () => unknown) => {
  const err = rejection(fn);
  return { code: err.code, line: err.line, message: err.message };
};
/** One ASCII facet on one line. */
const facet = (t: Triangle = ONE): string =>
  `facet normal 0 0 1 outer loop vertex ${t.slice(0, 3).join(" ")} vertex ${t.slice(3, 6).join(" ")} vertex ${t.slice(6, 9).join(" ")} endloop endfacet`;

describe("a binary STL file", () => {
  test("a box gives one mesh with 12 triangles, own vertices and the name model", () => {
    const meshes = read(binaryStl(BOX), 100);
    expect(meshes.length).toBe(1);
    const mesh = meshes[0]!;
    expect(mesh.name).toBe("model");
    expect(mesh.normals).toBeUndefined();
    expect(mesh.positions.length).toBe(108);
    expect([...mesh.indices]).toEqual(Array.from({ length: 36 }, (_, i) => i));
    expect(mesh.faces).toEqual([{ first: 0, last: 11, color: null }]);
    expect(bounds(meshes)).toEqual({ min: [0, 0, 0], max: [10, 20, 30] });
    expect(volume6(meshes)).toBe(6 * 6000);
  });

  test("each coordinate comes from its place in the file, and the normal is not read", () => {
    const triangle = [1, 2, 3, 4, 5, 6, 7, 8, 9.5];
    const meshes = read(binaryStl([ONE, triangle]), 2);
    expect([...meshes[0]!.positions.slice(9)]).toEqual(triangle);
    expect([...meshes[0]!.positions.slice(0, 9)]).toEqual(ONE);
  });

  test("a header that starts with solid is read as binary when the length agrees with the count", () => {
    const meshes = read(binaryStl(BOX, { header: "solid made by a CAD program" }), 100);
    expect(meshes[0]!.indices.length).toBe(36);
    expect(bounds(meshes).max).toEqual([10, 20, 30]);
  });

  test("the attribute word of a facet is ignored", () => {
    expect(read(binaryStl([ONE], { attribute: 0xffff }), 1)[0]!.positions.length).toBe(9);
  });

  test("the reader reads a file that is a view at an offset of a larger buffer", () => {
    const file = binaryStl([ONE, [1, 2, 3, 4, 5, 6, 7, 8, 9]]);
    const room = new Uint8Array(file.byteLength + 7);
    room.set(file, 5);
    const meshes = read(room.subarray(5, 5 + file.byteLength), 2);
    expect([...meshes[0]!.positions.slice(9)]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test("a file with the count 0 gives no mesh", () => {
    expect(read(binaryStl([]), 10)).toEqual([]);
  });

  test("a count at the limit passes, and a count over the limit rejects with E_LIMIT", () => {
    expect(read(binaryStl(BOX), 12)[0]!.indices.length).toBe(36);
    expect(where(() => readStl(binaryStl(BOX), 11))).toEqual({ code: "E_LIMIT", line: undefined, message: "the stl file has 12 facets; the limit is 11" });
  });

  test("a count that does not agree with the length rejects with E_INPUT and gives both numbers", () => {
    const more = where(() => readStl(binaryStl(BOX, { count: 13 }), 100));
    expect(more.code).toBe("E_INPUT");
    expect(more.message).toBe('the stl file has 684 bytes, but a binary file of its 13 facets has 734 bytes; an ASCII file starts with "solid"');
    expect(where(() => readStl(binaryStl(BOX, { count: 11 }), 100)).code).toBe("E_INPUT");
    expect(where(() => readStl(binaryStl(BOX).subarray(0, 683), 100)).code).toBe("E_INPUT");
  });

  test("a count of 4294967295 in a file of 84 bytes rejects with E_INPUT and allocates nothing", () => {
    const err = where(() => readStl(binaryStl([], { count: 0xffffffff }), 2000000));
    expect(err.code).toBe("E_INPUT");
    expect(err.message).toContain("4294967295 facets has 214748364834 bytes");
  });

  test("a file shorter than 84 bytes that is not ASCII rejects with E_INPUT", () => {
    expect(where(() => readStl(new Uint8Array(83), 10))).toEqual({
      code: "E_INPUT",
      line: undefined,
      message: 'the stl file has 83 bytes; a binary file has 84 bytes or more, and an ASCII file starts with "solid"',
    });
    expect(where(() => readStl(new Uint8Array(0), 10)).code).toBe("E_INPUT");
  });

  test("a coordinate that is not finite rejects with E_INPUT and names the facet", () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      const second = [...ONE];
      second[8] = bad;
      const err = where(() => readStl(binaryStl([ONE, second]), 10));
      expect(err).toEqual({ code: "E_INPUT", line: undefined, message: `facet 2 of the stl file has the coordinate ${bad}; a coordinate is a finite number` });
    }
  });
});

describe("the test for a binary file", () => {
  test("the count is read from byte 80, little-endian", () => {
    expect(binaryFacetCount(binaryStl(BOX))).toBe(12);
    expect(binaryFacetCount(binaryStl([]))).toBe(0);
    expect(binaryFacetCount(new Uint8Array(83))).toBeUndefined();
    expect(binaryFacetCount(binaryStl(BOX, { count: 12 * 256 }))).toBeUndefined();
    expect(binaryFacetCount(new Uint8Array(85))).toBeUndefined();
  });

  test("the word solid starts an ASCII file, after blanks and in any letter case", () => {
    expect(startsWithSolid(bytesOf("solid x"))).toBe(true);
    expect(startsWithSolid(bytesOf(" \t\r\n\v\fSOLID\n"))).toBe(true);
    expect(startsWithSolid(bytesOf("solid"))).toBe(true);
    expect(startsWithSolid(bytesOf("solids x"))).toBe(false);
    expect(startsWithSolid(bytesOf("soli"))).toBe(false);
    expect(startsWithSolid(bytesOf("xsolid a"))).toBe(false);
    expect(startsWithSolid(bytesOf(" solid a"))).toBe(false);
    expect(startsWithSolid(bytesOf(""))).toBe(false);
    // The bit that folds the case must not make another byte a letter: "S" - 0x20 is "3".
    expect(startsWithSolid(new Uint8Array([0x13, 0x0f, 0x0c, 0x09, 0x04, 0x20]))).toBe(false);
  });
});

describe("an ASCII STL file", () => {
  test("a box gives one mesh with the name of the solid", () => {
    const meshes = read(bytesOf(asciiSolid("box of 10 by 20", BOX)), 100);
    expect(meshes.length).toBe(1);
    expect(meshes[0]!.name).toBe("box of 10 by 20");
    expect(meshes[0]!.normals).toBeUndefined();
    expect([...meshes[0]!.indices]).toEqual(Array.from({ length: 36 }, (_, i) => i));
    expect(meshes[0]!.faces).toEqual([{ first: 0, last: 11, color: null }]);
    expect(bounds(meshes)).toEqual({ min: [0, 0, 0], max: [10, 20, 30] });
    expect(volume6(meshes)).toBe(6 * 6000);
  });

  test("the numbers take a sign, a fraction and an exponent", () => {
    const text = "solid n\nfacet normal +0 -0. .5 outer loop vertex 1e1 -2.5E-1 +.5e+1 vertex 7. 08 0.125 vertex 1 2 3 endloop endfacet\nendsolid";
    expect([...read(bytesOf(text), 1)[0]!.positions]).toEqual([10, -0.25, 5, 7, 8, 0.125, 1, 2, 3]);
  });

  test("the key words are read in any letter case, and CR LF ends a line", () => {
    const text = asciiSolid("Part A", [ONE], "\r\n").replace(/facet|normal|outer|loop|vertex|endloop|endfacet|endsolid|solid/g, (w) => w.toUpperCase());
    const meshes = read(bytesOf(text), 1);
    expect(meshes[0]!.name).toBe("Part A");
    expect([...meshes[0]!.positions]).toEqual(ONE);
  });

  test("a solid with no name gets the name model, and a long name keeps 256 characters", () => {
    expect(read(bytesOf(asciiSolid("", [ONE])), 1)[0]!.name).toBe("model");
    expect(read(bytesOf(`solid   \n${facet()}\nendsolid`), 1)[0]!.name).toBe("model");
    const long = read(bytesOf(asciiSolid("n".repeat(300), [ONE])), 1)[0]!.name;
    expect(long).toBe("n".repeat(256));
  });

  test("two solids give two meshes, each with its own triangles", () => {
    const text = asciiSolid("a", BOX) + asciiSolid("b", boxTriangles([1, 1, 1], [50, 0, 0]));
    const meshes = read(bytesOf(text), 24);
    expect(meshes.map((m) => m.name)).toEqual(["a", "b"]);
    expect(bounds([meshes[0]!])).toEqual({ min: [0, 0, 0], max: [10, 20, 30] });
    expect(bounds([meshes[1]!])).toEqual({ min: [50, 0, 0], max: [51, 1, 1] });
    expect(meshes[1]!.indices.length).toBe(36);
    expect(meshes[1]!.faces).toEqual([{ first: 0, last: 11, color: null }]);
  });

  test("a solid with no facet gives no mesh", () => {
    expect(read(bytesOf("solid empty\nendsolid empty\n"), 10)).toEqual([]);
    const meshes = read(bytesOf("solid empty\nendsolid empty\n" + asciiSolid("full", [ONE])), 10);
    expect(meshes.map((m) => m.name)).toEqual(["full"]);
  });

  test("the name after endsolid is not read as a word", () => {
    const text = `solid a\n${facet()}\nendsolid facet solid junk\n`;
    expect(read(bytesOf(text), 1).length).toBe(1);
  });

  test("the facet count at the limit passes, and one more facet rejects with E_LIMIT on its line", () => {
    const text = `solid a\n${facet()}\n${facet()}\n${facet()}\nendsolid\n`;
    expect(read(bytesOf(text), 3)[0]!.indices.length).toBe(9);
    expect(where(() => readStl(bytesOf(text), 2))).toEqual({ code: "E_LIMIT", line: 4, message: "the stl file has more than 2 facets; the limit is 2" });
  });

  test("the limit counts the facets of all solids", () => {
    const text = asciiSolid("a", [ONE]) + asciiSolid("b", [ONE]);
    expect(where(() => readStl(bytesOf(text), 1)).code).toBe("E_LIMIT");
  });

  test("a file that ends before endsolid rejects with E_INPUT", () => {
    const full = asciiSolid("a", [ONE]);
    const cut = where(() => readStl(bytesOf(full.slice(0, full.indexOf("endsolid"))), 10));
    expect(cut).toEqual({ code: "E_INPUT", line: 9, message: 'line 9: the stl file ends where "facet" or "endsolid" must be' });
    const inFacet = where(() => readStl(bytesOf("solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0"), 10));
    expect(inFacet).toEqual({ code: "E_INPUT", line: 4, message: "line 4: the stl file ends where a number must be" });
    expect(where(() => readStl(bytesOf("solid a\nfacet normal 0 0 1 outer"), 10)).message).toBe('line 2: the stl file ends where "loop" must be');
    expect(where(() => readStl(bytesOf("solid"), 10)).code).toBe("E_INPUT");
  });

  test("a word that is not a decimal number rejects with E_INPUT and its line", () => {
    for (const bad of ["nan", "NaN", "inf", "Infinity", "-Infinity", "0x10", "1e", "1e999", "4e38", "1,5", "--1", ".", "1.2.3", "e5", "+", "1_0"]) {
      const text = `solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 ${bad} 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid\n`;
      expect(where(() => readStl(bytesOf(text), 10))).toEqual({ code: "E_INPUT", line: 5, message: `line 5: the stl file has "${bad}" where a finite number must be` });
    }
    const normal = `solid a\nfacet normal 0 0 nan outer loop vertex 0 0 0 vertex 1 0 0 vertex 0 1 0 endloop endfacet endsolid`;
    expect(where(() => readStl(bytesOf(normal), 10)).line).toBe(2);
  });

  test("the largest single-precision number passes", () => {
    const text = `solid a\n${facet([3.4e38, 0, 0, 1, 0, 0, 0, 1, 0])}\nendsolid`;
    expect(read(bytesOf(text), 1)[0]!.positions[0]).toBe(Math.fround(3.4e38));
  });

  test("a wrong key word rejects with E_INPUT, its line and both words", () => {
    const good = `solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid\n`;
    const cases: [string, string, number, string][] = [
      ["facet normal", "facet norm", 2, 'line 2: the stl file has "norm" where "normal" must be'],
      ["outer", "inner", 3, 'line 3: the stl file has "inner" where "outer" must be'],
      ["loop", "ring", 3, 'line 3: the stl file has "ring" where "loop" must be'],
      ["vertex 1 0 0", "vertx 1 0 0", 5, 'line 5: the stl file has "vertx" where "vertex" must be'],
      ["endloop", "endfacet", 7, 'line 7: the stl file has "endfacet" where "endloop" must be'],
      ["endfacet", "endloop", 8, 'line 8: the stl file has "endloop" where "endfacet" must be'],
      ["facet normal", "face normal", 2, 'line 2: the stl file has "face" where "facet" or "endsolid" must be'],
      ["vertex 0 1 0\n", "vertex 0 1 0\nvertex 0 0 1\n", 7, 'line 7: the stl file has "vertex" where "endloop" must be'],
      ["vertex 0 1 0\n", "", 6, 'line 6: the stl file has "endloop" where "vertex" must be'],
    ];
    for (const [from, to, line, message] of cases) {
      expect(good.includes(from)).toBe(true);
      expect(where(() => readStl(bytesOf(good.replace(from, to)), 10))).toEqual({ code: "E_INPUT", line, message });
    }
  });

  test("text after the last endsolid that is not a solid rejects with E_INPUT", () => {
    const text = asciiSolid("a", [ONE]) + "\nfacet\n";
    expect(where(() => readStl(bytesOf(text), 10))).toEqual({ code: "E_INPUT", line: 11, message: 'line 11: the stl file has "facet" where "solid" must be' });
  });

  test("a word of 64 characters is read, and a longer word rejects with E_INPUT", () => {
    const number64 = "1." + "0".repeat(62);
    expect(read(bytesOf(`solid a\n${facet([Number(number64), 0, 0, 1, 0, 0, 0, 1, 0]).replace("vertex 1 0 0", `vertex ${number64} 0 0`)}\nendsolid`), 1).length).toBe(1);
    const err = where(() => readStl(bytesOf(`solid a\nfacet normal 0 0 ${"1".repeat(65)}`), 10));
    expect(err).toEqual({ code: "E_INPUT", line: 2, message: "line 2: a word of the stl file is longer than 64 characters" });
  });

  test("the room for the vertices comes from the byte length, not from the limit", () => {
    // With the limit as the room, this call needs 9 * 4 * 1e12 bytes and throws a RangeError.
    expect(read(bytesOf(asciiSolid("a", [ONE])), 1e12)[0]!.positions.length).toBe(9);
  });

  test("the shortest facet of 86 bytes fits the room of 80 bytes for each facet", () => {
    const short = "facet normal 0 0 0 outer loop vertex 0 0 0 vertex 0 0 0 vertex 0 0 0 endloop endfacet\n";
    expect(short.length).toBe(86);
    const count = 40;
    const meshes = read(bytesOf("solid\n" + short.replace("vertex 0 0 0 endloop", "vertex 0 0 9 endloop").repeat(count) + "endsolid"), 1000);
    expect(meshes[0]!.positions.length).toBe(count * 9);
    expect(meshes[0]!.positions[count * 9 - 1]).toBe(9);
  });
});
