// Invariant I5 of the design: the image fetcher refuses each address that is not public, from one table, on the
// address that the connection uses, for each hop; the lookup is inside the time limit of the download; and the
// images of a page download with a bounded concurrency, so one stalled host costs one image its own limit.
// The tests use a fake resolver and a loopback listener only. No request goes to an outside host.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { BLOCKED_IPV4, BLOCKED_IPV6, isBlockedAddress } from "../../src/html/address.ts";
import { createImageFetcher, type LookupAll } from "../../src/html/fetch-image.ts";
import { convertPage, IMAGE_CONCURRENCY, inPool } from "../../src/html/md.ts";

describe("the table of blocked addresses", () => {
  // The 21 addresses of the review that the old check took as public, and other members of the IANA registries.
  const blocked = [
    "100.64.0.1", "100.127.255.255", "192.0.0.1", "192.0.2.1", "198.18.0.1", "198.19.255.255", "198.51.100.1",
    "203.0.113.1", "224.0.0.1", "239.255.255.255", "240.0.0.1", "255.255.255.255", "192.88.99.1", "0.1.2.3",
    "::127.0.0.1", "::8.8.8.8", "64:ff9b::7f00:1", "64:ff9b::a9fe:a9fe", "64:ff9b::808:808", "64:ff9b:1::1",
    "fec0::1", "2001:db8::1", "2002:7f00:1::1", "2002:a9fe:a9fe::1", "2002:a00:1::", "ff02::1", "2001::1",
    "2001:0:4136:e378:8000:63bf:3fff:fdd2", "100::1", "3fff::1", "::ffff:100.64.0.1", "::ffff:7f00:1",
    "fe80::1%eth0", "2002:6440:808:808::", "2001:2::1", "[fd00::1]", "not an address", "", "1.2.3", "::ffff:0:7f00:1",
  ];
  const publicAddresses = [
    "8.8.8.8", "1.1.1.1", "93.184.216.34", "100.63.255.255", "100.128.0.0", "198.17.255.255", "198.20.0.0",
    "223.255.255.255", "2606:4700:4700::1111", "2a00:1450::1", "2002:808:808::1", "::ffff:8.8.8.8", "[2606:4700::1]",
  ];
  for (const a of blocked) test(`${JSON.stringify(a)} is blocked`, () => expect(isBlockedAddress(a)).toBe(true));
  for (const a of publicAddresses) test(`${a} is public`, () => expect(isBlockedAddress(a)).toBe(false));

  test("each range blocks its first and its last address, and the address after the last one is outside it", () => {
    for (const r of BLOCKED_IPV4) {
      const first = r.prefix.split(".").reduce((acc, p) => acc * 256 + Number(p), 0);
      const last = first + 2 ** (32 - r.bits) - 1;
      const text = (n: number): string => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join(".");
      expect(isBlockedAddress(text(first))).toBe(true);
      expect(isBlockedAddress(text(last))).toBe(true);
    }
    expect(BLOCKED_IPV4.length).toBe(18);
    expect(BLOCKED_IPV6.length).toBe(13);
    // Neighbours of the edges of the ranges that the review named.
    for (const a of ["100.63.255.255", "100.128.0.0", "198.17.255.255", "198.20.0.0", "172.15.255.255", "172.32.0.0", "223.255.255.255"]) {
      expect(isBlockedAddress(a)).toBe(false);
    }
  });
});

