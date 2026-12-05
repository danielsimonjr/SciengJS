/**
 * The one table of the addresses that the image fetcher refuses. It holds the IANA special-purpose ranges of IPv4 and
 * IPv6 and the other ranges that are not public. An IPv6 form that carries an IPv4 address (IPv4-mapped and 6to4) is
 * checked again on its IPv4 address.
 */
import { isIP } from "node:net";

/** One blocked range: the first address as text, the prefix length, and the reason. */
export interface BlockedRange {
  readonly prefix: string;
  readonly bits: number;
  readonly reason: string;
}

/** The blocked IPv4 ranges. */
export const BLOCKED_IPV4: readonly BlockedRange[] = [
  { prefix: "0.0.0.0", bits: 8, reason: "this network" },
  { prefix: "10.0.0.0", bits: 8, reason: "private" },
  { prefix: "100.64.0.0", bits: 10, reason: "shared address space (CGNAT)" },
  { prefix: "127.0.0.0", bits: 8, reason: "loopback" },
  { prefix: "169.254.0.0", bits: 16, reason: "link-local" },
  { prefix: "172.16.0.0", bits: 12, reason: "private" },
  { prefix: "192.0.0.0", bits: 24, reason: "IETF protocol assignments" },
  { prefix: "192.0.2.0", bits: 24, reason: "documentation (TEST-NET-1)" },
  { prefix: "192.31.196.0", bits: 24, reason: "AS112-v4" },
  { prefix: "192.52.193.0", bits: 24, reason: "AMT" },
  { prefix: "192.88.99.0", bits: 24, reason: "6to4 relay anycast" },
  { prefix: "192.168.0.0", bits: 16, reason: "private" },
  { prefix: "192.175.48.0", bits: 24, reason: "direct delegation AS112" },
  { prefix: "198.18.0.0", bits: 15, reason: "benchmarking" },
  { prefix: "198.51.100.0", bits: 24, reason: "documentation (TEST-NET-2)" },
  { prefix: "203.0.113.0", bits: 24, reason: "documentation (TEST-NET-3)" },
  { prefix: "224.0.0.0", bits: 4, reason: "multicast" },
  { prefix: "240.0.0.0", bits: 4, reason: "reserved, and the limited broadcast address" },
];

/** The blocked IPv6 ranges. 2002::/16 (6to4) and ::ffff:0:0/96 (IPv4-mapped) are not here: their IPv4 address decides. */
export const BLOCKED_IPV6: readonly BlockedRange[] = [
  { prefix: "::", bits: 96, reason: "unspecified, loopback and IPv4-compatible" },
  { prefix: "::ffff:0:0:0", bits: 96, reason: "IPv4-translated" },
  { prefix: "64:ff9b::", bits: 96, reason: "NAT64 well-known prefix" },
  { prefix: "64:ff9b:1::", bits: 48, reason: "NAT64 local-use prefix" },
  { prefix: "100::", bits: 64, reason: "discard-only" },
  { prefix: "2001::", bits: 23, reason: "IETF protocol assignments, Teredo included" },
  { prefix: "2001:db8::", bits: 32, reason: "documentation" },
  { prefix: "3fff::", bits: 20, reason: "documentation" },
  { prefix: "5f00::", bits: 16, reason: "segment routing SIDs" },
  { prefix: "fc00::", bits: 7, reason: "unique-local" },
  { prefix: "fe80::", bits: 10, reason: "link-local" },
  { prefix: "fec0::", bits: 10, reason: "site-local (deprecated)" },
  { prefix: "ff00::", bits: 8, reason: "multicast" },
];

/** The value of an IPv4 address, or undefined for a text that is not one. */
function ipv4Value(addr: string): bigint | undefined {
  if (isIP(addr) !== 4) return undefined;
  return addr.split(".").reduce((acc, part) => (acc << 8n) | BigInt(Number(part)), 0n);
}

/** The value of an IPv6 address that isIP accepts (a zone index is removed), or undefined for any other text. */
function ipv6Value(addr: string): bigint | undefined {
  let s = addr.split("%")[0]!;
  if (isIP(s) !== 6) return undefined;
  if (s.includes(".")) {
    const colon = s.lastIndexOf(":");
    const v4 = ipv4Value(s.slice(colon + 1));
    if (v4 === undefined) return undefined;
    s = `${s.slice(0, colon + 1)}${(v4 >> 16n).toString(16)}:${(v4 & 0xffffn).toString(16)}`;
  }
  const dc = s.indexOf("::");
  let groups: string[];
  if (dc === -1) {
    groups = s.split(":");
  } else {
    const left = dc === 0 ? [] : s.slice(0, dc).split(":");
    const right = s.slice(dc + 2) === "" ? [] : s.slice(dc + 2).split(":");
    groups = [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right];
  }
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g, 16)), 0n);
}

/** True when the value is in one of the ranges of a table, for an address of the given width in bits. */
function inTable(value: bigint, table: readonly BlockedRange[], width: number, parse: (s: string) => bigint | undefined): boolean {
  return table.some((range) => {
    const shift = BigInt(width - range.bits);
    return value >> shift === parse(range.prefix)! >> shift;
  });
}

const IPV4_MAPPED = 0xffffn;
const SIX_TO_FOUR = 0x2002n;

/**
 * True when the fetcher must refuse the address: a text that is not an IP address, an address in a blocked range, and
 * an IPv4-mapped or 6to4 address whose IPv4 address is blocked. Square brackets around an IPv6 address are removed.
 */
export function isBlockedAddress(address: string): boolean {
  let addr = address.trim();
  if (addr.length >= 2 && addr.startsWith("[") && addr.endsWith("]")) addr = addr.slice(1, -1);
  const v4 = ipv4Value(addr);
  if (v4 !== undefined) return inTable(v4, BLOCKED_IPV4, 32, ipv4Value);
  const v6 = ipv6Value(addr);
  if (v6 === undefined) return true;
  if (v6 >> 32n === IPV4_MAPPED) return inTable(v6 & 0xffffffffn, BLOCKED_IPV4, 32, ipv4Value);
  if (v6 >> 112n === SIX_TO_FOUR) return inTable((v6 >> 80n) & 0xffffffffn, BLOCKED_IPV4, 32, ipv4Value);
  return inTable(v6, BLOCKED_IPV6, 128, ipv6Value);
}
