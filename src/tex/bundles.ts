import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import type { NetworkPolicy } from "../config.ts";
import { isRenderError, RENDER_ERROR_CODES, RenderError, type RenderErrorCode, copyError, type ErrorLimit } from "../errors.ts";
import { timeoutSignal } from "../timer.ts";
import list from "./bundles.json" with { type: "json" };
import type { BundleName } from "./detect.ts";

/** One bundle of the engine package: its name, the file name on the download server, the pinned sha256 and the size. */
export interface BundleEntry {
  name: BundleName;
  file: string;
  sha256: string;
  bytes: number;
}

/** The bundles of this build. `tools/tex/bundles.mjs` writes `bundles.json`, and CI fails when a built bundle differs from it. */
export const BUNDLES: readonly BundleEntry[] = list as BundleEntry[];

/** The configuration values that the bundle manager reads. */
export interface BundleSettings {
  /** The folder of the cache. The bundles go in its `tex-bundles` folder. */
  cacheDir: string;
  /** The base URL of the bundles. The download URL of a bundle is this value and the file name. */
  texBundleUrl: string;
  /** The network rule. A download needs `tex-bundles` in it. */
  allowNetwork: NetworkPolicy;
  /** The time limit of one download, in milliseconds. */
  timeoutMs: number;
}

/** The sub-folder of the cache folder for the bundles. */
export const CACHE_SUBFOLDER = "tex-bundles";

const MAGIC = "SCTB1\0\0\0";

const sha256 = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");

/** The path of a bundle in the cache. */
export function cachePath(entry: BundleEntry, settings: Pick<BundleSettings, "cacheDir">): string {
  return path.join(settings.cacheDir, CACHE_SUBFOLDER, entry.file);
}

/** The download URL of a bundle. A base URL with no end slash gets one. */
export function bundleUrl(entry: BundleEntry, settings: Pick<BundleSettings, "texBundleUrl">): string {
  const base = settings.texBundleUrl;
  return `${base.endsWith("/") ? base : `${base}/`}${entry.file}`;
}

/** Looks up a bundle of the list by name. A name that is not in the list is an internal error. */
export function findBundle(name: BundleName, bundles: readonly BundleEntry[] = BUNDLES): BundleEntry {
  const entry = bundles.find((b) => b.name === name);
  if (entry === undefined) throw new RenderError("E_INTERNAL", `the build has no TeX bundle named ${name}`);
  return entry;
}

/** Read at most one byte past the expected length, even if a local file grows during the read. */
async function readLocal(file: string, expected: number): Promise<Uint8Array> {
  const handle = await open(file, "r");
  try {
    const bytes = new Uint8Array(expected + 1);
    let at = 0;
    while (at < bytes.length) {
      const { bytesRead } = await handle.read(bytes, at, bytes.length - at, at);
      if (bytesRead === 0) break;
      at += bytesRead;
    }
    return bytes.subarray(0, at);
  } finally {
    await handle.close();
  }
}

/** Reads a file or rejects with `undefined` when it is not there. */
async function readIfThere(file: string, expected: number): Promise<Uint8Array | undefined> {
  try {
    return await readLocal(file, expected);
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") return undefined;
    throw e;
  }
}

/** Downloads the bytes of a bundle from an `http:`, `https:` or `file:` URL. */
async function download(url: string, settings: BundleSettings, entry: BundleEntry): Promise<Uint8Array> {
  const fail = (why: string): RenderError =>
    new RenderError("E_STAGE_MISSING", `the TeX bundle ${entry.name} is not available at ${url}: ${why}`);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new RenderError("E_CONFIG", `texBundleUrl gives the URL ${url} for the TeX bundle ${entry.name}, and it is not a URL`);
  }
  const tooBig = (size: number | string): RenderError =>
    new RenderError("E_INTEGRITY", `the TeX bundle ${entry.name} from ${url} is ${size} bytes, and the pin says ${entry.bytes}`);
  if (parsed.protocol === "file:") {
    let size: number;
    try {
      size = (await stat(fileURLToPath(parsed))).size;
    } catch (e) {
      throw fail(e instanceof Error ? e.message : String(e));
    }
    if (size > entry.bytes) throw tooBig(size);
    try {
      return await readLocal(fileURLToPath(parsed), entry.bytes);
    } catch (e) {
      throw fail(e instanceof Error ? e.message : String(e));
    }
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw fail(`the protocol ${parsed.protocol} is not supported`);
  try {
    const res = await fetch(parsed, { redirect: "follow", signal: timeoutSignal(settings.timeoutMs) });
    if (!res.ok) throw fail(`the server answered ${res.status}`);
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > entry.bytes) {
      await res.body?.cancel().catch(() => undefined);
      throw tooBig(length);
    }
    // Read with a byte cap: a body that has no length, or a false one, stops one chunk after the pinned size.
    const out = new Uint8Array(entry.bytes);
    let got = 0;
    const reader = res.body?.getReader();
    if (reader !== undefined) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (got + value.length > entry.bytes) {
          await reader.cancel().catch(() => undefined);
          throw tooBig(`more than ${entry.bytes}`);
        }
        out.set(value, got);
        got += value.length;
      }
    }
    return out.subarray(0, got);
  } catch (e) {
    if (e instanceof RenderError) throw e;
    throw fail(e instanceof Error ? e.message : String(e));
  }
}

