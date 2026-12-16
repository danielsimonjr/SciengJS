import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createSocket, type Socket as UdpSocket } from "node:dgram";
import { existsSync } from "node:fs";
import { connect, createServer, type Server, type Socket } from "node:net";
import { networkInterfaces } from "node:os";
import { render } from "../../src/index.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`browser egress tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

/**
 * The listeners of this file: one TCP port and one UDP port on every IPv4 address of the host. The test starts them and
 * stops them. Each route of the table below aims at them, first at 127.0.0.1 and then at an address of a network interface
 * that is not loopback. That address leaves the loopback rules of the browser, but the datagram stays on this host.
 * Invariant: no route sends one byte or opens one connection to either address.
 */
let tcp: Server;
let udp: UdpSocket;
let tcpPort = 0;
let udpPort = 0;
const tcpHits: string[] = [];
const udpHits: number[] = [];

/**
 * The first IPv4 address of a network interface that is not loopback, or undefined when the host has none (the network
 * namespace of the Linux gate has only loopback, and there the 127.0.0.1 routes are the whole proof).
 */
const OUTSIDE_ADDRESS = Object.values(networkInterfaces())
  .flat()
  .find((entry) => entry !== undefined && entry.family === "IPv4" && !entry.internal)?.address;

/** The time that the test waits after a render for a datagram or a connection that is still on its way. */
const SETTLE_MS = 750;

beforeAll(async () => {
  tcp = createServer((socket: Socket) => {
    tcpHits.push(`${socket.remoteAddress}:${socket.remotePort}`);
    socket.on("error", () => {});
    socket.destroy();
  });
  await new Promise<void>((resolve) => tcp.listen(0, "0.0.0.0", resolve));
  tcpPort = (tcp.address() as { port: number }).port;
  udp = createSocket("udp4");
  udp.on("message", (msg) => udpHits.push(msg.length));
  await new Promise<void>((resolve) => udp.bind(0, "0.0.0.0", resolve));
  udpPort = udp.address().port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => tcp.close(() => resolve()));
  await new Promise<void>((resolve) => udp.close(() => resolve()));
});

