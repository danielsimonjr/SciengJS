// A backend that starts a browser on a hung page and never returns. With request.options.crash set, the worker throws an
// uncaught error 4 s after the start, so the worker ends while its browser runs. Without it, the time limit of the
// parent ends the worker. The browser gates use it to prove that each end of a worker leaves no browser process.
import { renderHtmlPage } from "../../../dist/browser/render.js";

export async function render(request) {
  if (request.options.crash === true) {
    setTimeout(() => {
      throw new Error("the worker crashed on purpose");
    }, 4000);
  }
  await renderHtmlPage({
    html: "<!DOCTYPE html><script>for(;;){}</script>",
    format: "png", width: 100, height: 100, scale: 1,
    browser: request.settings.browser,
    timeoutMs: 120000,
    profileRemoveMs: request.settings.profileRemoveMs,
  });
  throw new Error("the hung page ended");
}