/**
 * Returns the verified bytes of a bundle. The order is the cache, then the download.
 * A cached file is hashed on every load. A cached file with a wrong hash is deleted, and the load goes on to the download.
 * A download is allowed only when `allowNetwork` has `tex-bundles`. The download stops at the pinned size, and its size
 * and hash are checked in memory. Only a body that matches its pin goes to a temporary file in the cache folder, and a
 * rename then puts it in place. A wrong body rejects with `E_INTEGRITY` and writes no file. A bundle that is not cached,
 * with the download not allowed, rejects with `E_STAGE_MISSING`. Two loads of one bundle at the same time in one thread share
 * one load. A render worker is a thread of its own, so it does not share with the other workers: it asks the bundle service
 * of the parent (`serveBundles`), which loads for all workers.
 */
export function loadBundleBytes(entry: BundleEntry, settings: BundleSettings): Promise<Uint8Array> {
  const key = `${cachePath(entry, settings)}\0${entry.sha256}\0${bundleUrl(entry, settings)}`;
  const running = inFlight.get(key);
  if (running !== undefined) return running;
  const load = loadOnce(entry, settings).finally(() => inFlight.delete(key));
  inFlight.set(key, load);
  return load;
}

/** The loads that run now, by cache path, pin and URL. A load leaves the map when it ends, so a failed load is not kept. */
const inFlight = new Map<string, Promise<Uint8Array>>();

async function loadOnce(entry: BundleEntry, settings: BundleSettings): Promise<Uint8Array> {
  const target = cachePath(entry, settings);
  const cached = await readIfThere(target, entry.bytes);
  if (cached !== undefined) {
    if (cached.length === entry.bytes && sha256(cached) === entry.sha256) return cached;
    await rm(target, { force: true });
  }
  const url = bundleUrl(entry, settings);
  if (settings.allowNetwork === "none") {
    throw new RenderError(
      "E_STAGE_MISSING",
      `the TeX bundle ${entry.name} is not in the cache (${target}), and the configuration does not allow the download of ${url}. Set allowNetwork to tex-bundles, or put the file ${entry.file} in the cache folder.`,
    );
  }
  const bytes = await download(url, settings, entry);
  if (bytes.length !== entry.bytes || sha256(bytes) !== entry.sha256) {
    throw new RenderError(
      "E_INTEGRITY",
      `the TeX bundle ${entry.name} from ${url} does not match its pin (sha256 ${entry.sha256}, ${entry.bytes} bytes). The download is not kept.`,
    );
  }
  await mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    await writeFile(temp, bytes);
    await rename(temp, target);
  } catch (e) {
    await rm(temp, { force: true });
    throw e;
  }
  return bytes;
}

/** Unpacks an SCTB1 container (see `tools/tex/bundles.mjs`) to a map from the tree name to the file bytes. */
export function unpackBundle(bytes: Uint8Array): Map<string, Uint8Array> {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  if (buf.length < 8 || buf.toString("latin1", 0, 8) !== MAGIC) throw new RenderError("E_INTEGRITY", "a TeX bundle is not an SCTB1 container");
  let body: Buffer;
  try {
    body = inflateRawSync(buf.subarray(8));
  } catch (e) {
    throw new RenderError("E_INTEGRITY", `a TeX bundle does not inflate: ${e instanceof Error ? e.message : String(e)}`);
  }
  const out = new Map<string, Uint8Array>();
  let at = 4;
  const count = body.readUInt32LE(0);
  for (let i = 0; i < count; i++) {
    const nameLength = body.readUInt16LE(at);
    at += 2;
    const name = body.toString("utf8", at, at + nameLength);
    at += nameLength;
    const size = body.readUInt32LE(at);
    at += 4;
    out.set(name, new Uint8Array(body.buffer, body.byteOffset + at, size));
    at += size;
  }
  return out;
}

