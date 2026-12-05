import { RenderError } from "./errors.ts";

/**
 * The longest delay of a timer, in milliseconds (2^31-1). Node and Bun cut a longer delay, and a delay that is not a
 * number, to 1 ms, so such a timer fires at once. Each timer of the engine goes through this file.
 */
export const MAX_TIMER_MS = 2147483647;

/**
 * Returns the delay when it is a whole number from 0 to MAX_TIMER_MS. Else it throws E_INTERNAL: the configuration
 * check refuses each such limit first, so a bad delay here is a defect of the engine.
 */
export function checkDelay(ms: number): number {
  if (!Number.isInteger(ms) || ms < 0 || ms > MAX_TIMER_MS) {
    throw new RenderError("E_INTERNAL", `a timer delay must be a whole number from 0 to ${MAX_TIMER_MS} ms, got ${ms}`);
  }
  return ms;
}

/** Starts a timer with a checked delay. */
export function startTimer(callback: () => void, ms: number): ReturnType<typeof setTimeout> {
  return setTimeout(callback, checkDelay(ms));
}

/** Waits for a checked delay. */
export function sleep(ms: number): Promise<void> {
  const delay = checkDelay(ms);
  return new Promise<void>((resolve) => setTimeout(resolve, delay));
}

/** An abort signal that fires after a checked delay. */
export function timeoutSignal(ms: number): AbortSignal {
  return AbortSignal.timeout(checkDelay(ms));
}
