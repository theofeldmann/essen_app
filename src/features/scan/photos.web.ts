import { SCAN_LIMITS } from '../../../server/recipe';

import type { ScanPhoto } from './photos';

export type { ScanPhoto } from './photos';

/**
 * Längste Seite und JPEG-Qualität, von gut nach klein. Die erste Stufe reicht für kleine Buchschrift
 * und hält Kosten und Ladezeit klein; die übrigen greifen nur bei sehr detailreichen Fotos.
 */
const SIZES = [
  [2000, 0.85],
  [2000, 0.7],
  [1600, 0.7],
  [1200, 0.7],
  [1000, 0.5],
] as const;

/** Öffnet die Auswahl des Geräts. Auf dem iPhone: Kamera, Mediathek oder Dateien. */
export function pickPhotoFiles(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.style.display = 'none';
    const done = () => {
      resolve([...(input.files ?? [])]);
      input.remove();
    };
    input.addEventListener('change', done);
    input.addEventListener('cancel', done);
    // Safari liefert „change“ nur zuverlässig, wenn das Feld in der Seite hängt
    document.body.append(input);
    input.click();
  });
}

/** Verkleinert und wandelt in JPEG um. Dabei fallen auch Metadaten wie der Aufnahmeort weg. */
export async function preparePhoto(file: File): Promise<ScanPhoto> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kein Canvas');
    for (const [maxSide, quality] of SIZES) {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const uri = canvas.toDataURL('image/jpeg', quality);
      const data = uri.slice(uri.indexOf(',') + 1);
      if (uri.startsWith('data:image/jpeg') && data.length <= SCAN_LIMITS.imageChars) {
        return { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, uri, data };
      }
    }
    throw new Error('Foto zu groß');
  } finally {
    URL.revokeObjectURL(source);
  }
}
