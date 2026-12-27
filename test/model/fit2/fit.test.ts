import { expect, test } from "bun:test";
import { INPUT_TYPES } from "../../../src/types.ts";
import { fixture, inventory } from "./fixtures.ts";

test("the fit inputs match the native inventory and empty cases never pass", () => {
  expect([...inventory.keys()].sort()).toEqual([...INPUT_TYPES].filter(t => !["model","scng"].includes(t)).sort());
  for (const type of inventory.keys()) expect(fixture(type).length).toBeGreaterThan(0);
  expect(() => fixture("no-such-input")).toThrow();
});
