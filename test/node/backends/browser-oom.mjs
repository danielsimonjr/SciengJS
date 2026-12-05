// A backend that starts a browser on a hung page, then fills the worker heap while the browser runs.
// The lifetime test uses it to prove that the parent reaps the browser of a worker that ends with E_LIMIT.
import { renderHtmlPage } from "../../../dist/browser/render.js";

export async function render(request) {
  setTimeout(() => {
    const hold = [];
    for (;;) hold.push(new Array(1 << 20).fill(hold.length));
  }, 4000);
  await renderHtmlPage({
    html: "<!DOCTYPE html><script>for(;;){}</script>",
    format: "png", width: 100, height: 100, scale: 1,
    browser: request.settings.browser,
    timeoutMs: 120000,
    profileRemoveMs: request.settings.profileRemoveMs,
  });
  throw new Error("the hung page ended");
}
