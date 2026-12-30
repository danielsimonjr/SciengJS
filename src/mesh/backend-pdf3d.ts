import { RenderError } from "../errors.ts";
import { prcScene } from "./backend-prc.ts";
import { blockedWarnings, browserPathOf } from "../browser/input.ts";
import { renderHtmlPage } from "../browser/render.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { checkGlbLimit, readMeshes } from "./backend-glb.ts";
import { writeGlb } from "./glb.ts";
import { writePdf3d } from "./pdf3d.ts";
import { pinnedFourJS } from "./pinned-fourjs.ts";
import type { LinearUnit } from "./read.ts";
import { writeU3d } from "./u3d.ts";
import { USD_METERS_PER_UNIT } from "./usd.ts";
import { viewerPageHtml } from "./viewer.ts";

/** Use one mesh read for the interactive stream and the browser poster. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { browser, assetsUrl, maxMemoryMb, timeoutMs, profileRemoveMs } = request.settings;
  const path = browserPathOf(browser);
  const pinned = pinnedFourJS(assetsUrl);
  const { modelFormat = "u3d", ...options } = request.options;
  if (modelFormat !== "u3d" && modelFormat !== "prc") throw new RenderError("E_INPUT", "modelFormat must be u3d or prc");
  const input = { ...request, options };
  const prc = modelFormat === "prc" ? await prcScene(input) : undefined;
  const warnings: string[] = prc?.warnings ?? [];
  const meshes = prc?.meshes ?? await readMeshes(input, {}, warnings);
  const unit = (request.options.linearUnit ?? "millimeter") as LinearUnit;
  checkGlbLimit(meshes, maxMemoryMb);
  const model = prc?.bytes ?? writeU3d(meshes, maxMemoryMb, USD_METERS_PER_UNIT[unit]);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of meshes) {
    for (let i = 0; i < positions.length; i++) {
      const axis = i % 3;
      min[axis] = Math.min(min[axis]!, positions[i]!);
      max[axis] = Math.max(max[axis]!, positions[i]!);
    }
  }
  const center = min.map((x, i) => (x + max[i]!) / 2);
  const radius = Math.hypot(...max.map((x, i) => x - center[i]!)) || 1;
  const poster = await renderHtmlPage({
    html: viewerPageHtml(writeGlb(meshes, "glb"), { controls: false }),
    format: "png", width: 960, height: 720, scale: 1,
    browser: path, pinned, maxMemoryMb, timeoutMs, profileRemoveMs, awaitReady: true,
  });
  return {
    bytes: writePdf3d(model, poster.bytes, { center, radius }, maxMemoryMb, modelFormat),
    warnings: [...warnings, ...blockedWarnings(poster.blocked, poster.blockedCount)],
  };
}
