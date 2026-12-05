import { renderHtmlPage } from "../../../src/browser/render.ts";
import type { WorkerJob } from "../../../src/worker/protocol.ts";

/**
 * A backend that starts a browser on a hung page, then crashes its worker with an uncaught error while the browser
 * runs. The lifetime test uses it to prove that the parent reaps the browser of a worker that crashed.
 */
export async function render(request: WorkerJob["request"]): Promise<never> {
  setTimeout(() => {
    throw new Error("the stub crashes its worker while the browser runs");
  }, Number(request.options.crashAfterMs ?? 3000));
  await renderHtmlPage({
    html: "<!DOCTYPE html><script>for(;;){}</script>",
    format: "png", width: 100, height: 100, scale: 1,
    browser: String(request.settings.browser),
    timeoutMs: 120000,
    profileRemoveMs: request.settings.profileRemoveMs,
  });
  throw new Error("the hung page ended");
}