/** One egress route: a page body that uses the route against the listeners. `T` is the TCP port and `U` the UDP port. */
const ROUTES: Record<string, (t: number, u: number) => string> = {
  "http subresource": (t) => `<img src="http://127.0.0.1:${t}/img"><script src="http://127.0.0.1:${t}/s.js"></script>`,
  "https fetch": (t) => `<script>fetch("https://127.0.0.1:${t}/f").catch(()=>{})</script>`,
  "WebSocket": (t) => `<script>try{new WebSocket("ws://127.0.0.1:${t}/w")}catch(e){}try{new WebSocket("wss://127.0.0.1:${t}/w")}catch(e){}</script>`,
  "WebRTC STUN and TURN over UDP": (_t, u) =>
    `<script>try{const pc=new RTCPeerConnection({iceServers:[{urls:"stun:127.0.0.1:${u}"},{urls:"turn:127.0.0.1:${u}?transport=udp",username:"a",credential:"b"}]});pc.createDataChannel("d");pc.createOffer().then(o=>pc.setLocalDescription(o))}catch(e){}</script>`,
  "WebRTC TURN over TCP": (t) =>
    `<script>try{const pc=new RTCPeerConnection({iceServers:[{urls:"turn:127.0.0.1:${t}?transport=tcp",username:"a",credential:"b"}]});pc.createDataChannel("d");pc.createOffer().then(o=>pc.setLocalDescription(o))}catch(e){}</script>`,
  "WebRTC from a fresh iframe window": (t, u) =>
    `<script>try{const f=document.createElement("iframe");document.body.appendChild(f);const P=f.contentWindow.RTCPeerConnection;const pc=new P({iceServers:[{urls:"stun:127.0.0.1:${u}"},{urls:"turn:127.0.0.1:${t}?transport=tcp",username:"a",credential:"b"}]});pc.createDataChannel("d");pc.createOffer().then(o=>pc.setLocalDescription(o))}catch(e){}</script>`,
  "WebTransport over QUIC": (_t, u) => `<script>try{new WebTransport("https://127.0.0.1:${u}/wt").ready.catch(()=>{})}catch(e){}</script>`,
  "DNS prefetch, preconnect, preload and prefetch": (t) =>
    `<link rel="dns-prefetch" href="http://127.0.0.1:${t}"><link rel="preconnect" href="http://127.0.0.1:${t}"><link rel="preload" as="image" href="http://127.0.0.1:${t}/pl"><link rel="prefetch" href="http://127.0.0.1:${t}/pf">`,
  "beacon and keepalive fetch, also at unload": (t) =>
    `<script>navigator.sendBeacon("http://127.0.0.1:${t}/b","x");fetch("http://127.0.0.1:${t}/k",{method:"POST",body:"x",keepalive:true}).catch(()=>{});addEventListener("pagehide",()=>{navigator.sendBeacon("http://127.0.0.1:${t}/b2","x")})</script>`,
  "service worker and shared worker": (t) =>
    `<script>try{navigator.serviceWorker&&navigator.serviceWorker.register("http://127.0.0.1:${t}/sw.js").catch(()=>{})}catch(e){}try{const b=new Blob(['fetch("http://127.0.0.1:${t}/shw").catch(()=>{})'],{type:"text/javascript"});new SharedWorker(URL.createObjectURL(b))}catch(e){}</script>`,
  "dedicated worker from http and from a blob": (t) =>
    `<script>try{new Worker("http://127.0.0.1:${t}/w.js")}catch(e){}try{const b=new Blob(['fetch("http://127.0.0.1:${t}/bw").catch(()=>{})'],{type:"text/javascript"});new Worker(URL.createObjectURL(b))}catch(e){}</script>`,
  "EventSource": (t) => `<script>try{new EventSource("http://127.0.0.1:${t}/es")}catch(e){}</script>`,
  "a ping": (t) => `<a id="a" href="#x" ping="http://127.0.0.1:${t}/ping">a</a><script>document.getElementById("a").click()</script>`,
  "CSS and font loads": (t) =>
    `<style>@font-face{font-family:x;src:url(http://127.0.0.1:${t}/f.woff)}body{font-family:x;background:url(http://127.0.0.1:${t}/bg.png)}@import url(http://127.0.0.1:${t}/i.css);</style><link rel="stylesheet" href="http://127.0.0.1:${t}/l.css">`,
  "prerender and speculation rules": (t) =>
    `<link rel="prerender" href="http://127.0.0.1:${t}/pr"><script type="speculationrules">{"prerender":[{"source":"list","urls":["http://127.0.0.1:${t}/sr"]}],"prefetch":[{"source":"list","urls":["http://127.0.0.1:${t}/sp"]}]}</script>`,
  "XMLHttpRequest, async and sync": (t) =>
    `<script>try{const x=new XMLHttpRequest();x.open("GET","http://127.0.0.1:${t}/xa");x.send()}catch(e){}try{const y=new XMLHttpRequest();y.open("POST","http://127.0.0.1:${t}/xs",false);y.send("x")}catch(e){}</script>`,
  "a pop-up window and a form to a new window": (t) =>
    `<form id="f" method="post" target="_blank" action="http://127.0.0.1:${t}/form"><input name="a" value="b"></form><script>try{window.open("http://127.0.0.1:${t}/pop")}catch(e){}try{window.open("http://127.0.0.1:${t}/pop2","w","popup")}catch(e){}try{document.getElementById("f").submit()}catch(e){}</script>`,
  "an http frame, an object and an embed": (t) =>
    `<iframe src="http://127.0.0.1:${t}/frame"></iframe><iframe srcdoc="&lt;img src=&quot;http://127.0.0.1:${t}/inner&quot;&gt;"></iframe><object data="http://127.0.0.1:${t}/obj"></object><embed src="http://127.0.0.1:${t}/emb">`,
  "FTP and other schemes": (t) =>
    `<img src="ftp://127.0.0.1:${t}/x"><iframe src="ftp://127.0.0.1:${t}/y"></iframe><img src="gopher://127.0.0.1:${t}/z">`,
};

