/** Verkleinertes Foto: Adresse zum Anzeigen und Base64 zum Verschicken. */
export type ScanPhoto = { id: string; uri: string; data: string };

/** Native App: kommt mit Phase 5 (expo-image-picker). Der Scan ist dort ausgeblendet. */
export async function pickPhotoFiles(): Promise<File[]> {
  return [];
}

export async function preparePhoto(_file: File): Promise<ScanPhoto> {
  throw new Error('Nur im Web verfügbar');
}
