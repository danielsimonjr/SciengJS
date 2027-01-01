// Reads the settings of a Crashpad handler. Node 22 and Bun both run this file.

/**
 * Crashpad settings: magic, version, options (bit 0 = uploads on), padding, time of the last upload attempt.
 * Returns null when the buffer is shorter than the 24 bytes that hold these fields.
 * @param {Buffer} bytes
 * @returns {{ uploadsEnabled: boolean, lastUpload: number } | null}
 */
export function parseCrashpadSettings(bytes) {
  if (bytes.length < 24) return null;
  return { uploadsEnabled: (bytes.readUInt32LE(8) & 1) === 1, lastUpload: Number(bytes.readBigInt64LE(16)) };
}

/**
 * Records a complete sample. A partial sample leaves the next poll to read the file again.
 * @param {string} file
 * @param {Buffer} bytes
 * @param {Map<string, { uploadsEnabled: boolean, lastUpload: number }>} samples
 * @param {Map<string, number>} partial
 */
export function recordCrashpadSettings(file, bytes, samples, partial) {
  const parsed = parseCrashpadSettings(bytes);
  if (parsed !== null) {
    samples.set(file, parsed);
    partial.delete(file);
  } else if (!samples.has(file)) {
    partial.set(file, bytes.length);
  }
}

/**
 * Fails when the polls got no complete sample, or when a file gave only partial samples.
 * @param {Map<string, { uploadsEnabled: boolean, lastUpload: number }>} samples
 * @param {Map<string, number>} partial
 */
export function checkCrashpadSamples(samples, partial) {
  if (samples.size === 0 || partial.size > 0) {
    const details = [...partial].map(([file, length]) => `${file} (${length} bytes)`).join(", ");
    const suffix = details === "" ? "" : `: ${details}`;
    const message = samples.size === 0
      ? `crashpad-stays-in-job: no complete Crashpad settings.dat sample of at least 24 bytes arrived during polling${suffix}`
      : `crashpad-stays-in-job: no complete Crashpad settings.dat sample of at least 24 bytes arrived for${suffix}`;
    throw new Error(message);
  }
}
