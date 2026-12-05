import { expect, test } from "bun:test";
import { copyFile, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import { watchViewer } from "../../tools/viewer/watch.ts";

const corpus = new URL("../corpus/mesh/", import.meta.url);
const putCube = (path: string, size: number) => writeFile(path, JSON.stringify({
  version: 1,
  model: { type: "cube", size },
}));

async function getRevision(url: string): Promise<string> {
  const response = await fetch(new URL("revision", url));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.text();
}

async function waitFor(check: () => boolean | Promise<boolean>): Promise<void> {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(50);
  }
  throw new Error("The watch tool did not detect the edit.");
}

test("the viewer keeps its last model and the open page reloads after an editor replaces the input", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "scieng-viewer-watch-"));
  const errors: unknown[] = [];
  const path = join(scratch, "model.json");
  const replacement = join(scratch, "replacement.json");
  try {
    await putCube(path, 2);
    const viewer = await watchViewer(path, (error) => errors.push(error));
    try {
      expect(new URL(viewer.url).hostname).toBe("127.0.0.1");
      const revision = await getRevision(viewer.url);
      const page = await (await fetch(viewer.url)).text();
      const oldModel = /const GLB_BASE64 = "([^"]+)"/.exec(page)?.[1];
      expect(oldModel).toBeDefined();
      expect((await fetch(new URL("model.json", viewer.url))).status).toBe(404);
      const foreignHostStatus = await new Promise<number | undefined>((resolve, reject) => {
        const req = request(viewer.url, { headers: { host: "foreign.example" } }, (response) => {
          response.resume();
          resolve(response.statusCode);
        });
        req.on("error", reject).end();
      });
      expect(foreignHostStatus).toBe(403);

      // Run the client script against the server and advance its polling timer by hand.
      const script = /<script data-scieng-reload>([\s\S]*?)<\/script>/.exec(page)?.[1];
      expect(script).toBeDefined();
      const checks: Array<() => Promise<void>> = [];
      let reloaded = false;
      runInNewContext(script!, {
        setTimeout: (check: () => Promise<void>) => checks.push(check),
        fetch: (path: string) => fetch(new URL(path, viewer.url)),
        location: { reload: () => { reloaded = true; } },
      });
      await checks.shift()!();
      expect(reloaded).toBe(false);

      await writeFile(path, "invalid");
      await waitFor(() => errors.length > 0);
      expect(await getRevision(viewer.url)).toBe(revision);
      expect(await (await fetch(viewer.url)).text()).toBe(page);
      await checks.shift()!();
      expect(reloaded).toBe(false);

      await putCube(replacement, 5);
      await rename(replacement, path);
      await waitFor(async () => await getRevision(viewer.url) !== revision);
      await checks.shift()!();
      expect(reloaded).toBe(true);

      const updated = await fetch(viewer.url);
      expect(updated.headers.get("cache-control")).toBe("no-store");
      const newModel = /const GLB_BASE64 = "([^"]+)"/.exec(await updated.text())?.[1];
      expect(newModel).toBeDefined();
      expect(newModel).not.toBe(oldModel);
    } finally {
      await viewer.close();
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}, 15000);

test("the watcher detects a valid save after the first render fails", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "scieng-viewer-watch-"));
  const path = join(scratch, "model.cad");
  try {
    await writeFile(path, "invalid");
    const errors: unknown[] = [];
    const viewer = await watchViewer(path, (error) => errors.push(error));
    try {
      const failure = await fetch(viewer.url);
      expect(failure.status).toBe(503);
      expect(await failure.text()).toContain("data-scieng-reload");
      expect(errors).toHaveLength(1);
      const revision = await getRevision(viewer.url);
      await putCube(path, 2);
      await waitFor(async () => await getRevision(viewer.url) !== revision);
      const response = await fetch(viewer.url);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("const GLB_BASE64");
    } finally {
      await viewer.close();
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}, 10000);

test.each(["red_cube_blue_cylinder.step", "cube-10x10mm.igs", "cylinder1.brep"])(
  "the watcher renders a %s file",
  async (name) => {
    const scratch = await mkdtemp(join(tmpdir(), "scieng-viewer-watch-"));
    const path = join(scratch, name);
    try {
      await copyFile(new URL(name, corpus), path);
      const viewer = await watchViewer(path);
      try {
        const response = await fetch(viewer.url);
        expect(response.status).toBe(200);
        expect(await response.text()).toMatch(/const GLB_BASE64 = "[A-Za-z0-9+/=]+"/);
      } finally {
        await viewer.close();
      }
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  },
  10000,
);

/** The status and the body of one real request to the viewer on its loopback address. */
function answerOf(url: string, path: string, headers: Record<string, string>): Promise<{ status: number | undefined; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(new URL(path, url), { headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject).end();
  });
}

test("the viewer answers only a request whose Host and Origin are its own loopback address", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "scieng-viewer-watch-"));
  const path = join(scratch, "model.json");
  try {
    await putCube(path, 2);
    const viewer = await watchViewer(path, () => {});
    try {
      const own = new URL(viewer.url);
      const origin = own.origin;
      const cases: [string, Record<string, string>, number][] = [
        ["no Origin and no fetch metadata (a typed address, curl)", {}, 200],
        ["the own Origin", { origin }, 200],
        ["a foreign Origin", { origin: "http://evil.example" }, 403],
        ["the Origin of another loopback port", { origin: "http://127.0.0.1:1" }, 403],
        ["the Origin localhost with the own port", { origin: `http://localhost:${own.port}` }, 403],
        ["the own address with https", { origin: `https://${own.host}` }, 403],
        ["the Origin null of a sandboxed page", { origin: "null" }, 403],
        ["fetch metadata same-origin", { "sec-fetch-site": "same-origin" }, 200],
        ["fetch metadata none (the address bar)", { "sec-fetch-site": "none" }, 200],
        ["fetch metadata same-site", { "sec-fetch-site": "same-site" }, 403],
        ["fetch metadata cross-site", { "sec-fetch-site": "cross-site" }, 403],
        ["fetch metadata with an unknown value", { "sec-fetch-site": "other" }, 403],
        ["the own Origin with cross-site fetch metadata", { origin, "sec-fetch-site": "cross-site" }, 403],
        ["a foreign Origin with same-origin fetch metadata", { origin: "http://evil.example", "sec-fetch-site": "same-origin" }, 403],
        ["a foreign Host with the own Origin", { host: "foreign.example", origin }, 403],
      ];
      for (const urlPath of ["/", "/revision"]) {
        for (const [name, headers, status] of cases) {
          const answer = await answerOf(viewer.url, urlPath, headers);
          expect([urlPath, name, answer.status]).toEqual([urlPath, name, status]);
          // A refused request gets no page and no revision.
          if (status === 403) expect(answer.body).toBe("");
          else expect(answer.body.length).toBeGreaterThan(0);
        }
      }
    } finally {
      await viewer.close();
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}, 15000);
