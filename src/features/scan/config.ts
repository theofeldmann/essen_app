import { Platform } from 'react-native';

/**
 * Adresse des Mini-Servers (Ordner server/, läuft bei Deno Deploy). Sie ist öffentlich und kein
 * Geheimnis; geschützt wird der Scan durch Zugangscode und Tageslimit auf dem Server.
 * Leer = Scan ist noch nicht eingerichtet und wird nirgends angeboten.
 */
const DEFAULT_URL = '';

export const SCAN_URL: string = process.env.EXPO_PUBLIC_SCAN_URL || DEFAULT_URL;

/** Fotos wählen und verkleinern geht bisher nur im Browser. */
export const scanAvailable = SCAN_URL !== '' && Platform.OS === 'web';
