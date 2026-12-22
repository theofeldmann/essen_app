import { SCAN_LIMITS } from '../../../supabase/functions/scan-recipe/recipe';

import type { ScanPhoto } from './photos';

export type { ScanPhoto } from './photos';

/** Reicht für kleine Buchschrift und hält Kosten und Ladezeit klein. */
const MAX_SIDE = 2000;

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
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kein Canvas');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.5]) {
      const uri = canvas.toDataURL('image/jpeg', quality);
      const data = uri.slice(uri.indexOf(',') + 1);
      // Alle Fotos zusammen müssen unter die Grenze des Servers passen
      if (uri.startsWith('data:image/jpeg') && data.length <= (SCAN_LIMITS.bodyBytes * 0.9) / SCAN_LIMITS.images) {
        return { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, uri, data };
      }
    }
    throw new Error('Foto zu groß');
  } finally {
    URL.revokeObjectURL(source);
  }
}
