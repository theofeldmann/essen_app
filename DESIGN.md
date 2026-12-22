# DESIGN.md – Koch-App (Arbeitstitel „Schritt“)

**Gewählt:** Richtung **A · Klar** (ruhig wie Apple Health) mit dem **Rezept-Aufbau von C** (großes Foto, Kicker, Zitat, Autor-Zeile mit „Folgen“), umgesetzt im A-Stil.
Entwürfe: privater Canvas „Koch-App – vier Design-Richtungen“, Reihe A (`Main`, `Final-Rezept`, `A-Feed`).

Grundsatz: **Apple Human Interface Guidelines.** Systemschrift, SF Symbols, System-Materialien, Dynamic Type, Dark Mode und VoiceOver ab dem ersten Screen. Keine Web-Schriften, keine nachgebauten Statusleisten, keine Verläufe, keine Emoji als Icons.

---

## 1. Farben (Tokens)

| Token | Hell | Dunkel | Verwendung |
|---|---|---|---|
| `bg` | `#FFFFFF` | `#000000` | Bildschirm-Hintergrund (iOS `systemBackground`) |
| `fill` | `#F2F2F7` | `#1C1C1E` | Gruppierte Listen, Kreisknöpfe, Stepper (`secondarySystemBackground`) |
| `text` | `#1C1C1E` | `#FFFFFF` | Haupttext (`label`) |
| `textSecondary` | `#6C6C70` | `#AEAEB2` | Metadaten, Abschnittsköpfe (≥ 4,5:1 auf `bg`) |
| `textTertiary` | `#3A3A3C` | `#D1D1D6` | Zitat/Intro auf der Rezeptseite |
| `separator` | `#D8D8DE` | `#38383A` | Haarlinien 0,5 pt |
| `accent` | `#C2410C` | `#FF9F0A` | Hauptaktion, Fortschritt, Links |
| `onAccent` | `#FFFFFF` | `#000000` | Text/Icon auf `accent` (5,2:1 bzw. 10:1) |
| `accentSoft` | `#FFF1E8` | `#2C1C08` | Timer-Knopf, „Folgen“, Mikrofon-Hinweis |
| `track` | `#E5E5EA` | `#3A3A3C` | Fortschritt, noch nicht erreicht |
| `photoPlaceholder` | `#F4E4D4` | `#2C2219` | Platzhalter, solange ein Foto lädt |

Regeln:
- Text hat immer mindestens **4,5:1** Kontrast, große Schrift ab 24 pt mindestens 3:1.
- Bedienelemente heben sich mit mindestens **3:1** ab. Deshalb hat der Timer-Knopf einen Rahmen von 1,5 pt in `accent`.
- Farben, die man unterscheiden muss, unterscheiden sich auch in der Helligkeit.

## 2. Typografie

Ausschließlich **SF Pro** (System), in der App über die Text-Styles von iOS, damit Dynamic Type greift.

| Rolle | Style | Größe/Gewicht (Default) |
|---|---|---|
| Bildschirmtitel | Large Title | 34 / Bold, Laufweite −0,4 |
| Rezepttitel | Large Title | 34 / Bold |
| **Schritt-Titel (Kochmodus)** | Large Title | 34 / Bold |
| **Schritt-Text (Kochmodus)** | eigener Style `cookBody` | **20 / Regular**, Zeilenhöhe 1,4, skaliert mit Dynamic Type |
| Abschnitt („Zutaten“) | Title 3 | 20 / Bold |
| Listen, Zutaten | Body | 17 / Regular, Menge 17 / Semibold |
| Intro/Zitat | Body | 17 / Regular, `textTertiary` |
| Knopf groß | – | 18–20 / Semibold |
| Metadaten | Subheadline / Footnote | 15 / 13, `textSecondary` |
| Kicker | Footnote | 13 / Semibold, Großbuchstaben, Laufweite 0,6, `accent` |
| Tab-Leiste | Caption 2 | 10 / Medium |

## 3. Abstände, Radien, Größen

- **Raster:** 4 pt. Übliche Abstände: 4 · 8 · 12 · 16 · 20 · 24.
- **Seitenrand:** 20 pt. Abstand zu den Rändern des iPhones: oben 54 pt, unten 34 pt (in der App über die Safe Area, nie fest).
- **Radien:**
  - 12: gruppierte Listen, Stepper, Timer-Knopf
  - 16: Haupt-Knopf „Kochen starten“, Karten im Feed
  - 20: Knöpfe im Kochmodus
  - voll rund: Icon-Knöpfe (44 × 44) und Pillen
- **Tippflächen:** mindestens **44 × 44 pt**, auch bei Textlinks (unsichtbar vergrößert).
- **Kochmodus:** „Fertig“-Knopf **64 pt hoch**, über die volle Breite neben dem Zurück-Knopf (64 × 64). Beide sind mit einer Hand und mehligen Fingern gut zu treffen.

