/**
 * Kleiner Schlüssel-Wert-Speicher. Im Web: localStorage (bleibt nur in diesem Browser).
 * Ohne localStorage (Tests, native App vorerst) wird im Arbeitsspeicher gehalten.
 */

export type KeyValueStore = {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
};

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    get: (key) => data.get(key) ?? null,
    set: (key, value) => void data.set(key, value),
    remove: (key) => void data.delete(key),
  };
}

function browserStore(): KeyValueStore | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (!ls) return null;
    const probe = '__schritt_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return {
      get: (key) => ls.getItem(key),
      set: (key, value) => {
        try {
          ls.setItem(key, value);
        } catch {
          // Speicher voll oder privat: still weiter im Arbeitsspeicher arbeiten
        }
      },
      remove: (key) => ls.removeItem(key),
    };
  } catch {
    return null;
  }
}

let store: KeyValueStore | null = null;

export function getStore(): KeyValueStore {
  store ??= browserStore() ?? memoryStore();
  return store;
}

/** Nur für Tests: eigenen Speicher einsetzen. */
export function setStoreForTests(next: KeyValueStore | null): void {
  store = next;
}

export function readJson<T>(key: string, fallback: T): T {
  const raw = getStore().get(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  getStore().set(key, JSON.stringify(value));
}

export { memoryStore };