describe.skipIf(!haveBrowser)("browser stage egress: no byte leaves the stage on any route", () => {
  test.skipIf(OUTSIDE_ADDRESS === undefined)("the listeners count what reaches them at the address that is not loopback", async () => {
    udpHits.length = 0;
    tcpHits.length = 0;
    const probe = createSocket("udp4");
    await new Promise<void>((resolve, reject) => probe.send(Buffer.from("x"), udpPort, OUTSIDE_ADDRESS!, (err) => (err ? reject(err) : resolve())));
    probe.close();
    await new Promise<void>((resolve, reject) => {
      const s = connect(tcpPort, OUTSIDE_ADDRESS!, () => {
        s.destroy();
        resolve();
      });
      s.on("error", reject);
    });
    await new Promise((r) => setTimeout(r, SETTLE_MS));
    expect({ datagrams: udpHits.length, connections: tcpHits.length }).toEqual({ datagrams: 1, connections: 1 });
    udpHits.length = 0;
    tcpHits.length = 0;
  });

  test("the listeners count what reaches them", async () => {
    // Positive control: the UDP and TCP counters see a datagram and a connection that this test sends itself.
    const probe = createSocket("udp4");
    await new Promise<void>((resolve, reject) => probe.send(Buffer.from("x"), udpPort, "127.0.0.1", (err) => (err ? reject(err) : resolve())));
    probe.close();

    await new Promise<void>((resolve) => {
      const s = connect(tcpPort, "127.0.0.1", () => {
        s.destroy();
        resolve();
      });
      s.on("error", () => resolve());
    });
    await new Promise((r) => setTimeout(r, 200));
    expect(udpHits.length).toBe(1);
    expect(tcpHits.length).toBe(1);
    udpHits.length = 0;
    tcpHits.length = 0;
  });

  for (const [route, page] of Object.entries(ROUTES)) {
    test(`route: ${route}`, async () => {
      udpHits.length = 0;
      tcpHits.length = 0;
      const source = `<!DOCTYPE html><html><body><p>x</p>${page(tcpPort, udpPort)}</body></html>`;
      const result = await render({ type: "html", format: "png", source, options: { width: 200, height: 100 } }, { browser: browserPath });
      expect(result.mime).toBe("image/png");
      await new Promise((r) => setTimeout(r, SETTLE_MS));
      expect({ route, datagrams: udpHits.length, connections: tcpHits.length }).toEqual({ route, datagrams: 0, connections: 0 });
    }, 60000);

    test.skipIf(OUTSIDE_ADDRESS === undefined)(`route to an address that is not loopback: ${route}`, async () => {
      udpHits.length = 0;
      tcpHits.length = 0;
      const source = `<!DOCTYPE html><html><body><p>x</p>${page(tcpPort, udpPort).replaceAll("127.0.0.1", OUTSIDE_ADDRESS!)}</body></html>`;
      const result = await render({ type: "html", format: "png", source, options: { width: 200, height: 100 } }, { browser: browserPath });
      expect(result.mime).toBe("image/png");
      await new Promise((r) => setTimeout(r, SETTLE_MS));
      expect({ route, datagrams: udpHits.length, connections: tcpHits.length }).toEqual({ route, datagrams: 0, connections: 0 });
    }, 60000);
  }
});

describe.skipIf(!haveBrowser)("browser stage egress: the second layer removes the WebRTC interfaces", () => {
  test("a page and a fresh iframe window see no RTCPeerConnection", async () => {
    const source =
      '<p id="o"></p><script>const f=document.createElement("iframe");document.body.appendChild(f);' +
      'document.getElementById("o").textContent=["main="+typeof RTCPeerConnection,"legacy="+typeof webkitRTCPeerConnection,' +
      '"channel="+typeof RTCDataChannel,"frame="+typeof f.contentWindow.RTCPeerConnection].join(" ")</script>';
    const result = await render({ type: "html", format: "md", source, options: { browser: true } }, { browser: browserPath });
    const text = new TextDecoder().decode(result.bytes);
    expect(text).toContain("main=undefined legacy=undefined channel=undefined");
    expect(text).toContain("frame=undefined");
  }, 60000);
});
