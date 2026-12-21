import { router } from 'expo-router';

/** Zurück, oder zur Startseite, wenn die Seite direkt per Link geöffnet wurde. */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
