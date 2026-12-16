/**
 * The heap flags of the host process, and the start of a worker under its own heap limit.
 *
 * V8 reads `--max-old-space-size` and `--max-heap-size` as flags of the process. When one of them is set,
 * each new isolate takes its heap limit from the flag, and the `resourceLimits` of a worker have no effect.
 * A render that fills the heap then ends only at the time limit. The engine clears the flags while a worker
 * starts and restores them after the worker has its isolate. The heap of the host does not change, because
 * V8 read the flags for the host isolate when the process started.
 */

/** The names of the flags, in the order of the result of hostHeapFlags. */
const HEAP_FLAG_NAMES = ["--max-old-space-size", "--max-heap-size"] as const;

/** One heap flag with a value. V8 accepts a hyphen or an underscore between the words. */
const HEAP_FLAG = /^--(max[-_]old[-_]space[-_]size|max[-_]heap[-_]size)=(\d+)$/;

/**
 * Finds the heap flags that the host process started with. `argv` is the execArgv of the process and
 * `nodeOptions` is the text of the variable NODE_OPTIONS. The command line comes after NODE_OPTIONS, and the
 * last value of a flag wins. A value of 0 sets no limit, so the result does not hold that flag. Each item of
 * the result is `--name=value` in the hyphen form, old space first.
 */
export function hostHeapFlags(argv: readonly string[], nodeOptions: string | undefined): string[] {
  const tokens = [...(nodeOptions ?? "").split(/\s+/), ...argv];
  const values = new Map<string, number>();
  for (const token of tokens) {
    const match = HEAP_FLAG.exec(token);
    if (match !== null) {
      values.set(`--${match[1]!.replace(/_/g, "-")}`, Number(match[2]));
    }
  }
  const flags: string[] = [];
  for (const name of HEAP_FLAG_NAMES) {
    const value = values.get(name);
    if (value !== undefined && value > 0) {
      flags.push(`${name}=${value}`);
    }
  }
  return flags;
}

/** The part of a worker that startUnderOwnLimit uses. */
export interface StartedWorker {
  once(event: "online" | "error" | "exit", listener: () => void): unknown;
}

/** The number of workers that started and do not have their isolate yet. The flags stay cleared while it is above 0. */
let starting = 0;

/**
 * Starts a worker while the host heap flags are cleared, so that the worker gets the heap limit of its
 * `resourceLimits`. `flags` is the result of hostHeapFlags. `setFlag` gives one flag to V8. `start` makes the
 * worker. The flags come back when the worker is online, ends or has an error, or when `start` throws.
 * Two workers can start at one time: the flags come back after the last of them. With no flag, the function
 * only calls `start`.
 */
export function startUnderOwnLimit<W extends StartedWorker>(flags: readonly string[], setFlag: (flag: string) => void, start: () => W): W {
  if (flags.length === 0) {
    return start();
  }
  if (starting === 0) {
    for (const flag of flags) {
      setFlag(`${flag.slice(0, flag.indexOf("="))}=0`);
    }
  }
  starting++;
  let restored = false;
  const restore = (): void => {
    if (restored) return;
    restored = true;
    starting--;
    if (starting === 0) {
      for (const flag of flags) {
        setFlag(flag);
      }
    }
  };
  let worker: W;
  try {
    worker = start();
  } catch (err) {
    restore();
    throw err;
  }
  worker.once("online", restore);
  worker.once("error", restore);
  worker.once("exit", restore);
  return worker;
}
