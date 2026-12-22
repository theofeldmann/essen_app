import { router, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  type GestureResponderEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { IngredientList } from '@/components/ingredient-list';
import { NotFound } from '@/components/not-found';
import { Button, Centered, IconButton } from '@/components/ui';
import { controlBorder, hairline, motion, radius, size, spacing, type } from '@/design/tokens';
import { useTokens } from '@/design/use-tokens';
import {
  clearProgress,
  formatClock,
  formatTimerLabel,
  isLastStep,
  loadProgress,
  nextIndex,
  prevIndex,
  remainingSeconds,
  saveProgress,
  stepIngredients,
} from '@/features/cook/cook-state';
import { alarm, alarmNeedsGesture, primeAlarm, tapBack, tapNext } from '@/features/cook/feedback';
import { useScreenAwake } from '@/features/cook/use-screen-awake';
import type { VoiceCommand } from '@/features/voice/commands';
import { useVoiceControl } from '@/features/voice/use-voice-control';
import type { Recipe } from '@/lib/recipe-types';
import { useRecipe } from '@/lib/recipes-store';
import { formatIngredient, scaleFactor } from '@/lib/scaling';

export default function CookRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const recipe = useRecipe(id);
  if (!recipe || recipe.steps.length === 0) return <NotFound />;
  return <CookScreen key={recipe.id} recipe={recipe} />;
}

/** Erster Finger: native liefert pageX direkt, im Web ist nativeEvent ein DOM-TouchEvent. */
function touchPoint(e: GestureResponderEvent): { pageX: number; pageY: number } | null {
  const n = e.nativeEvent as unknown as {
    pageX?: number;
    pageY?: number;
    touches?: ArrayLike<{ pageX: number; pageY: number }>;
  };
  const t = n.touches && n.touches.length > 0 ? n.touches[0] : n;
  return Number.isFinite(t.pageX) && Number.isFinite(t.pageY) ? { pageX: t.pageX!, pageY: t.pageY! } : null;
}

/** „1 Minute und 5 Sekunden“, „10 Minuten“, „30 Sekunden“ */
function spokenDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  const parts: string[] = [];
  if (m > 0) parts.push(m === 1 ? '1 Minute' : `${m} Minuten`);
  if (s > 0 || m === 0) parts.push(s === 1 ? '1 Sekunde' : `${s} Sekunden`);
  return parts.join(' und ');
}

function backToRecipe(recipeId: string) {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: '/recipe/[id]', params: { id: recipeId } });
}