/**
 * A port of the global `MessageChannel`. This folder imports no worker module (a test checks it), so the type comes from the global.
 * The port has the standard event API (`addEventListener`, `start`, `close`), which Node and Bun both give.
 */
export type BundlePort = InstanceType<typeof MessagePort>;

/** Loads the checked files of one bundle. The default reads the cache or downloads, then unpacks. A test replaces it. */
export type BundleLoader = (settings: BundleSettings, name: BundleName) => Promise<ReadonlyMap<string, Uint8Array>>;

const loadBundleFiles: BundleLoader = async (settings, name) => unpackBundle(await loadBundleBytes(findBundle(name), settings));

/** The files of each bundle in this process, kept while the pinned hash, the loader and the source stay the same. A rejected load is not kept. */
const processFiles = new Map<BundleName, { sha256: string; load: BundleLoader; source: string; files: Promise<ReadonlyMap<string, Uint8Array>> }>();

/**
 * Returns the files of a bundle. The process loads, checks and unpacks each bundle once, also when many renders ask for it
 * at the same time. The files stay while the source (the bundle URL and the cache folder) stays the same. A call with
 * another source loads from that source and checks its file against the pin. A load that rejects is not kept, so a later
 * call tries again. `load` is a parameter so that tests replace it.
 */
export function texBundleFiles(
  name: BundleName,
  settings: BundleSettings,
  load: BundleLoader = loadBundleFiles,
): Promise<ReadonlyMap<string, Uint8Array>> {
  const sha256 = findBundle(name).sha256;
  const source = JSON.stringify([settings.texBundleUrl, settings.cacheDir]);
  const kept = processFiles.get(name);
  if (kept?.sha256 === sha256 && kept.load === load && kept.source === source) return kept.files;
  const files = load(settings, name);
  processFiles.set(name, { sha256, load, source, files });
  files.catch(() => {
    if (processFiles.get(name)?.files === files) processFiles.delete(name);
  });
  return files;
}

/**
 * Returns the files of the core bundle. The parent process loads, checks and unpacks the bundle once. Each render
 * worker then gets a copy of the files, so a fresh worker does not read, hash and inflate the bundle again.
 */
export function texCoreFiles(settings: BundleSettings, load: BundleLoader = loadBundleFiles): Promise<ReadonlyMap<string, Uint8Array>> {
  return texBundleFiles("core", settings, load);
}

/** The files of the bundles that a request names, by bundle name, in the order of the names. */
export type BundleFiles = Map<BundleName, ReadonlyMap<string, Uint8Array>>;

/** One request of a render worker to the service: the bundles that its source needs besides the core bundle. */
interface BundleRequest {
  id: number;
  names: readonly BundleName[];
}

/** The one answer of the service: the files, or the code and the message of the error. */
interface BundleReply {
  id?: number;
  files?: BundleFiles;
  error?: { code: RenderErrorCode; limit?: ErrorLimit; message: string };
}

/** The service of one render job: the port of the worker, and the call that ends the service. */
export interface BundleService {
  /** The port for the render worker. It moves to the worker with the job. */
  port: BundlePort;
  /** Ends the service. The parent calls it when the render is over, whatever its result. */
  close(): void;
}

/** The request of a message, or `undefined` for a message of a wrong shape. A name that is not a bundle is a wrong shape. */
function readRequest(message: unknown): BundleRequest | undefined {
  if (typeof message !== "object" || message === null) return undefined;
  const { id, names } = message as { id?: unknown; names?: unknown };
  if (typeof id !== "number" || !Array.isArray(names)) return undefined;
  const known = BUNDLES.map((b) => b.name) as string[];
  if (!names.every((n) => typeof n === "string" && known.includes(n))) return undefined;
  return { id, names: names as BundleName[] };
}

