/** Tageszähler in einem privaten Vercel-Blob-Speicher: eine einzige kleine Datei. */
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';

import type { CounterStore } from './quota.ts';

const PATH = 'scan-zaehler.txt';

/** Den Speicher trägt Vercel selbst ein, sobald er mit dem Projekt verbunden ist. */
export const blobConnected = !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

const read: CounterStore['read'] = async (signal) => {
  // Ohne Zwischenspeicher: Der liefert bis zu 60 Sekunden lang alte Stände
  const file = await get(PATH, { access: 'private', useCache: false, abortSignal: signal });
  if (!file) return null;
  if (file.statusCode !== 200) throw new Error('Tageszähler unlesbar');
  // „W/“ kennzeichnet nur eine komprimierte Übertragung; verglichen wird ohne
  return { text: (await new Response(file.stream).text()).trim(), version: file.blob.etag.replace(/^W\//, '') };
};

export const blobStore: CounterStore = {
  read,
  write: async (text, version, signal) => {
    try {
      await put(PATH, text, {
        access: 'private',
        contentType: 'text/plain',
        cacheControlMaxAge: 60,
        abortSignal: signal,
        ...(version === null ? { allowOverwrite: false } : { ifMatch: version }),
      });
      return true;
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) return false;
      // Für „gibt es schon“ hat das SDK keine eigene Fehlerklasse: nachsehen, ob jemand schneller war
      if (version === null && !signal.aborted && (await read(signal))) return false;
      throw e;
    }
  },
};
