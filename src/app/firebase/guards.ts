const inFlightOps = new Set<string>();

/**
 * Atomic in-flight guard preventing double-tap / rapid multi-click duplicate writes.
 */
export async function runGuarded<T>(opKey: string, task: () => Promise<T>): Promise<T | null> {
  if (inFlightOps.has(opKey)) return null;
  inFlightOps.add(opKey);
  try {
    return await task();
  } finally {
    inFlightOps.delete(opKey);
  }
}

export function isOpInFlight(opKey: string): boolean {
  return inFlightOps.has(opKey);
}