## 4. Screens

### Kochmodus (`cook/[id]`), Vorlage `Main.dc.html`
1. Kopfzeile: Schließen (X), in der Mitte der Rezeptname und „Schritt n von m“, rechts der Mikrofon-Umschalter (aktiv: `accent`, mit `aria-pressed` bzw. `accessibilityState.selected`).
2. Segment-Fortschritt: ein Balken pro Schritt, 4 pt hoch.
3. Beim aktiven Mikrofon ein Hinweis: „Hört zu · sag ‚weiter‘, ‚zurück‘ oder ‚Timer‘“.
4. Schritt-Titel (34 Bold) und Schritt-Text (20).
5. „Für diesen Schritt“: gruppierte Liste mit Menge (Semibold, 72 pt breit) und Name. Ohne Zutaten steht dort „Keine neuen Zutaten“.
6. Timer-Knopf in `accentSoft` mit Rahmen in `accent`. Läuft der Timer, wird er gefüllt und zeigt „Timer läuft · mm:ss“.
7. Unten fest: Zurück (64 × 64) und „Fertig – weiter“ (64 hoch, `accent`). Beim letzten Schritt heißt der Knopf „Fertig – guten Appetit“.
- Wischen nach links/rechts wechselt den Schritt. Der Bildschirm bleibt an.

### Rezept-Übersicht (`recipe/[id]`), Vorlage `Final-Rezept.dc.html` (Aufbau von C)
1. Foto über die volle Breite, 300 pt hoch. Darüber Zurück, Gefällt mir und Speichern als runde Knöpfe (Weiß, 92 % deckend).
2. Kicker, z. B. „Backen · 1 h 50 Min · 5 Schritte“.
3. Titel (34 Bold).
4. Intro bzw. Zitat der Autorin oder des Autors (17, `textTertiary`).
5. Autor-Zeile zwischen Haarlinien: Avatar 40, Name, „n Rezepte · n gefällt das“, Pille „Folgen“ (44 hoch, `accentSoft` mit Text in `accent`).
6. „Zutaten“ mit einem Stepper rechts für die Portionen (− 12 Stück +). Darunter die gruppierte Liste, darunter „Alle anzeigen“.
7. Unten fest: „Kochen starten“ (56 hoch, Radius 16, `accent`).

### Entdecken / Feed (`(tabs)/entdecken`, `(tabs)/feed`), Vorlage `A-Feed.dc.html`
- Large Title mit einem Plus-Knopf („Neues Rezept“).
- Segmentierte Auswahl „Für alle / Folge ich“, 44 pt hoch.
- Karten: Foto 180 pt (Radius 16), Titel 18 Semibold, „Autor · Zeit · Schritte“, Herz mit Anzahl.
- Tab-Leiste (4 Tabs): Entdecken (`magnifyingglass`), Feed (`house`), Meine (`bookmark`), Profil (`person.crop.circle`).

## 5. Icons (SF Symbols, über `expo-symbols`)

| Zweck | Symbol |
|---|---|
| Schließen | `xmark` |
| Zurück | `chevron.left` |
| Fertig | `checkmark` |
| Mikrofon | `mic` / `mic.fill` (aktiv) |
| Timer | `timer` |
| Gefällt mir | `heart` / `heart.fill` |
| Speichern | `bookmark` / `bookmark.fill` |
| Neues Rezept | `plus` |
| Rezept scannen | `camera` |
| Kochen starten | `play.fill` |
| Zeit | `clock` |

Auf Android und im Web gibt es Ersatz-Icons mit demselben Strich (Material Symbols Rounded).

## 6. Bewegung und Haptik

- Schrittwechsel: horizontales Schieben, 250 ms, Spring (damping 20). Bei „Bewegung reduzieren“ wird stattdessen überblendet.
- „Fertig“: `Haptics.impactAsync(Medium)`. Zurück: `selectionAsync()`.
- Timer abgelaufen: `notificationAsync(Success)` plus lokale Benachrichtigung mit Ton.
- Liken und Speichern: kurzes Skalieren des Icons (1 → 1,15 → 1), dazu `selectionAsync()`.

## 7. Barrierefreiheit (Pflicht)

- Dynamic Type bis „AX5“. Der Kochmodus scrollt dann den Schritt-Text, die Knöpfe bleiben unten fest.
- VoiceOver: Icon-Knöpfe mit `accessibilityLabel`, Umschalter mit `accessibilityState`, Fortschritt als „Schritt 2 von 5“.
- Hell und Dunkel folgen der Systemeinstellung.
- Kontrast wie in Abschnitt 1. Ein Design-Review (`design-superpowers:design-review`) läuft vor jeder Auslieferung.
