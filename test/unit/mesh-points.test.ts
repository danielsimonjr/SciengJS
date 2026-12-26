import { expect, test } from "bun:test";
import { writeGlb } from "../../src/mesh/glb.ts";
import { estimateGlbBytes } from "../../src/mesh/backend-glb.ts";

test("glTF points have colours and no indices", () => {
  const mesh = {
    name: "cloud", points: true, positions: new Float32Array([1, 2, 3]),
    colors: new Float32Array([1, 0, 0]), normals: undefined, indices: new Uint32Array(), faces: [],
  };
  const bytes = writeGlb([mesh]);
  const length = new DataView(bytes.buffer).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  expect(json.meshes[0].primitives).toEqual([{ mode: 0, attributes: { POSITION: 0, COLOR_0: 1 } }]);
  expect([...new Float32Array(bytes.buffer, 28 + length)]).toEqual([1, 2, 3, 1, 0, 0]);
  expect(estimateGlbBytes([mesh])).toBe(96);
});
