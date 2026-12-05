// Runs the page of the browser stage for one Mermaid source, with a probe at the end of the page.
// The page is the production page: mermaidPageHtml, the pinned build and renderHtmlPage. Only the two lines
// that report the result are replaced, so that the probe can read the config of the page and its prototypes.
import { mermaidPageHtml } from "../../src/browser/page.ts";
import { MERMAID_CDN_URL } from "../../src/browser/pinned.ts";
import { renderHtmlPage } from "../../src/browser/render.ts";
import { pinnedMermaid } from "../../src/mermaid/browser.ts";
import { TEST_PROFILE_REMOVE_MS } from "./settings.ts";

/** The line of the page that reports a render that worked. */
const OK_REPORT = "window.__sciengDone = { ok: true, svg: out };";
/** The line of the page that reports a render that failed. */
const FAIL_REPORT = "window.__sciengDone = { ok: false, message: String((err && err.message) || err) };";
/** The call of the page that sets the site config. */
export const INIT_CALL = 'mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });';

/** The names that a clean Object.prototype holds. */
const STANDARD_NAMES =
  "['constructor','__defineGetter__','__defineSetter__','hasOwnProperty','__lookupGetter__','__lookupSetter__','isPrototypeOf','propertyIsEnumerable','toString','valueOf','__proto__','toLocaleString']";

/** The expression that the page evaluates for the probe. It never throws. */
const STATE_EXPRESSION =
  "(() => { const read = (f) => { try { return f(); } catch (e) { return 'unreadable'; } }; " +
  "const cfg = (g) => read(() => { const c = mermaid.mermaidAPI[g](); return { dompurifyConfig: c.dompurifyConfig, securityLevel: c.securityLevel }; }); " +
  "return JSON.stringify({ " +
  `objectPrototype: Object.getOwnPropertyNames(Object.prototype).filter((k) => !${STANDARD_NAMES}.includes(k)), ` +
  "fresh: { dompurifyConfig: typeof ({}).dompurifyConfig, securityLevel: typeof ({}).securityLevel, trust: typeof ({}).trust, rank: typeof ({}).rank }, " +
  "config: cfg('getConfig'), siteConfig: cfg('getSiteConfig'), " +
  "text: typeof out === 'string' ? out : null }); })()";

/** What the probe reads in the page after the render. */
export interface PageState {
  /** The own names of Object.prototype that a clean page does not hold. */
  objectPrototype: string[];
  /** The type of each key on a fresh object of the page. A clean page reports undefined for all. */
  fresh: { dompurifyConfig: string; securityLevel: string; trust: string; rank: string };
  /** The config of the last render, and the site config that the page set. */
  config: { dompurifyConfig: unknown; securityLevel: unknown };
  siteConfig: { dompurifyConfig: unknown; securityLevel: unknown };
  /** The serialised SVG of the diagram, or null when the render failed. */
  text: string | null;
}

/** The result of one probe: the state of the page, and the error of Mermaid when the render failed. */
export interface PageProbe {
  ok: boolean;
  error?: string;
  state: PageState;
}

/** Replaces one text of the page. It throws when the text is not there, so that a changed page fails the test. */
export function replaceOnce(html: string, marker: string, text: string): string {
  if (!html.includes(marker)) throw new Error(`the page of the browser stage has no longer the text: ${marker}`);
  return html.replace(marker, () => text);
}

/**
 * Renders one Mermaid source in the production page and reads the state of the page.
 * The edit changes the page before the render, for a control that must show that the probe can fail.
 */
export async function probePage(
  source: string,
  assetsUrl: string,
  browser: string,
  edit: (html: string) => string = (html) => html,
): Promise<PageProbe> {
  let html = mermaidPageHtml(source, MERMAID_CDN_URL);
  html = replaceOnce(html, OK_REPORT, `window.__sciengDone = { ok: true, svg: ${STATE_EXPRESSION} };`);
  html = replaceOnce(
    html,
    FAIL_REPORT,
    `window.__sciengDone = { ok: false, message: JSON.stringify({ error: String((err && err.message) || err), state: JSON.parse(${STATE_EXPRESSION}) }) };`,
  );
  html = edit(html);
  const request = { html, browser, timeoutMs: 90000, profileRemoveMs: TEST_PROFILE_REMOVE_MS, pinned: pinnedMermaid(assetsUrl), awaitDone: true as const, format: "svg" as const };
  try {
    const out = await renderHtmlPage(request);
    return { ok: true, state: JSON.parse(new TextDecoder().decode(out.bytes)) as PageState };
  } catch (err) {
    // A page that reports a failed render gives the probe as the message. Any other error is not a result: it passes on.
    let reported: { error: string; state: PageState } | undefined;
    try {
      reported = JSON.parse((err as Error).message) as { error: string; state: PageState };
    } catch {
      throw err;
    }
    if (typeof reported?.error !== "string" || typeof reported?.state !== "object") throw err;
    return { ok: false, error: reported.error, state: reported.state };
  }
}
