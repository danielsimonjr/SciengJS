import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { PROFILE_PREFIX } from "../../src/browser/profile.ts";
import { renderHtmlPage, type HtmlPageRequest } from "../../src/browser/render.ts";
import { rejectionOf } from "../support/rejections.ts";

const profiles = (): string[] => readdirSync(tmpdir()).filter((name) => name.startsWith(PROFILE_PREFIX));

describe("renderHtmlPage with a removal window that is not a number of milliseconds", () => {
  for (const bad of [Number.NaN, -1, Number.POSITIVE_INFINITY, "15000"]) {
    test(`a profileRemoveMs of ${String(bad)} rejects with E_CONFIG before it makes a profile or starts a browser`, async () => {
      const before = profiles();
      const request = { html: "<p>x</p>", format: "pdf", browser: "/no/such/browser", timeoutMs: 5000, profileRemoveMs: bad } as unknown as HtmlPageRequest;
      const err = await rejectionOf(renderHtmlPage(request));
      expect(err).toMatchObject({ code: "E_CONFIG" });
      expect(err.message).toContain("profileRemoveMs");
      expect(profiles()).toEqual(before);
    });
  }

  test("a request with no profileRemoveMs uses the default and gets as far as the browser", async () => {
    const before = profiles();
    const request: HtmlPageRequest = { html: "<p>x</p>", format: "pdf", browser: "/no/such/browser", timeoutMs: 5000 };
    const err = await rejectionOf(renderHtmlPage(request));
    expect(err).toMatchObject({ code: "E_STAGE_MISSING" });
    expect(profiles()).toEqual(before);
  });
});
