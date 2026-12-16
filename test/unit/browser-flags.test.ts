import { expect, test } from "bun:test";
import { forcedBrowserFlags } from "../../src/browser/flags.ts";

test("the forced flags route every connection through the refusing proxy and stop DNS", () => {
  const flags = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345 });
  expect(flags).toContain("--proxy-server=http://127.0.0.1:12345");
  expect(flags).toContain("--proxy-bypass-list=<-loopback>");
  expect(flags).toContain("--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1");
  expect(flags).toContain("--webrtc-ip-handling-policy=disable_non_proxied_udp");
  expect(flags).toContain("--force-webrtc-ip-handling-policy=disable_non_proxied_udp");
  expect(flags).toContain("--disable-quic");
});

test("the flags start a headless browser on the given profile and never disable the sandbox", () => {
  const flags = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345 });
  expect(flags).toContain("--headless=new");
  expect(flags).toContain("--user-data-dir=C:/tmp/profile");
  expect(flags).toContain("--remote-debugging-port=0");
  expect(flags.some((f) => f.includes(["no", "sandbox"].join("-")))).toBe(false);
});

test("the flags stop the requests that the browser makes by itself", () => {
  const flags = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345 });
  for (const flag of [
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--no-pings",
    "--disable-component-extensions-with-background-pages",
    "--disable-dev-shm-usage",
  ]) {
    expect(flags).toContain(flag);
  }
});

test("the flags stop the crash handler and each extension", () => {
  // A crash handler is a second process that can stay after the browser, and it can send a report.
  const flags = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345 });
  for (const flag of ["--disable-breakpad", "--disable-crash-reporter", "--disable-extensions", "--no-first-run", "--no-default-browser-check", "--do-not-de-elevate"]) {
    expect(flags).toContain(flag);
  }
});

test("each flag is in the list one time", () => {
  const flags = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345 });
  expect(new Set(flags).size).toBe(flags.length);
});

test("the software WebGL flags are in the list only for a viewer page", () => {
  const GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
  const plain = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345 });
  const off = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345, softwareGl: false });
  const on = forcedBrowserFlags({ profileDir: "C:/tmp/profile", proxyPort: 12345, softwareGl: true });
  for (const flag of GL) {
    expect(plain).not.toContain(flag);
    expect(off).not.toContain(flag);
    expect(on).toContain(flag);
  }
  expect(plain.some((f) => /swiftshader|use-gl|use-angle|ignore-gpu/i.test(f))).toBe(false);
  expect(on.filter((f) => !GL.includes(f))).toEqual(plain);
});

