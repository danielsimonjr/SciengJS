import { describe, expect, test } from "bun:test";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { BROWSER_HEADERS, NATIVE_HEADERS } from "../../src/mermaid/diagrams.ts";
import { routesToBrowser } from "../../src/mermaid/common.ts";
import type { Capability } from "../../src/types.ts";
import { ISOLATED_CONFIG_DEPS, renderIsolated, TEST_REGISTRY } from "../support/test-registry.ts";

const NO_BROWSER = { allowNetwork: "none" as const };

/** One minimal source for each native header. */
const NATIVE_SOURCES: Record<string, string> = {
  classDiagram: "classDiagram\nclass A",
  "classDiagram-v2": "classDiagram-v2\nclass A",
  "stateDiagram-v2": "stateDiagram-v2\n[*] --> A",
  sequenceDiagram: "sequenceDiagram\nA->>B: hi",
};

async function capabilitiesOf(browser?: string): Promise<Capability[]> {
  return capabilitiesWithRegistry(browser === undefined ? {} : { browser }, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
}

function pairOf(caps: Capability[], type: string, format: string): Capability {
  const cap = caps.find((c) => c.type === type && c.format === format);
  if (cap === undefined) throw new Error(`no capability for ${type} to ${format}`);
  return cap;
}

describe("the capability answer names the route of each Mermaid diagram type", () => {
  test("the table holds the four native headers and the browser headers, and no word is in both", () => {
    expect([...NATIVE_HEADERS.keys()].sort()).toEqual(["classDiagram", "classDiagram-v2", "sequenceDiagram", "stateDiagram-v2"]);
    expect(BROWSER_HEADERS).toContain("flowchart");
    expect(BROWSER_HEADERS).toContain("stateDiagram");
    expect(BROWSER_HEADERS.length).toBe(24);
    for (const word of BROWSER_HEADERS) expect(NATIVE_HEADERS.has(word)).toBe(false);
  });

  test("mermaid to svg and png: one native route on the graph stage and one browser route on the browser stage", async () => {
    const caps = await capabilitiesOf();
    for (const format of ["svg", "png"]) {
      const routes = pairOf(caps, "mermaid", format).routes;
      expect(routes).toBeDefined();
      expect(routes?.map((r) => r.route)).toEqual(["native", "browser"]);
      const [native, browser] = routes ?? [];
      expect(native).toMatchObject({ route: "native", stage: "graph", ready: true });
      expect([...(native?.diagrams ?? [])].sort()).toEqual([...NATIVE_HEADERS.keys()].sort());
      expect(native?.reason).toBeUndefined();
      expect(browser).toMatchObject({ route: "browser", stage: "browser", ready: false });
      expect([...(browser?.diagrams ?? [])]).toEqual([...BROWSER_HEADERS]);
      expect(browser?.reason).toContain("SCIENG_BROWSER");
    }
  });

  test("mermaid to pdf: both routes need the browser stage", async () => {
    const routes = pairOf(await capabilitiesOf(), "mermaid", "pdf").routes;
    expect(routes?.map((r) => [r.route, r.stage, r.ready])).toEqual([
      ["native", "browser", false],
      ["browser", "browser", false],
    ]);
  });

  test("a configured browser makes each browser route ready, and leaves the native routes as they are", async () => {
    const caps = await capabilitiesOf("/opt/chrome");
    for (const format of ["svg", "png", "pdf"]) {
      const routes = pairOf(caps, "mermaid", format).routes ?? [];
      expect(routes.length).toBe(2);
      for (const route of routes) {
        expect(route.ready).toBe(true);
        expect(route.reason).toBeUndefined();
      }
    }
  });

  test("each header of the answer is placed by the router as the answer says", async () => {
    const routes = pairOf(await capabilitiesOf(), "mermaid", "svg").routes ?? [];
    let seen = 0;
    for (const route of routes) {
      for (const word of route.diagrams ?? []) {
        seen += 1;
        expect(routesToBrowser(`${word}\n`)).toBe(route.route === "browser");
      }
    }
    expect(seen).toBe(NATIVE_HEADERS.size + BROWSER_HEADERS.length);
  });

  test("the pair fields stay as they were: the stage, the readiness and the note of the pair", async () => {
    const caps = await capabilitiesOf();
    for (const format of ["svg", "png"]) {
      const cap = pairOf(caps, "mermaid", format);
      expect(cap.stage).toBe("graph");
      expect(cap.ready).toBe(true);
      expect(cap.note).toBe("types other than class, state and sequence need the browser stage");
    }
  });
});

describe("the route answer agrees with the public render when no browser is set", () => {
  for (const [word, source] of Object.entries(NATIVE_SOURCES)) {
    test(`the native header ${word} renders to svg`, async () => {
      const out = await renderIsolated({ type: "mermaid", source, format: "svg" }, NO_BROWSER);
      expect(new TextDecoder().decode(out.bytes)).toContain("<svg");
    });
  }

  for (const word of BROWSER_HEADERS) {
    test(`the browser header ${word} rejects with E_STAGE_MISSING`, async () => {
      await expect(renderIsolated({ type: "mermaid", source: `${word}\n`, format: "svg" }, NO_BROWSER)).rejects.toMatchObject({
        code: "E_STAGE_MISSING",
      });
    });
  }
});

describe("html to md names the route that its option browser starts", () => {
  test("the default route needs no browser, and the option browser true starts the browser stage", async () => {
    const routes = pairOf(await capabilitiesOf(), "html", "md").routes;
    expect(routes).toEqual([
      { route: "native", stage: "html", ready: true },
      {
        route: "browser",
        stage: "browser",
        ready: false,
        reason: "no browser path is configured (SCIENG_BROWSER)",
        option: { name: "browser", value: true },
      },
    ]);
  });

  test("a configured browser makes the browser route ready", async () => {
    const routes = pairOf(await capabilitiesOf("/opt/chrome"), "html", "md").routes ?? [];
    expect(routes.map((r) => r.ready)).toEqual([true, true]);
  });

  test("the render agrees: the default route renders and browser true rejects with E_STAGE_MISSING", async () => {
    const source = "<p>hello</p>";
    const out = await renderIsolated({ type: "html", source, format: "md" }, NO_BROWSER);
    expect(new TextDecoder().decode(out.bytes)).toContain("hello");
    await expect(
      renderIsolated({ type: "html", source, format: "md", options: { browser: true } }, NO_BROWSER),
    ).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
  });
});

describe("a pair whose inputs all need one stage lists no routes", () => {
  test("dot to svg, math to png and step to glb have no routes field", async () => {
    const caps = await capabilitiesOf();
    for (const [type, format] of [["dot", "svg"], ["math", "png"], ["step", "glb"]] as const) {
      expect(Object.prototype.hasOwnProperty.call(pairOf(caps, type, format), "routes")).toBe(false);
    }
  });
});

describe("the readiness of a route follows the registry and the browser path", () => {
  test("a registry with no backend for the pair gives a route that is not ready, with the reason", async () => {
    const caps = await capabilitiesWithRegistry({ browser: "/opt/chrome" }, TEST_REGISTRY, ISOLATED_CONFIG_DEPS);
    for (const [type, format] of [["mermaid", "svg"], ["html", "md"]] as const) {
      const routes = pairOf(caps, type, format).routes ?? [];
      expect(routes.length).toBe(2);
      for (const route of routes) {
        expect(route.ready).toBe(false);
        expect(route.reason).toBe("no backend is built in this release");
      }
    }
  });
});

describe("TikZ drawings use TeX bundles and source files need no drawing stage", () => {
  test("only TikZ drawings and the native Mermaid views have notes", async () => {
    const caps = await capabilitiesOf();
    for (const cap of caps) {
      const hasNote = cap.note !== undefined;
      const drawing = cap.type === "tikz" && ["svg", "png", "pdf", "webp", "jpeg"].includes(cap.format);
      const expected = drawing || (cap.type === "mermaid" && ["svg", "png", "json"].includes(cap.format));
      expect(hasNote).toBe(expected);
      if (drawing) {
        expect(cap.note).toBe("the TeX bundles load on first use from texBundleUrl or cacheDir; a download needs allowNetwork tex-bundles");
      }
    }
  });
});
