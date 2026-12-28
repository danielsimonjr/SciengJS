/**
 * Shared MathJax liteAdaptor for this isolate.
 * Kept separate from `runtime.ts` so TeX-to-MathML and check paths do not load the SVG output jax.
 */
import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";

type LiteAdaptor = ReturnType<typeof liteAdaptor>;

let cachedAdaptor: LiteAdaptor | undefined;

/** Returns the single registered liteAdaptor of this isolate. */
export function sharedAdaptor(): LiteAdaptor {
  if (cachedAdaptor === undefined) {
    cachedAdaptor = liteAdaptor();
    RegisterHTMLHandler(cachedAdaptor);
  }
  return cachedAdaptor;
}