const routes: Record<string, (res: import("node:http").ServerResponse) => void> = {};
let server: Server;
let port = 0;
let hits = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    hits += 1;
    const route = routes[req.url ?? ""];
    if (route === undefined) {
      res.statusCode = 404;
      res.end();
      return;
    }
    route(res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const png = (res: import("node:http").ServerResponse): void => {
  res.setHeader("content-type", "image/png");
  res.end(new Uint8Array([1]));
};

// A regression of a check below must not send a request to an outside host. So each blocked answer comes with a
// loopback answer first: a fetcher that skips the check connects to the local listener, gets 404, and fails the
// assertion on the message. No test names an outside address as a connection target.
describe("the fetcher on each hop", () => {
  const twoAnswers = (blocked: string, family: number): LookupAll => async () => [{ address: "127.0.0.1", family: 4 }, { address: blocked, family }];
  for (const [blocked, family] of [["100.64.0.1", 4], ["198.18.0.1", 4], ["64:ff9b::a9fe:a9fe", 6], ["2002:a9fe:a9fe::1", 6], ["::ffff:100.64.0.1", 6]] as const) {
    test(`a redirect to a host that resolves to ${blocked} is refused with no request to it`, async () => {
      routes["/hop"] = (res) => {
        res.statusCode = 302;
        res.setHeader("location", `http://blocked.test:${port}/x.png`);
        res.end();
      };
      const lookup: LookupAll = async (host) => (host === "blocked.test" ? twoAnswers(blocked, family)(host) : [{ address: "127.0.0.1", family: 4 }]);
      const f = createImageFetcher({ lookup, timeoutMs: 5000, maxBytes: 100, allowLoopback: true });
      const before = hits;
      await expect(f(`http://img.test:${port}/hop`)).rejects.toThrow(`resolves to the private address ${blocked}`);
      expect(hits).toBe(before + 1);
    });
  }

  test("a redirect to a blocked IP address is refused with no request to it, because a connection to an IP address makes no lookup", async () => {
    routes["/hop-literal"] = (res) => {
      res.statusCode = 302;
      res.setHeader("location", `http://[::ffff:127.0.0.1]:${port}/x.png`);
      res.end();
    };
    const f = createImageFetcher({ lookup: async () => [{ address: "127.0.0.1", family: 4 }], timeoutMs: 5000, maxBytes: 100, allowLoopback: true });
    const before = hits;
    await expect(f(`http://img.test:${port}/hop-literal`)).rejects.toThrow("is a private address");
    expect(hits).toBe(before + 1);
  });
});

describe("the time limit covers the lookup", () => {
  test("a lookup that never answers rejects with the time limit of the download", async () => {
    let settled = false;
    const f = createImageFetcher({ lookup: () => new Promise(() => {}), timeoutMs: 200, maxBytes: 100 });
    const err = await f("http://hang.test/a.png").catch((e: unknown) => e).finally(() => { settled = true; });
    expect(settled).toBe(true);
    expect(String((err as Error).message)).toMatch(/in time/);
  }, 10000);

  test("a page with 20 stalled hosts and one good image finishes with 20 warnings and the good image", async () => {
    routes["/good.png"] = png;
    const lookup: LookupAll = (host) => (host === "good.test" ? Promise.resolve([{ address: "127.0.0.1", family: 4 }]) : new Promise(() => {}));
    const fetchImage = createImageFetcher({ lookup, timeoutMs: 150, maxBytes: 100, allowLoopback: true });
    const stalled = Array.from({ length: 20 }, (_, i) => `<img src="http://hang${i}.test/a.png">`).join("");
    const page = await convertPage(`${stalled}<img src="http://good.test:${port}/good.png">`, { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage });
    expect(page.warnings.length).toBe(20);
    for (const w of page.warnings) expect(w).toMatch(/not downloaded: the download did not finish in time/);
    expect(page.assets.map((a) => a.name)).toEqual(["image-1.png"]);
  }, 20000);
});

describe("the concurrency of the downloads of one page", () => {
  test("at most IMAGE_CONCURRENCY downloads run at the same time, the asset names keep the document order, and a failure is a warning", async () => {
    let running = 0;
    let peak = 0;
    const order: string[] = [];
    const fetchImage = async (url: string): Promise<{ bytes: Uint8Array; mime: string }> => {
      running += 1;
      peak = Math.max(peak, running);
      order.push(url);
      await new Promise<void>((resolve) => queueMicrotask(resolve));
      await Promise.resolve();
      running -= 1;
      if (url.includes("bad")) throw new Error("HTTP 404");
      return { bytes: new Uint8Array([url.length]), mime: url.endsWith(".gif") ? "image/gif" : "image/png" };
    };
    const urls = ["a.png", "bad.png", "c.gif", "d.png", "e.png", "f.png", "g.png", "h.gif", "i.png", "j.png"].map((n) => `http://x.test/${n}`);
    const page = await convertPage(urls.map((u) => `<img src="${u}">`).join(""), { downloadImages: true, allowNetwork: "tex-bundles,images", fetchImage });
    expect(IMAGE_CONCURRENCY).toBe(4);
    expect(peak).toBe(IMAGE_CONCURRENCY);
    expect(order).toEqual(urls);
    expect(page.warnings).toEqual(["the image http://x.test/bad.png is not downloaded: HTTP 404"]);
    expect(page.assets.map((a) => a.name)).toEqual(["image-1.png", "image-2.gif", "image-3.png", "image-4.png", "image-5.png", "image-6.png", "image-7.gif", "image-8.png", "image-9.png"]);
    expect(page.markdown).toContain("image-2.gif");
    expect(page.markdown).toContain("http\\://x.test/bad.png");
  });

  test("the pool runs each item once, and runs no task for an empty list", async () => {
    const seen: number[] = [];
    await inPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => { seen.push(n); });
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    let calls = 0;
    await inPool([], 3, async () => { calls += 1; });
    expect(calls).toBe(0);
  });
});
