import { once } from "node:events";
import { unwatchFile, watchFile } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { render, type InputType } from "../../src/index.ts";

const LOOPBACK = "127.0.0.1";
const INPUT_TYPES = new Map<string, InputType>([
  [".cad", "cad"],
  [".json", "cad"],
  [".step", "step"],
  [".stp", "step"],
  [".iges", "iges"],
  [".igs", "iges"],
  [".brep", "brep"],
]);

function reloadScript(pageRevision: number): string {
  return `<script data-scieng-reload>
async function checkRevision() {
  try {
    const response = await fetch("/revision", { cache: "no-store" });
    if (response.ok && await response.text() !== "${pageRevision}") {
      location.reload();
      return;
    }
  } catch {
    // The tool may be temporarily unavailable. Check again.
  }
  setTimeout(checkRevision, 500);
}
setTimeout(checkRevision, 500);
</script>`;
}

/** Serves the latest successful render of one CAD file on an IPv4 loopback address. */
export async function watchViewer(file: string, reportError: (error: unknown) => void = console.error) {
  const path = resolve(file);
  const type = INPUT_TYPES.get(extname(path).toLowerCase());
  if (type === undefined) {
    throw new Error("Use a CAD document (.cad or .json), STEP, IGES or BREP file.");
  }
  let revision = 0;
  let page: string | undefined;
  let host: string;
  const server = createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (request.headers.host !== host) {
      response.writeHead(403).end();
    } else if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" }).end();
    } else if (request.url === "/revision") {
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" }).end(String(revision));
    } else if (request.url === "/") {
      const body = page ?? `<!doctype html><meta charset="utf-8"><title>CAD viewer</title>
<p>Save a valid model to load the viewer. See the terminal for the render error.</p>${reloadScript(0)}`;
      response.writeHead(page === undefined ? 503 : 200, { "Content-Type": "text/html; charset=utf-8" }).end(body);
    } else {
      response.writeHead(404).end();
    }
  });

  let needsRender = false;
  let pending: Promise<void> | undefined;
  const renderUpdates = async () => {
    while (needsRender) {
      needsRender = false;
      try {
        const bytes = await readFile(path);
        const source = type === "cad" ? bytes.toString("utf8") : bytes;
        const result = await render({ type, source, format: "html" }, { allowNetwork: "none" });
        const html = new TextDecoder().decode(result.bytes);
        const nextRevision = revision + 1;
        page = html.replace("</body>", () => reloadScript(nextRevision) + "</body>");
        revision = nextRevision;
      } catch (error) {
        reportError(error);
      }
    }
  };
  function refresh() {
    needsRender = true;
    pending ??= renderUpdates().finally(() => { pending = undefined; });
    return pending;
  }

  server.listen(0, LOOPBACK);
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    server.close();
    throw new Error("The viewer has no TCP address.");
  }
  host = `${LOOPBACK}:${address.port}`;
  const onChange = () => { void refresh().catch(console.error); };
  async function close() {
    unwatchFile(path, onChange);
    needsRender = false;
    await new Promise<void>((done, reject) => {
      server.close((error) => error ? reject(error) : done());
    });
    await pending;
  }
  try {
    watchFile(path, { interval: 250 }, onChange);
    await refresh();
  } catch (error) {
    await close();
    throw error;
  }
  return { url: `http://${host}/`, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) {
    console.error("Usage: bun tools/viewer/watch.ts <model-file>");
    process.exitCode = 1;
  } else {
    try {
      const viewer = await watchViewer(process.argv[2]!);
      console.log(viewer.url);
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
  }
}
