import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field } from '@/components/form';
import { Button, Centered, IconButton, SectionHeader } from '@/components/ui';
import { hairline, minTouch, radius, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import { clearAccessCode, getAccessCode, requestScan, ScanFailed, setAccessCode } from '@/features/scan/api';
import { SCAN_URL, scanAvailable } from '@/features/scan/config';
import { pickPhotoFiles, preparePhoto, type ScanPhoto } from '@/features/scan/photos';
import { loadScanDraft, scanToDraft, storeScanDraft } from '@/features/scan/scan-draft';
import { confirm } from '@/lib/confirm';

import { SCAN_LIMITS } from '../../supabase/functions/scan-recipe/recipe';

export default function ScanRoute() {
  return scanAvailable ? <Scan /> : <Redirect href="/meine" />;
}

function Scan() {
  const { colors, scheme } = useTokens();
  const insets = useSafeAreaInsets();
  const [photos, setPhotos] = useState<ScanPhoto[]>([]);
  const [text, setText] = useState('');
  const [code, setCode] = useState(getAccessCode);
  const [askCode, setAskCode] = useState(() => getAccessCode() === '');
  const [preparing, setPreparing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const red = scheme === 'dark' ? '#FF6961' : '#D70015';

  useEffect(() => () => request.current?.abort(), []);

  // Die Meldung steht oben, der Knopf unten: ohne Scrollen würde man sie übersehen
  useEffect(() => {
    if (error) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [error]);

  const busy = preparing || scanning;
  const hasInput = photos.length > 0 || text.trim() !== '';
  const free = SCAN_LIMITS.images - photos.length;

  const leave = async () => {
    if (hasInput && !(await confirm('Scan abbrechen?', 'Fotos und Text werden verworfen.', 'Verwerfen'))) return;
    request.current?.abort();
    if (router.canGoBack()) router.back();
    else router.replace('/meine');
  };

  const addPhotos = async () => {
    const files = await pickPhotoFiles();
    if (files.length === 0) return;
    setError(null);
    setPreparing(true);
    const added: ScanPhoto[] = [];
    let failed = 0;
    for (const file of files.slice(0, free)) {
      try {
        added.push(await preparePhoto(file));
      } catch {
        failed += 1;
      }
    }
    setPhotos((p) => [...p, ...added].slice(0, SCAN_LIMITS.images));
    setPreparing(false);
    if (failed > 0) setError('Ein Foto konnte nicht geöffnet werden. Bitte nimm ein JPEG- oder PNG-Bild.');
    else if (files.length > free) setError(`Höchstens ${SCAN_LIMITS.images} Fotos pro Rezept. Die übrigen wurden weggelassen.`);
  };

  const start = async () => {
    if (!hasInput) {
      setError('Füge zuerst ein Foto oder den Text des Rezepts hinzu.');
      return;
    }
    if (!code.trim()) {
      setAskCode(true);
      setError('Bitte gib deinen Zugangscode ein.');
      return;
    }
    const tooMuch = text.trim().length - SCAN_LIMITS.textChars;
    if (tooMuch > 0) {
      setError(`Der Text ist ${tooMuch} Zeichen zu lang. Lass alles weg, was nicht zum Rezept gehört.`);
      return;
    }
    if (loadScanDraft() && !(await confirm('Angefangenen Scan ersetzen?', 'Du hast noch ein gescanntes Rezept, das nicht gesichert ist.', 'Ersetzen'))) return;
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setScanning(true);
    try {
      const scan = await requestScan(SCAN_URL, code, { images: photos.map((p) => p.data), text: text.trim() }, controller.signal);
      if (controller.signal.aborted) return;
      setAccessCode(code.trim());
      storeScanDraft(scanToDraft(scan));
      router.replace({ pathname: '/editor/[id]', params: { id: 'neu', quelle: 'scan' } });
    } catch (e) {
      if (controller.signal.aborted) return;
      if (e instanceof ScanFailed && e.reason === 'bad_code') {
        clearAccessCode();
        setAskCode(true);
      }
      setError(e instanceof Error ? e.message : 'Beim Scannen ist etwas schiefgegangen.');
    }
    setScanning(false);
  };

  const stop = () => {
    request.current?.abort();
    setScanning(false);
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <Centered>
        <View style={[styles.header, { borderBottomColor: colors.separator }]}>
          <Pressable accessibilityRole="button" onPress={leave} style={styles.headerBtn} hitSlop={6}>
            <Text style={[type.body, { color: colors.accent }]}>Abbrechen</Text>
          </Pressable>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[type.headline, { color: colors.text, flex: 1, textAlign: 'center' }]}
            numberOfLines={1}>
            Rezept scannen
          </Text>
          <View style={styles.headerBtn} />
        </View>
      </Centered>

      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}>
        <Centered style={styles.body}>
          <Text style={[type.body, { color: colors.textTertiary }]}>
            Fotografiere ein Rezept oder füge seinen Text ein. Claude trägt Zutaten, Schritte und Timer ein, und du prüfst alles vor dem
            Sichern.
          </Text>

          {error ? (
            <View style={[styles.error, { borderColor: red }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Text style={[type.subheadline, { color: colors.text }]}>{error}</Text>
            </View>
          ) : null}

          <SectionHeader title="Fotos" />
          {photos.length > 0 ? (
            <View style={styles.photos}>
              {photos.map((p, i) => (
                <View key={p.id}>
                  <Image
                    source={{ uri: p.uri }}
                    contentFit="cover"
                    accessibilityLabel={`Foto ${i + 1}`}
                    style={[styles.photo, { backgroundColor: colors.photoPlaceholder }]}
                  />
                  <IconButton
                    icon="xmark"
                    label={`Foto ${i + 1} entfernen`}
                    variant="overlay"
                    disabled={busy}
                    style={styles.remove}
                    onPress={() => setPhotos((list) => list.filter((x) => x.id !== p.id))}
                  />
                </View>
              ))}
            </View>
          ) : null}
          {free > 0 ? (
            <Button
              title={preparing ? 'Foto wird vorbereitet …' : photos.length ? 'Weitere Seite hinzufügen' : 'Foto hinzufügen'}
              icon="camera"
              variant="secondary"
              height={minTouch}
              disabled={busy}
              onPress={addPhotos}
            />
          ) : null}
          <Text style={[type.footnote, { color: colors.textSecondary }]}>
            Bis zu {SCAN_LIMITS.images} Fotos von einem Rezept, zum Beispiel beide Buchseiten.
          </Text>

          <Field
            label="Oder Text einfügen"
            value={text}
            onChangeText={setText}
            multiline
            editable={!scanning}
            placeholder="Rezepttext hier einfügen"
          />

          {askCode ? (
            <Field
              label="Zugangscode (nur beim ersten Mal)"
              value={code}
              onChangeText={setCode}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!scanning}
            />
          ) : null}

          {scanning ? (
            <View style={[styles.progress, { backgroundColor: colors.fill }]} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.accent} />
              <Text style={[type.headline, { color: colors.text, textAlign: 'center' }]}>Claude liest dein Rezept …</Text>
              <Text style={[type.subheadline, { color: colors.textSecondary, textAlign: 'center' }]}>
                Das kann bis zu zwei Minuten dauern. Lass die Seite so lange offen.
              </Text>
              <Button title="Scan stoppen" variant="secondary" height={minTouch} onPress={stop} />
            </View>
          ) : (
            <Button title="Rezept auslesen" icon="checkmark" disabled={busy || !hasInput} onPress={start} />
          )}

          <Text style={[type.footnote, { color: colors.textSecondary }]}>
            Fotos und Text gehen zum Auslesen über deinen Scan-Server an Anthropic, den Anbieter von Claude. Schritt speichert die Fotos
            nicht.
          </Text>
          {!askCode ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setCode('');
                setAskCode(true);
              }}
              style={styles.link}>
              <Text style={[type.subheadline, { color: colors.accent }]}>Zugangscode ändern</Text>
            </Pressable>
          ) : null}
        </Centered>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, minHeight: 52, borderBottomWidth: hairline },
  headerBtn: { minWidth: 88, minHeight: minTouch, justifyContent: 'center' },
  body: { paddingHorizontal: spacing.page, paddingTop: spacing.lg, gap: spacing.md },
  error: { borderWidth: 1.5, borderRadius: radius.list, padding: spacing.md },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: 132, height: 176, borderRadius: radius.list },
  remove: { position: 'absolute', top: 4, right: 4 },
  progress: { borderRadius: radius.list, padding: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  link: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
});
