import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createNetServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "bun:test";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY, type Registry } from "../../src/registry.ts";
import { findBundle, loadBundleBytes, texCoreFiles, unpackBundle, type BundleEntry, type BundleSettings } from "../../src/tex/bundles.ts";
import { rejectionOf } from "../support/rejections.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

/**
 * The tikz entry with a preload that does not reuse the core files of this process: another test of the same run can
 * have loaded them already.
 */
const FRESH_CORE_REGISTRY: Registry = {
  "tikz:svg": {
    ...DEFAULT_REGISTRY["tikz:svg"]!,
    preload: (settings) => texCoreFiles(settings, async (s) => unpackBundle(await loadBundleBytes(findBundle("core"), s))),
  },
};

/**
 * The download of a bundle checks the size while it reads, checks the sha256 before any file is written, and writes
 * the file under a temporary name in the cache folder before the rename. Each test starts a listener on 127.0.0.1 and
 * stops it before it ends. No request goes to another host.
 */
const body = Buffer.from("a bundle body ".repeat(500));
const entry: BundleEntry = { name: "diagrams", file: "dl.sctb", sha256: createHash("sha256").update(body).digest("hex"), bytes: body.length };
const work = mkdtempSync(path.join(tmpdir(), "scieng-bundle-dl-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));
let n = 0;

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

async function withServer(handler: Handler, fn: (base: string, cacheDir: string, hits: () => number, files: () => string[]) => Promise<void>): Promise<void> {
  let hits = 0;
  const sockets = new Set<import("node:net").Socket>();
  const server = createServer((req, res) => {
    hits += 1;
    handler(req, res);
  });
  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  n += 1;
  const cacheDir = path.join(work, `c${n}`);
  const files = (): string[] => {
    try {
      return readdirSync(path.join(cacheDir, "tex-bundles"));
    } catch {
      return [];
    }
  };
  try {
    await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, cacheDir, () => hits, files);
  } finally {
    for (const s of sockets) s.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const settings = (base: string, cacheDir: string, over: Partial<BundleSettings> = {}): BundleSettings => ({
  cacheDir,
  texBundleUrl: base,
  allowNetwork: "tex-bundles",
  timeoutMs: 5000,
  ...over,
});

/** Sends `total` bytes in chunks of 64 KiB, and records the bytes that the client took before it stopped. */
function flood(total: number, length: number | undefined, sent: { bytes: number }): Handler {
  return (_req, res) => {
    res.writeHead(200, length === undefined ? {} : { "content-length": String(length) });
    const chunk = Buffer.alloc(65536, 0x41);
    const pump = (): void => {
      while (sent.bytes < total) {
        sent.bytes += chunk.length;
        if (!res.write(chunk)) {
          res.once("drain", pump);
          return;
        }
      }
      res.end();
    };
    res.on("close", () => undefined);
    pump();
  };
}

describe("the download of a bundle", () => {
  test("a good body loads, and the cache holds only the final file", async () => {
    await withServer((_q, r) => r.end(body), async (base, cacheDir, hits, files) => {
      const bytes = await loadBundleBytes(entry, settings(base, cacheDir));
      expect(Buffer.from(bytes).equals(body)).toBe(true);
      expect(files()).toEqual([entry.file]);
      expect(hits()).toBe(1);
    });
  });

  test("an honest length over the pin rejects with E_INTEGRITY before the body, and no file is written", async () => {
    const sent = { bytes: 0 };
    await withServer(flood(64 << 20, 64 << 20, sent), async (base, cacheDir, _h, files) => {
      const err = await rejectionOf(loadBundleBytes(entry, settings(base, cacheDir)));
      expect(err.code).toBe("E_INTEGRITY");
      // The declared length rejects before the body: the message gives that length.
      expect(err.message).toContain(`is ${64 << 20} bytes`);
      expect(files()).toEqual([]);
    });
  });

  test("a file: URL of a file over the pin rejects with its size before a read", async () => {
    n += 1;
    const dir = path.join(work, `f${n}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, entry.file), Buffer.alloc(entry.bytes + 1));
    const err = await rejectionOf(loadBundleBytes(entry, settings(pathToFileURL(dir).href + "/", path.join(work, `c${n}`))));
    expect(err.code).toBe("E_INTEGRITY");
    expect(err.message).toContain(`is ${entry.bytes + 1} bytes`);
  });

  test("a missing length with a body over the pin stops at the cap, and no file is written at any time", async () => {
    const sent = { bytes: 0 };
    let seen = 0;
    await withServer(flood(256 << 20, undefined, sent), async (base, cacheDir, _h, files) => {
      const poll = setInterval(() => (seen = Math.max(seen, files().length)), 5);
      const err = await rejectionOf(loadBundleBytes(entry, settings(base, cacheDir)));
      clearInterval(poll);
      expect(err.code).toBe("E_INTEGRITY");
      expect(files()).toEqual([]);
      expect(seen).toBe(0);
    });
    // The client stops reading at the cap; the socket buffers hold far less than the whole body.
    expect(sent.bytes).toBeLessThan(64 << 20);
  });

  test("a false length equal to the pin with a different, longer body rejects, and no file is written", async () => {
    // The raw socket sends a length that does not match the body that follows it.
    const server = createNetServer((socket) => {
      socket.on("error", () => undefined);
      socket.once("data", () => {
        socket.write(`HTTP/1.1 200 OK\r\ncontent-length: ${entry.bytes}\r\nconnection: close\r\n\r\n`);
        socket.end(Buffer.alloc(4 << 20, 0x42));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    n += 1;
    const cacheDir = path.join(work, `c${n}`);
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      expect((await rejectionOf(loadBundleBytes(entry, settings(base, cacheDir)))).code).toBe("E_INTEGRITY");
      expect(() => readdirSync(path.join(cacheDir, "tex-bundles"))).toThrow();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test("a body of the right size with a wrong hash rejects with E_INTEGRITY, and no file is written", async () => {
    const wrong = Buffer.from(body);
    wrong[0] = 0x5a;
    await withServer((_q, r) => r.end(wrong), async (base, cacheDir, _h, files) => {
      expect((await rejectionOf(loadBundleBytes(entry, settings(base, cacheDir)))).code).toBe("E_INTEGRITY");
      expect(files()).toEqual([]);
    });
  });

  test("a short body rejects with E_INTEGRITY", async () => {
    await withServer((_q, r) => r.end(body.subarray(0, 10)), async (base, cacheDir, _h, files) => {
      expect((await rejectionOf(loadBundleBytes(entry, settings(base, cacheDir)))).code).toBe("E_INTEGRITY");
      expect(files()).toEqual([]);
    });
  });

  test("a slow drip ends at the time limit with E_STAGE_MISSING, and no file is written", async () => {
    await withServer(
      (_q, res) => {
        res.writeHead(200);
        const t = setInterval(() => res.write("x"), 100);
        res.on("close", () => clearInterval(t));
      },
      async (base, cacheDir, _h, files) => {
        const t0 = performance.now();
        const err = await rejectionOf(loadBundleBytes(entry, settings(base, cacheDir, { timeoutMs: 1000 })));
        expect(err.code).toBe("E_STAGE_MISSING");
        expect(performance.now() - t0).toBeLessThan(4000);
        expect(files()).toEqual([]);
      },
    );
  });

  test("a redirect to another host is followed, and the pin still decides", async () => {
    await withServer((_q, r) => r.end(body), async (target) => {
      const other = target.replace("127.0.0.1", "localhost");
      await withServer(
        (_q, r) => {
          r.writeHead(302, { location: `${other}${entry.file}` });
          r.end();
        },
        async (base, cacheDir, hits) => {
          const bytes = await loadBundleBytes(entry, settings(base, cacheDir));
          expect(Buffer.from(bytes).equals(body)).toBe(true);
          expect(hits()).toBe(1);
        },
      );
    });
  });

  test("a redirect to a file: URL is refused", async () => {
    await withServer(
      (_q, r) => {
        r.writeHead(302, { location: "file:///etc/hosts" });
        r.end();
      },
      async (base, cacheDir, _h, files) => {
        expect((await rejectionOf(loadBundleBytes(entry, settings(base, cacheDir)))).code).toBe("E_STAGE_MISSING");
        expect(files()).toEqual([]);
      },
    );
  });

  test("a render against a server that never answers ends at timeoutMs, not at two times timeoutMs", async () => {
    await withServer(
      () => undefined,
      async (base, cacheDir) => {
        const t0 = performance.now();
        const err = await rejectionOf(
          renderWithRegistry(
            { type: "tikz", format: "svg", source: "\\begin{tikzpicture}\\end{tikzpicture}" },
            { cacheDir, texBundleUrl: base, allowNetwork: "tex-bundles", timeoutMs: 3000 },
            FRESH_CORE_REGISTRY,
            ISOLATED_CONFIG_DEPS,
          ),
        );
        expect(err.code).toBe("E_TIMEOUT");
        expect(performance.now() - t0).toBeLessThan(4500);
      },
    );
  }, 20000);

  test("two loads at the same time send one request", async () => {
    await withServer(
      (_q, r) => setTimeout(() => r.end(body), 200),
      async (base, cacheDir, hits) => {
        const s = settings(base, cacheDir);
        const [a, b] = await Promise.all([loadBundleBytes(entry, s), loadBundleBytes(entry, s)]);
        expect(Buffer.from(a).equals(body) && Buffer.from(b).equals(body)).toBe(true);
        expect(hits()).toBe(1);
      },
    );
  });

  test("a failed load is not kept: the next load asks again", async () => {
    let first = true;
    await withServer(
      (_q, r) => {
        r.end(first ? body.subarray(0, 5) : body);
        first = false;
      },
      async (base, cacheDir, hits) => {
        const s = settings(base, cacheDir);
        await rejectionOf(loadBundleBytes(entry, s));
        await loadBundleBytes(entry, s);
        expect(hits()).toBe(2);
        expect(statSync(path.join(cacheDir, "tex-bundles", entry.file)).size).toBe(body.length);
      },
    );
  });
});
