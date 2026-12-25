/**
 * What this device keeps: the last times, pins and choices. Storage can be full, blocked or
 * hold something from an older version, and none of that may stop the app from opening.
 */
const PREFIX = 'nearby:1:';

export function load<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(PREFIX + key);

    return text === null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Kept in memory for this visit only.
  }
}