function CookScreen({ recipe }: { recipe: Recipe }) {
  const { colors } = useTokens();
  const insets = useSafeAreaInsets();
  useScreenAwake();

  const total = recipe.steps.length;
  const [initial] = useState(() => loadProgress(recipe));
  const [index, setIndex] = useState(initial?.stepIndex ?? 0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [servings] = useState(initial?.servings ?? recipe.servings);
  /** Endzeit je Schritt-ID; bleibt nach dem Ablauf stehen, bis man den Timer zurücksetzt */
  const [timers, setTimers] = useState<Record<string, number>>(initial?.timers ?? {});
  /** Timer, für die der Alarm schon kam (wird mitgespeichert, damit Neuladen nicht erneut klingelt) */
  const [alarmed, setAlarmed] = useState<Record<string, true>>(() =>
    Object.fromEntries((initial?.alarmed ?? []).map((id) => [id, true as const])),
  );
  /** Ton freigegeben? Nach dem Neuladen braucht der Browser erst ein Antippen. */
  const [audioOk, setAudioOk] = useState(() => !alarmNeedsGesture());
  const unlockAudio = useCallback(() => {
    primeAlarm();
    setAudioOk(true);
  }, []);
  const [done, setDone] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const step = recipe.steps[index];
  const factor = scaleFactor(recipe.servings, servings);
  const ingredients = useMemo(() => stepIngredients(recipe, step), [recipe, step]);

  // Fortschritt bei jeder Änderung sichern (übersteht Neuladen und Tab-Wechsel)
  useEffect(() => {
    if (!done) saveProgress(recipe.id, { stepIndex: index, servings, timers, alarmed: Object.keys(alarmed) });
  }, [recipe.id, index, servings, timers, alarmed, done]);

  // Uhr ticken lassen, solange ein Timer noch nicht gemeldet ist; abgelaufene melden
  useEffect(() => {
    const pending = Object.entries(timers).filter(([id]) => !alarmed[id]);
    if (pending.length === 0 || done) return;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      const expired = pending.filter(([, endsAt]) => endsAt <= n).map(([id]) => id);
      if (expired.length === 0) return;
      alarm();
      setAlarmed((a) => ({ ...a, ...Object.fromEntries(expired.map((id) => [id, true as const])) }));
      const names = expired.map((id) => recipe.steps.find((s) => s.id === id)?.title ?? 'Schritt').join(', ');
      AccessibilityInfo.announceForAccessibility(`Timer abgelaufen: ${names}`);
    };
    const t = setInterval(tick, 500);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(t);
      clearTimeout(first);
    };
  }, [timers, alarmed, recipe.steps, done]);

  // Schrittwechsel-Animation (bei „Bewegung reduzieren“ nur überblenden)
  const [anim] = useState(() => new Animated.Value(1));
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);
  useEffect(() => {
    anim.setValue(0);
    Animated.spring(anim, {
      toValue: 1,
      damping: motion.stepTransition.damping,
      stiffness: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [index, anim]);
  const translateX = reduceMotion ? 0 : anim.interpolate({ inputRange: [0, 1], outputRange: [dir * 40, 0] });

  const goTo = useCallback(
    (target: number) => {
      setDir(target >= index ? 1 : -1);
      setIndex(target);
    },
    [index],
  );

  const goNext = useCallback(() => {
    unlockAudio();
    tapNext();
    if (isLastStep(index, total)) {
      clearProgress(recipe.id);
      setDone(true);
      return;
    }
    goTo(nextIndex(index, total));
  }, [index, total, recipe.id, goTo, unlockAudio]);

  const goPrev = useCallback(() => {
    if (index === 0) return;
    unlockAudio();
    tapBack();
    goTo(prevIndex(index, total));
  }, [index, total, goTo, unlockAudio]);

  const startTimer = useCallback(() => {
    const seconds = step.timerSeconds;
    if (!seconds) return;
    unlockAudio();
    const n = Date.now();
    setAlarmed((a) => {
      const next = { ...a };
      delete next[step.id];
      return next;
    });
    setTimers((t) => ({ ...t, [step.id]: n + seconds * 1000 }));
    setNow(n);
  }, [step, unlockAudio]);

  const resetTimer = useCallback(() => {
    setTimers((t) => {
      const next = { ...t };
      delete next[step.id];
      return next;
    });
    setAlarmed((a) => {
      const next = { ...a };
      delete next[step.id];
      return next;
    });
  }, [step.id]);

  // Sprachsteuerung
  const onCommand = useCallback(
    (cmd: VoiceCommand, speak: (text: string) => void) => {
      switch (cmd) {
        case 'next':
          goNext();
          break;
        case 'back':
          goPrev();
          break;
        case 'timer':
          if (!step.timerSeconds) speak('Dieser Schritt hat keinen Timer.');
          else if (timers[step.id] === undefined || timers[step.id] <= Date.now()) {
            startTimer();
            speak(`Timer läuft, ${formatTimerLabel(step.timerSeconds)}.`);
          } else {
            const left = remainingSeconds(timers[step.id]);
            speak(`Der Timer läuft noch ${spokenDuration(left)}.`);
          }
          break;
        case 'read':
          speak(`${step.title ? step.title + '. ' : ''}${step.body}`);
          break;
        case 'ingredients': {
          const list = ingredients.map((i) => {
            const f = formatIngredient(i, factor);
            return `${f.amount} ${f.name}`.trim();
          });
          speak(list.length ? `Für diesen Schritt: ${list.join(', ')}.` : 'Für diesen Schritt brauchst du keine neuen Zutaten.');
          break;
        }
        case 'stop':
          Speech.stop();
          break;
      }
    },
    [goNext, goPrev, startTimer, step, timers, ingredients, factor],
  );
  const voice = useVoiceControl({ enabled: micOn && !done, onCommand });

  // Tastatur (Desktop): Pfeile und Leertaste
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || done) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Escape') {
        backToRecipe(recipe.id);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, done, recipe.id]);

  // Wischen links/rechts: Start und letzte Position merken, beim Loslassen auswerten
  // (beim Loslassen liefert react-native-web keine Position mehr)
  const touch = useRef<{ x0: number; y0: number; x: number; y: number } | null>(null);
  const swipeHandlers = {
    onTouchStart: (e: GestureResponderEvent) => {
      const p = touchPoint(e);
      touch.current = p ? { x0: p.pageX, y0: p.pageY, x: p.pageX, y: p.pageY } : null;
    },
    onTouchMove: (e: GestureResponderEvent) => {
      const p = touchPoint(e);
      if (touch.current && p) touch.current = { ...touch.current, x: p.pageX, y: p.pageY };
    },
    onTouchEnd: () => {
      const t = touch.current;
      touch.current = null;
      if (!t) return;
      const dx = t.x - t.x0;
      const dy = t.y - t.y0;
      if (!(Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.5)) return;
      if (dx < 0) goNext();
      else goPrev();
    },
    onTouchCancel: () => {
      touch.current = null;
    },
  };

  if (done) {
    return (
      <View style={[styles.flex, styles.doneWrap, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.doneIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon name="checkmark" size={48} color={colors.accent} />
        </View>
        <Text accessibilityRole="header" aria-level={1} style={[type.largeTitle, { color: colors.text, textAlign: 'center' }]}>
          Guten Appetit!
        </Text>
        <Text style={[type.body, { color: colors.textSecondary, textAlign: 'center' }]}>{recipe.title} ist fertig.</Text>
        <Centered style={{ paddingHorizontal: spacing.page, gap: spacing.sm }}>
          <Button title="Zurück zum Rezept" onPress={() => backToRecipe(recipe.id)} />
          <Button
            title="Zu allen Rezepten"
            variant="secondary"
            height={44}
            onPress={() => router.replace('/')}
          />
        </Centered>
      </View>
    );
  }

  const endsAt = timers[step.id];
  const running = endsAt !== undefined && endsAt > now;
  const finished = endsAt !== undefined && endsAt <= now;
  const otherTimers = Object.entries(timers)
    .filter(([id]) => id !== step.id)
    .map(([id, end]) => ({ id, end, idx: recipe.steps.findIndex((s) => s.id === id) }))
    .filter((t) => t.idx >= 0);
  const last = isLastStep(index, total);
  const stepTitle = step.title || `Schritt ${index + 1}`;

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg, paddingTop: insets.top }]} {...swipeHandlers}>
      <Centered style={styles.flex}>
        {/* Kopfzeile */}
        <View style={styles.header}>
          <IconButton icon="xmark" label="Kochmodus schließen" onPress={() => backToRecipe(recipe.id)} />
          <View style={styles.headerCenter} accessible accessibilityLabel={`${recipe.title}, Schritt ${index + 1} von ${total}`}>
            <Text style={[type.headline, { color: colors.text }]} numberOfLines={1}>
              {recipe.title}
            </Text>
            <Text style={[type.footnote, { color: colors.textSecondary }]}>
              Schritt {index + 1} von {total}
            </Text>
          </View>
          <IconButton
            icon={micOn ? 'mic.fill' : 'mic'}
            label="Sprachsteuerung"
            selected={micOn}
            variant={micOn ? 'accent' : 'solid'}
            onPress={() => {
              primeAlarm();
              unlockAudio();
              setMicOn((m) => !m);
            }}
          />
        </View>

        {/* Segment-Fortschritt */}
        <View
          style={styles.progress}
          accessibilityRole="progressbar"
          accessibilityLabel={`Schritt ${index + 1} von ${total}`}
          accessibilityValue={{ min: 1, max: total, now: index + 1 }}
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={index + 1}>
          {recipe.steps.map((s, i) => (
            <View key={s.id} style={[styles.segment, { backgroundColor: i <= index ? colors.accent : colors.track }]} />
          ))}
        </View>

        {micOn ? (
          <View style={[styles.hint, { backgroundColor: colors.accentSoft }]} accessibilityLiveRegion="polite">
            <Text style={[type.footnote, { color: colors.text }]}>
              {!voice.supported
                ? 'Dieser Browser kann keine Sprache erkennen. Am besten Chrome oder Safari (ab iOS 14.5) im Browser-Tab nutzen.'
                : voice.error
                  ? voice.error
                  : 'Hört zu · sag „weiter“, „zurück“, „Timer“, „vorlesen“ oder „Zutaten“. Die Erkennung übernimmt der Browser – je nach Browser über den Server des Herstellers (z. B. Google, Apple).'}
            </Text>
          </View>
        ) : null}

        {!audioOk && Object.keys(timers).some((id) => !alarmed[id]) ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Timer-Ton einschalten"
            onPress={unlockAudio}
            style={[styles.hint, { backgroundColor: colors.accentSoft, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 }]}>
            <Icon name="speaker" size={18} color={colors.accent} />
            <Text style={[type.footnote, { color: colors.text, flex: 1 }]}>
              Einmal hier tippen, damit der Timer-Ton klingt (der Browser verlangt das nach dem Neuladen).
            </Text>
          </Pressable>
        ) : null}

        {otherTimers.map((t) => (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityLabel={
              t.end > now
                ? `Timer von Schritt ${t.idx + 1} läuft noch ${formatClock(remainingSeconds(t.end, now))}. Zu diesem Schritt springen.`
                : `Timer von Schritt ${t.idx + 1} ist abgelaufen. Zu diesem Schritt springen.`
            }
            onPress={() => goTo(t.idx)}
            style={[styles.otherTimer, { borderColor: colors.accent }]}>
            <Icon name="timer" size={18} color={colors.accent} />
            <Text style={[type.subheadline, { color: colors.text, flex: 1 }]} numberOfLines={1}>
              {recipe.steps[t.idx].title || `Schritt ${t.idx + 1}`}
            </Text>
            <Text style={[type.headline, { color: colors.accent, fontVariant: ['tabular-nums'] }]}>
              {t.end > now ? formatClock(remainingSeconds(t.end, now)) : 'abgelaufen'}
            </Text>
          </Pressable>
        ))}

        {/* Schritt */}
        <ScrollView style={styles.flex} contentContainerStyle={styles.stepContent}>
          <Animated.View style={{ gap: spacing.md, opacity: anim, transform: [{ translateX }] }}>
            <Text accessibilityRole="header" aria-level={1} style={[type.largeTitle, { color: colors.text }]}>
              {stepTitle}
            </Text>
            <Text style={[type.cookBody, { color: colors.text }]}>{step.body}</Text>

            <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
              <Text style={[type.footnote, styles.caps, { color: colors.textSecondary }]}>Für diesen Schritt</Text>
              <IngredientList ingredients={ingredients} factor={factor} showGroups={false} emptyText="Keine neuen Zutaten" />
            </View>

            {step.timerSeconds ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  running
                    ? `Timer läuft, noch ${formatClock(remainingSeconds(endsAt, now))}. Antippen zum Stoppen.`
                    : finished
                      ? 'Timer abgelaufen. Antippen zum Zurücksetzen.'
                      : `Timer starten, ${formatTimerLabel(step.timerSeconds)}`
                }
                onPress={running || finished ? resetTimer : startTimer}
                style={({ pressed }) => [
                  styles.timer,
                  {
                    borderColor: colors.accent,
                    backgroundColor: running || finished ? colors.accent : colors.accentSoft,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}>
                <Icon name="timer" size={22} color={running || finished ? colors.onAccent : colors.accent} />
                <Text
                  style={[
                    type.button,
                    { color: running || finished ? colors.onAccent : colors.accent, fontVariant: ['tabular-nums'] },
                  ]}>
                  {running
                    ? `Timer läuft · ${formatClock(remainingSeconds(endsAt, now))}`
                    : finished
                      ? 'Timer abgelaufen'
                      : `Timer starten · ${formatClock(step.timerSeconds)}`}
                </Text>
              </Pressable>
            ) : null}
          </Animated.View>
        </ScrollView>

        {/* Unten fest */}
        <View
          style={[
            styles.footer,
            { borderTopColor: colors.separator, paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Vorheriger Schritt"
            accessibilityState={{ disabled: index === 0 }}
            disabled={index === 0}
            onPress={goPrev}
            style={({ pressed }) => [
              styles.backBtn,
              { backgroundColor: colors.fill, opacity: index === 0 ? 0.35 : pressed ? 0.6 : 1 },
            ]}>
            <Icon name="chevron.left" size={26} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={last ? 'Fertig – guten Appetit' : 'Fertig – weiter zum nächsten Schritt'}
            onPress={goNext}
            style={({ pressed }) => [styles.nextBtn, { backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 }]}>
            <Icon name="checkmark" size={24} color={colors.onAccent} />
            <Text style={[type.cookButton, { color: colors.onAccent }]} numberOfLines={1}>
              {last ? 'Fertig – guten Appetit' : 'Fertig – weiter'}
            </Text>
          </Pressable>
        </View>
      </Centered>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  progress: { flexDirection: 'row', gap: 4, paddingHorizontal: spacing.page },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  hint: { marginHorizontal: spacing.page, marginTop: spacing.sm, borderRadius: radius.list, padding: spacing.sm },
  otherTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginHorizontal: spacing.page,
    marginTop: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.list,
    borderWidth: controlBorder,
  },
  stepContent: { paddingHorizontal: spacing.page, paddingTop: spacing.xl, paddingBottom: spacing.xl },
  caps: { textTransform: 'uppercase', letterSpacing: 0.4, paddingHorizontal: spacing.md },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 56,
    borderRadius: radius.list,
    borderWidth: controlBorder,
    marginTop: spacing.xs,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.page,
    paddingTop: spacing.sm,
    borderTopWidth: hairline,
  },
  backBtn: {
    width: size.cookButton,
    height: size.cookButton,
    borderRadius: radius.cookButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtn: {
    flex: 1,
    height: size.cookButton,
    borderRadius: radius.cookButton,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  doneWrap: { alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  doneIcon: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
});
