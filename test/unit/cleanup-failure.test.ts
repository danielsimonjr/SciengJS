import { describe, expect, test } from "bun:test";
import { RenderError, withCleanupFailure } from "../../src/errors.ts";

describe("withCleanupFailure", () => {
  test("keeps the code and the message of the error of the render, and adds the cleanup failure as its cause", () => {
    const primary = new RenderError("E_TIMEOUT", "render did not finish within 4000 ms");
    const failure = new RenderError("E_INTERNAL", "cannot remove the browser profile /x: EBUSY");
    const out = withCleanupFailure(primary, failure);
    expect(out).toBe(primary);
    expect(primary).toMatchObject({ code: "E_TIMEOUT", message: "render did not finish within 4000 ms" });
    expect((primary as { cause?: unknown }).cause).toBe(failure);
  });

  test("gives the cleanup failure when the render had no error", () => {
    const failure = new RenderError("E_INTERNAL", "cannot remove the browser profile /x: EBUSY");
    expect(withCleanupFailure(undefined, failure)).toBe(failure);
  });

  test("keeps a cause that the error of the render already has", () => {
    const first = new Error("first cause");
    const primary = new RenderError("E_LIMIT", "limit", { limit: "maxSourceBytes" });
    (primary as { cause?: unknown }).cause = first;
    expect(withCleanupFailure(primary, new Error("later failure"))).toBe(primary);
    expect((primary as { cause?: unknown }).cause).toBe(first);
  });

  test("returns a thrown value that is not an object as it is", () => {
    expect(withCleanupFailure("text", new Error("failure"))).toBe("text");
  });
});