/** The error of a failed load, in the form that goes over the port. Any thrown value that is not a render error is internal. */
function replyError(id: number | undefined, err: unknown): BundleReply {
  return isRenderError(err)
    ? { id, error: { code: err.code, message: err.message, ...(err.limit === undefined ? {} : { limit: err.limit }) } }
    : { id, error: { code: "E_INTERNAL", message: `the TeX bundle service failed: ${err instanceof Error ? err.message : String(err)}` } };
}

/**
 * Opens the bundle service of one render job in the parent process. A render worker has its own copy of this module, and
 * so its own list of loads that run. The worker sends the names of the extra bundles to the service instead, and the
 * service loads each bundle once for all workers of the process (see `texBundleFiles`). A cold cache is then filled by
 * one download, and a warm cache is read, hashed and unpacked once. The worker names only a bundle of the list: the
 * folder, the URL and the time limit come from the settings of the parent. A load that fails answers with the code and the
 * message of its error. `load` and `channel` are parameters so that tests replace them.
 */
export function serveBundles(
  settings: BundleSettings,
  load: BundleLoader = loadBundleFiles,
  channel: InstanceType<typeof MessageChannel> = new MessageChannel(),
): BundleService {
  const { port1, port2 } = channel;
  const answer = async (message: unknown): Promise<BundleReply> => {
    const id = (message as { id?: unknown } | null)?.id;
    const replyId = typeof id === "number" ? id : undefined;
    // Whatever goes wrong in the parent answers the worker with an error. The worker never waits for a reply that does not come.
    try {
      const request = readRequest(message);
      if (request === undefined) throw new RenderError("E_INTERNAL", "a request of the TeX bundle service has a wrong shape");
      const loaded = await Promise.all(request.names.map((name) => texBundleFiles(name, settings, load)));
      return { id: request.id, files: new Map(request.names.map((name, i) => [name, loaded[i]!] as const)) };
    } catch (err) {
      return replyError(replyId, err);
    }
  };
  // A reply that comes after the close goes nowhere: a message to a closed port is dropped without an error.
  port1.addEventListener("message", (event: Event) => void answer((event as unknown as { data: unknown }).data).then((reply) => port1.postMessage(reply)));
  port1.start();
  return { port: port2, close: () => port1.close() };
}

let lastRequestId = 0;

/**
 * Asks the service of the parent for extra bundles. The answer holds the files of each named bundle. An error of the
 * parent keeps its code. A service that ends before it answers rejects with `E_INTERNAL`.
 */
export function requestBundles(port: BundlePort, names: readonly BundleName[]): Promise<BundleFiles> {
  lastRequestId += 1;
  const id = lastRequestId;
  return new Promise<BundleFiles>((resolve, reject) => {
    const done = (): void => {
      port.removeEventListener("message", onMessage);
      port.removeEventListener("close", onClose);
    };
    const onMessage = (event: Event): void => {
      const reply = (event as unknown as { data: BundleReply | null }).data;
      if (reply?.id !== id) return;
      done();
      if (reply.error !== undefined) {
        const code = (RENDER_ERROR_CODES as readonly string[]).includes(reply.error.code) ? reply.error.code : "E_INTERNAL";
        reject(copyError({ code, limit: reply.error.limit }, reply.error.message));
      } else if (reply.files === undefined) {
        reject(new RenderError("E_INTERNAL", "an answer of the TeX bundle service holds no files"));
      } else {
        resolve(reply.files);
      }
    };
    const onClose = (): void => {
      done();
      reject(new RenderError("E_INTERNAL", "the TeX bundle service ended before it answered"));
    };
    port.addEventListener("message", onMessage);
    port.addEventListener("close", onClose);
    port.start();
    port.postMessage({ id, names } satisfies BundleRequest);
  });
}

/** Loads the named bundles and returns the files of each, in the order of the names. A name twice loads once. */
export async function loadBundles(
  names: readonly BundleName[],
  settings: BundleSettings,
  bundles: readonly BundleEntry[] = BUNDLES,
): Promise<Map<BundleName, Map<string, Uint8Array>>> {
  const out = new Map<BundleName, Map<string, Uint8Array>>();
  for (const name of names) {
    if (out.has(name)) continue;
    out.set(name, unpackBundle(await loadBundleBytes(findBundle(name, bundles), settings)));
  }
  return out;
}
