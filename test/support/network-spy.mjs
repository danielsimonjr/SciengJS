// A preload for a test that proves a command makes no network call. Load it with `node --import <this file>`.
// It refuses each socket connection, each name lookup and each `fetch`, and it writes one line per attempt to the
// file in SCIENG_SPY_LOG: `<pid> connect|lookup|fetch`. In a process whose script has the file name that
// SCIENG_SPY_SCRIPT holds, it also writes one line per child process: `<pid> spawn <command> <arguments>`.
// Node starts a child node process with the same preload when the parent sets NODE_OPTIONS, so a child is covered too.
import childProcess from "node:child_process";
import { appendFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import dns from "node:dns";
import path from "node:path";

const log = process.env.SCIENG_SPY_LOG;
if (!log) throw new Error("SCIENG_SPY_LOG names the file that receives the lines");
const note = (line) => appendFileSync(log, `${process.pid} ${line}\n`);
const refuse = (what) => {
  note(what);
  throw new Error(`network call refused: ${what}`);
};

net.Socket.prototype.connect = function connect() {
  return refuse("connect");
};
dns.lookup = () => refuse("lookup");
dns.promises.lookup = () => refuse("lookup");
globalThis.fetch = () => refuse("fetch");

if (process.argv[1] && path.basename(process.argv[1]) === process.env.SCIENG_SPY_SCRIPT) {
  for (const name of ["spawnSync", "execFileSync", "spawn", "execFile", "execSync", "exec"]) {
    const original = childProcess[name];
    childProcess[name] = function spied(command, args, ...rest) {
      note(`spawn ${command} ${Array.isArray(args) ? args.join(" ") : ""}`.trimEnd());
      return original.call(this, command, args, ...rest);
    };
  }
}
syncBuiltinESMExports();
