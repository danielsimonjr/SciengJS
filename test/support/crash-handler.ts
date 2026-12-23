import { sleep } from "../../src/timer.ts";

/** The executable of the crash handler of Chrome and Edge, on each system. */
const CRASH_HANDLER = /crashpad[_-]handler/i;

/** The longest wait for a crash handler to end by itself after its browser ended, in milliseconds. */
export const HANDLER_END_MS = 10000;
const POLL_MS = 100;

/**
 * Waits until no crash handler of a browser is in the list, and returns the last list.
 *
 * The crash handler is not in the process group of its browser. It ends by itself after the browser ended. The engine
 * finds it with a process listing, so a test whose listing fails must give the handler the time to end. The wait is only
 * for crash handlers: a list with any other process returns at once, so the test fails for it. A handler that stays is
 * in the returned list after `limitMs`.
 */
export async function withoutEndingHandlers(list: () => string[], limitMs: number = HANDLER_END_MS): Promise<string[]> {
  const deadline = Date.now() + limitMs;
  for (;;) {
    const commandLines = list();
    const onlyHandlers = commandLines.length > 0 && commandLines.every((line) => CRASH_HANDLER.test(line));
    if (!onlyHandlers || Date.now() >= deadline) return commandLines;
    await sleep(POLL_MS);
  }
}
