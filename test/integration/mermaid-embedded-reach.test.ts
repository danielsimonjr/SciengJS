import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { render } from "../../src/index.ts";
import { runInWorker } from "../../src/worker/run.ts";
import { mermaidAssets } from "../support/assets-fixture.ts";
import { INIT_CALL, probePage, replaceOnce, type PageProbe } from "../support/mermaid-page-probe.ts";
import { testSettings } from "../support/settings.ts";

// These tests decide whether the advisories of the components in mermaid.min.js are reachable from a source.
// The verdicts are in test/support/embedded-floors.json. A source of the browser route goes to Mermaid whole, with
// its directives and its front matter, so each directive here runs in the production page and the test reads the page.

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`mermaid embedded reach tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

/** The own names of Object.prototype of this process, before any render. */
const HOST_NAMES = new Set(Object.getOwnPropertyNames(Object.prototype));
const hostPrototypeNames = (): string[] => Object.getOwnPropertyNames(Object.prototype).filter((name) => !HOST_NAMES.has(name));

const PROBE_MODULE_URL = new URL("../support/stubs/stub-prototype-probe.ts", import.meta.url).href;

// A label with a template mark: DOMPurify removes it only when SAFE_FOR_TEMPLATES is true.
const TEMPLATE_LABEL = 'A["x {{ 7*7 }} y"] --> B["plain"]';
// A label with a link in math: KaTeX draws the link only when its option trust is true.
const MATH_LABEL = 'C["$$\\href{https://example.com}{x}$$"]';
const BODY = `${TEMPLATE_LABEL}\n${MATH_LABEL}\n`;
const FLOWCHART = `flowchart LR\n${BODY}`;

const SANITISER_KEYS = '"dompurifyConfig": {"SAFE_FOR_TEMPLATES": true}, "securityLevel": "loose"';
const PROTOTYPE_KEYS =
  '"__proto__": {"polluted": "yes", "trust": true}, "constructor": {"prototype": {"polluted": "yes", "trust": true}}, "flowchart": {"__proto__": {"polluted": "yes"}}';
const FRONT_MATTER_PROTOTYPE_KEYS =
  "  __proto__:\n    polluted: yes\n    trust: true\n  constructor:\n    prototype:\n      polluted: yes\n      trust: true\n  flowchart:\n    __proto__:\n      polluted: yes\n";

/** The sources that try to change the config of the page. Each is a source that a caller can send. */
const DIRECTIVE_SOURCES: Record<string, string> = {
  "an init directive that sets dompurifyConfig and securityLevel": `%%{init: {${SANITISER_KEYS}}}%%\n${FLOWCHART}`,
  "an initialize directive that sets dompurifyConfig and securityLevel": `%%{initialize: {${SANITISER_KEYS}}}%%\n${FLOWCHART}`,
  "an init directive after the header line": `flowchart LR\n%%{init: {${SANITISER_KEYS}}}%%\n${BODY}`,
  "an init directive that sets dompurifyConfig inside a diagram section, and empties the secure list": `%%{init: {"flowchart": {"dompurifyConfig": {"SAFE_FOR_TEMPLATES": true}}, "secure": [], "startOnLoad": true}}%%\n${FLOWCHART}`,
  "front matter that sets dompurifyConfig and securityLevel": `---\nconfig:\n  dompurifyConfig:\n    SAFE_FOR_TEMPLATES: true\n  securityLevel: loose\n---\n${FLOWCHART}`,
  "an init directive with __proto__ and constructor.prototype keys": `%%{init: {${PROTOTYPE_KEYS}}}%%\n${FLOWCHART}`,
  "front matter with __proto__ and constructor.prototype keys": `---\nconfig:\n${FRONT_MATTER_PROTOTYPE_KEYS}---\n${FLOWCHART}`,
};

/** The types in which an id __proto__ sets a prototype key of the page. The id constructor does not. */
const PROTO_ID_SOURCES: Record<string, string> = {
  stateDiagram: "stateDiagram\n[*] --> __proto__\n__proto__ --> [*]\n",
  requirementDiagram:
    "requirementDiagram\nrequirement __proto__ {\nid: 1\ntext: t\nrisk: low\nverifymethod: test\n}\nelement e {\ntype: x\n}\ne - satisfies -> __proto__\n",
};
const CONSTRUCTOR_ID_SOURCES: Record<string, string> = {
  stateDiagram: "stateDiagram\n[*] --> constructor\nconstructor --> [*]\n",
  requirementDiagram:
    "requirementDiagram\nrequirement constructor {\nid: 1\ntext: t\nrisk: low\nverifymethod: test\n}\nelement e {\ntype: x\n}\ne - satisfies -> constructor\n",
};

describe.skipIf(!haveBrowser)("the page of the browser stage, with a directive or front matter in the source", () => {
  const assets = mermaidAssets("sciengjs-embedded-reach-");
  let baseline: PageProbe;
  const probe = (source: string, edit?: (html: string) => string) => probePage(source, assets.url, browserPath, edit);

  beforeAll(async () => {
    assets.create();
    baseline = await probe(FLOWCHART);
  }, 120000);
  afterAll(() => assets.remove());

  test("the baseline page holds no dompurifyConfig, the strict level and a clean prototype, and keeps the template mark and no link", () => {
    expect(baseline.ok).toBe(true);
    expect(baseline.state.config).toEqual({ dompurifyConfig: undefined, securityLevel: "strict" });
    expect(baseline.state.siteConfig).toEqual({ dompurifyConfig: undefined, securityLevel: "strict" });
    expect(baseline.state.objectPrototype).toEqual([]);
    expect(baseline.state.text).toContain("{{ 7*7 }}");
    // KaTeX with trust false does not turn the \href into a link.
    expect(baseline.state.text).not.toContain("example.com");
  }, 120000);

  test("control: a dompurifyConfig that the page sets removes the template mark, so that the comparison can fail", async () => {
    const changed = await probe(FLOWCHART, (html) =>
      replaceOnce(html, INIT_CALL, 'mermaid.initialize({ startOnLoad: false, securityLevel: "strict", dompurifyConfig: { SAFE_FOR_TEMPLATES: true } });'),
    );
    expect(changed.ok).toBe(true);
    expect(changed.state.config.dompurifyConfig).toEqual({ SAFE_FOR_TEMPLATES: true });
    expect(changed.state.text).not.toContain("{{ 7*7 }}");
  }, 120000);

  test("control: a prototype key that the page sets shows in the probe, so that the check can fail", async () => {
    const changed = await probe(FLOWCHART, (html) =>
      replaceOnce(html, "window.__sciengDone = { ok: true, svg: (() =>", "Object.prototype.polluted = 'yes'; window.__sciengDone = { ok: true, svg: (() =>"),
    );
    expect(changed.state.objectPrototype).toEqual(["polluted"]);
    expect(changed.state.fresh.rank).toBe("undefined");
  }, 120000);

  for (const [name, source] of Object.entries(DIRECTIVE_SOURCES)) {
    test(`${name}: the config of the page, its prototypes and its output stay as the baseline`, async () => {
      const result = await probe(source);
      expect(result.ok).toBe(true);
      expect(result.state.config).toEqual({ dompurifyConfig: undefined, securityLevel: "strict" });
      expect(result.state.siteConfig).toEqual({ dompurifyConfig: undefined, securityLevel: "strict" });
      expect(result.state.objectPrototype).toEqual([]);
      expect(result.state.fresh).toEqual({ dompurifyConfig: "undefined", securityLevel: "undefined", trust: "undefined", rank: "undefined" });
      expect(result.state.text).toBe(baseline.state.text as string);
    }, 120000);
  }

  for (const [type, source] of Object.entries(PROTO_ID_SOURCES)) {
    test(`an id __proto__ in a ${type} sets only the layout key rank in the page, and the render fails`, async () => {
      const result = await probe(source);
      expect(result.ok).toBe(false);
      // The key is a number that the layout writes. The source does not choose the key. No KaTeX or DOMPurify option has this name.
      expect(result.state.objectPrototype).toEqual(["rank"]);
      expect(result.state.fresh.trust).toBe("undefined");
      expect(result.state.fresh.dompurifyConfig).toBe("undefined");
    }, 120000);
  }

  for (const [type, source] of Object.entries(CONSTRUCTOR_ID_SOURCES)) {
    test(`an id constructor in a ${type} sets no prototype key`, async () => {
      const result = await probe(source);
      expect(result.state.objectPrototype).toEqual([]);
    }, 120000);
  }
});

describe.skipIf(!haveBrowser)("an id __proto__ through the public render", () => {
  const assets = mermaidAssets("sciengjs-embedded-reach-host-");
  const options = () => ({ browser: browserPath, assetsUrl: assets.url });
  beforeAll(() => assets.create());
  afterAll(() => assets.remove());

  for (const [type, source] of Object.entries(PROTO_ID_SOURCES)) {
    test(`a ${type}: the render rejects with E_INPUT, the host and the worker stay clean, and the next render is unaffected`, async () => {
      // The first render of a good source is the reference for the render after the failure.
      const before = await render({ type: "mermaid", source: FLOWCHART, format: "svg" }, options());

      // 1. A typed error.
      await expect(render({ type: "mermaid", source, format: "svg" }, options())).rejects.toMatchObject({ code: "E_INPUT" });

      // 2. The prototype of the host process. The page has its own, in its own browser process.
      expect(hostPrototypeNames()).toEqual([]);
      expect(typeof ({} as Record<string, unknown>).rank).toBe("undefined");

      // 2. The prototype of the worker, read by a backend that runs the real Mermaid backend in the worker.
      const out = await runInWorker(
        {
          moduleUrl: PROBE_MODULE_URL,
          backend: "test/prototype-probe",
          request: { type: "mermaid", format: "svg", source, options: {}, settings: testSettings({ browser: browserPath, assetsUrl: assets.url, timeoutMs: 90000 }) },
        },
        { timeoutMs: 120000, maxMemoryMb: 2048 },
      );
      expect(JSON.parse(new TextDecoder().decode(out.bytes))).toEqual({ outcome: "E_INPUT", objectPrototype: [], rank: "undefined" });

      // 3. A second render in the same process gives the same bytes and the same warnings as the first.
      const after = await render({ type: "mermaid", source: FLOWCHART, format: "svg" }, options());
      expect(after.warnings).toEqual(before.warnings);
      expect(new TextDecoder().decode(after.bytes)).toBe(new TextDecoder().decode(before.bytes));
    }, 240000);
  }

  test("a source with a directive renders to the bytes of the source without it", async () => {
    const plain = await render({ type: "mermaid", source: FLOWCHART, format: "svg" }, options());
    const directive = await render(
      { type: "mermaid", source: DIRECTIVE_SOURCES["an init directive that sets dompurifyConfig and securityLevel"]!, format: "svg" },
      options(),
    );
    expect(new TextDecoder().decode(directive.bytes)).toBe(new TextDecoder().decode(plain.bytes));
  }, 240000);
});
