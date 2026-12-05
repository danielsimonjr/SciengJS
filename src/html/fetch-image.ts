/** The remote image download of html to md: manual redirects, an address check on each hop, a time limit and a size limit. */
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import type { FetchedImage, FetchImage } from "./images.ts";
import { timeoutSignal } from "../timer.ts";
import { isBlockedAddress } from "./address.ts";

/** Resolves a host name to all of its addresses, as `dns.promises.lookup(host, { all: true })` does. */
export type LookupAll = (host: string) => Promise<readonly { address: string; family: number }[]>;

/** The inputs of one image fetcher. The engine passes the DNS resolver; a test passes a double. */
export interface ImageFetcherOptions {
  readonly lookup: LookupAll;
  /** The time limit of one download over all its redirects, in milliseconds. */
  readonly timeoutMs: number;
  /** The size limit of the body, in bytes. */
  readonly maxBytes: number;
  /** Allows 127/8 and ::1. Only a test against a local server sets it. The default refuses loopback. */
  readonly allowLoopback?: boolean;
}

/** The most redirects that one download follows. */
const MAX_REDIRECTS = 3;
const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

/** True when the address may be connected to. */
function permitted(address: string, allowLoopback: boolean): boolean {
  if (allowLoopback && (/^127\./.test(address) || address === "::1")) return true;
  return !isBlockedAddress(address);
}

/**
 * Checks the scheme and the host before the request. An IP address is checked here, because a connection to an IP
 * address makes no lookup. A host name is checked only by the lookup of the connection, so the address that the
 * connection uses is the address that passed the check, and no second lookup can give another answer.
 */
function checkTarget(url: URL, allowLoopback: boolean): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`only http and https images are fetched, not ${url.protocol}`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) {
    throw new Error(`the host ${host} is a private address`);
  }
  if (isIP(host) !== 0 && !permitted(host, allowLoopback)) throw new Error(`the host ${host} is a private address`);
}

/** A promise that rejects when the signal aborts. It never resolves. */
function aborted(signal: AbortSignal): Promise<never> {
  return new Promise<never>((_, reject) => {
    const fail = (): void => reject(new Error("the lookup did not finish in time"));
    if (signal.aborted) fail();
    else signal.addEventListener("abort", fail, { once: true });
  });
}

/**
 * The lookup of the connection. It resolves all addresses of the host inside the time limit of the download, and
 * refuses the connection when one of them is blocked. The connection then uses an address that passed the check.
 * Node does not stop a pending lookup when the signal of the request aborts, so the lookup races the signal itself.
 */
function checkedLookup(resolve: LookupAll, allowLoopback: boolean, signal: AbortSignal): LookupFunction {
  return (hostname, options, callback) => {
    Promise.race([resolve(hostname), aborted(signal)]).then(
      (all) => {
        if (all.length === 0) throw new Error(`the host ${hostname} has no address`);
        const bad = all.find((a) => !permitted(a.address, allowLoopback));
        if (bad !== undefined) throw new Error(`the host ${hostname} resolves to the private address ${bad.address}`);
        const wanted = all.filter((a) => !options.family || a.family === options.family);
        const usable = wanted.length > 0 ? wanted : all;
        if (options.all) {
          callback(null, usable.map((a) => ({ address: a.address, family: a.family })));
        } else {
          callback(null, usable[0]!.address, usable[0]!.family);
        }
      },
    ).catch((err: unknown) => callback(err as NodeJS.ErrnoException, "", 0));
  };
}

/** Sends one GET request on a new connection, so each connection passes the lookup check, and gives the response head. */
function get(url: URL, lookup: LookupFunction, signal: AbortSignal): Promise<IncomingMessage> {
  const send = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = send(url, { method: "GET", lookup, signal, agent: false, headers: { accept: "image/*" } }, resolve);
    req.on("error", reject);
    req.end();
  });
}

/** Reads the body as a stream and stops when it passes the size limit. */
async function readCapped(reply: IncomingMessage, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(reply.headers["content-length"] ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    reply.destroy();
    throw new Error(`the image is ${declared} bytes, over the limit of ${maxBytes}`);
  }
  const parts: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of reply) {
    const part = chunk as Uint8Array;
    total += part.byteLength;
    if (total > maxBytes) {
      reply.destroy();
      throw new Error(`the image is over the limit of ${maxBytes} bytes`);
    }
    parts.push(part);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

/**
 * Makes the fetcher of remote images. Each hop of a redirect passes the scheme check, and its connection passes the
 * address check: the connection uses only an address that the check accepted. The fetcher follows at most three
 * redirects. The reply must be an image/* type inside the size limit and the time limit.
 */
export function createImageFetcher(opts: ImageFetcherOptions): FetchImage {
  const allowLoopback = opts.allowLoopback === true;
  return async (raw: string): Promise<FetchedImage> => {
    const signal = timeoutSignal(opts.timeoutMs);
    try {
      return await download(raw, opts, allowLoopback, signal);
    } catch (err) {
      // Each step that the time limit stops (the lookup, the connection, the reply, the body) gives one message.
      if (signal.aborted) throw new Error(`the download did not finish in time (${opts.timeoutMs} ms)`);
      throw err;
    }
  };
}

/** One download with its redirects, under the signal of its time limit. */
async function download(raw: string, opts: ImageFetcherOptions, allowLoopback: boolean, signal: AbortSignal): Promise<FetchedImage> {
  const lookup = checkedLookup(opts.lookup, allowLoopback, signal);
  let url = new URL(raw);
  for (let hop = 0; ; hop += 1) {
    checkTarget(url, allowLoopback);
    const reply = await get(url, lookup, signal);
    const status = reply.statusCode ?? 0;
    if (REDIRECT_STATUS.has(status)) {
      reply.destroy();
      const location = reply.headers.location;
      if (location === undefined) throw new Error(`HTTP ${status} with no location`);
      if (hop >= MAX_REDIRECTS) throw new Error(`more than ${MAX_REDIRECTS} redirects`);
      url = new URL(location, url);
      continue;
    }
    if (status < 200 || status > 299) {
      reply.destroy();
      throw new Error(`HTTP ${status}`);
    }
    const mime = (reply.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
    if (!mime.startsWith("image/")) {
      reply.destroy();
      throw new Error(`the reply is ${mime === "" ? "of no type" : mime}, not an image`);
    }
    return { bytes: await readCapped(reply, opts.maxBytes), mime };
  }
}
