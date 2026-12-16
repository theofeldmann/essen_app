# Plan: Koch-App mit Schritt-für-Schritt-Kochmodus (Arbeitstitel „Schritt“)

## Context

Beim Backen nervt es, auf dem Handy ein langes Textrezept immer wieder hoch und runter zu scrollen, mit mehligen Fingern. Die Idee: eine Koch-App, in der **jeder Schritt den ganzen Bildschirm ausfüllt**, mit genau den Zutaten und dem Timer, die man für diesen Schritt braucht. Mit „Fertig“ geht es zum nächsten Schritt. Dazu kommt eine kleine **Community wie Social Media für Köche**: Rezepte hochladen, Leuten folgen, Rezepte liken und speichern.

Das Repo `theofeldmann/essen_app` ist leer, wir fangen also ganz neu an.

**Entscheidungen aus dem Interview:**

| Thema | Entscheidung |
|---|---|
| Zielgruppe v1 | Du und deine Freunde (TestFlight), öffentlicher App Store erst in Phase 2 |
| Technik | Expo (React Native, TypeScript) + Supabase, zuerst für iPhone |
| Kochmodus | Basis-Paket, Timer pro Schritt, Portionen umrechnen, **Sprachsteuerung schon in v1** |
| Rezepte rein | Eigener Editor, Link-Import (nur privat), KI zerlegt Foto/Text, deine Start-Rezepte |
| Social v1 | Anmelden mit Apple, Profil, Folgen, Feed, Likes, Speichern, Melden und Blockieren. Kommentare und öffentliche Suche kommen in Phase 2 |

---

## 1. Blindspot-Pass: deine „Unknown Unknowns“

Zu jedem Punkt: **Was ist es**, **warum würde es dich erwischen**, und **welcher Satz** deshalb in den Auftrag gehört.

| # | Was ist es | Warum würde es dich erwischen | Satz für den Auftrag |
|---|---|---|---|
| 1 | **Apples Regeln für Inhalte von Nutzern** (Guideline 1.2) | Apple lehnt Apps ab, wenn Wortfilter, Melden, Blockieren, Nutzungsbedingungen mit Null-Toleranz-Klausel oder eine Kontaktadresse fehlen. Meldungen müssen zügig bearbeitet werden (etwa 24 h). Das gilt auch schon für externe TestFlight-Tester. | „Wortfilter, Melden (der Inhalt verschwindet sofort für den Meldenden), Blockieren, Zustimmung zu den Nutzungsbedingungen bei der Registrierung, Kontaktadresse und ein Admin-Bereich für Meldungen gibt es ab dem ersten Social-Feature.“ |
| 2 | **Konto löschen in der App** (Guideline 5.1.1) | Wer ein Konto anlegen kann, muss es in der App selbst löschen können. Bei „Anmelden mit Apple“ müssen zusätzlich die Apple-Tokens über Apples Schnittstelle zurückgenommen werden. | „Konto löschen entfernt alle Daten und Bilder und nimmt die Apple-Tokens zurück (Schlüssel nur in der Edge Function).“ |
| 3 | **Urheberrecht bei Rezepten** | Texte und vor allem Fotos fremder Seiten oder Kochbücher sind geschützt. Das gilt auch, wenn die KI eine Kochbuchseite abtippt. Wer das veröffentlicht, riskiert Abmahnungen. | „Importierte und KI-erfasste Rezepte sind privat. Teilen geht nur nach der Bestätigung ‚eigenes Rezept‘, und nur bei KI-Rezepten. Die Herkunft eines Rezepts ist unveränderlich und wird an Kopien vererbt. Fremde Fotos werden nie übernommen.“ |
| 4 | **DSGVO** | Profile und Fotos sind personenbezogene Daten. KI-Aufrufe gehen an einen US-Anbieter, das ist eine Übermittlung in ein Drittland. TestFlight verlangt eine URL zur Datenschutzerklärung. Apple prüft beim Upload ein Privacy Manifest. | „Supabase in Frankfurt, Auftragsverarbeitungsverträge mit Supabase und Anthropic, ein Hinweis vor dem ersten KI-Upload, Datenschutzerklärung und Impressum als Webseite, Privacy Manifest in `app.json`.“ |
| 5 | **Versteckte Ortsdaten in Fotos (EXIF/GPS)** | Handyfotos enthalten oft den Aufnahmeort. Wer ein Foto aus der eigenen Küche hochlädt, verrät so die Wohnadresse. | „Vor jedem Upload werden die Metadaten entfernt, und das Bild wird verkleinert. Ein Test prüft das.“ |
| 6 | **Geheime Schlüssel in der App** | Alles, was in der App steckt (auch `EXPO_PUBLIC_…`-Variablen), kann jeder auslesen. Ein KI-Schlüssel in der App wird gestohlen und kostet dich Geld. | „KI- und Apple-Schlüssel leben nur in Supabase Edge Functions. Die Anmelde-Sitzung liegt im SecureStore.“ |
| 7 | **Row Level Security (RLS)** | Ohne RLS kann jeder mit dem öffentlichen App-Schlüssel alle Tabellen lesen und ändern. Das ist der häufigste Supabase-Fehler. | „RLS ist auf jeder Tabelle aktiv. Für jede Regel gibt es einen automatischen Test, der prüft, dass Fremde nichts lesen oder ändern können.“ |
| 8 | **Link-Import als Einfallstor (SSRF)** | Der Server ruft fremde URLs auf. Ohne Schutz kann man ihn auf interne Adressen schicken (auch über Weiterleitungen oder Tricks mit DNS und IPv6) oder mit riesigen Seiten lahmlegen. | „Der Import erlaubt nur https und blockiert private IPv4- und IPv6-Adressen, auch nach Weiterleitungen, mit Zeit- und Größenlimit.“ |
| 9 | **Küche ohne WLAN** | Wenn das Netz im Kochmodus wegbricht, ist das Rezept weg, ausgerechnet mitten im Teig. | „Gespeicherte, eigene und Start-Rezepte sind offline verfügbar. Der Kochmodus braucht weder Internet noch Login.“ |
| 10 | **Mengen umrechnen ist knifflig** | ½ TL × 1,5 ergibt einen krummen Wert. „1 Prise“ oder „nach Geschmack“ lassen sich nicht skalieren, und 1,5 Eier sind Unsinn. | „Mengen werden als Zahl plus Einheit gespeichert, mit Brüchen, ‚nicht skalierbar‘ und sinnvollem Runden, abgesichert durch Unit-Tests.“ |
| 11 | **Timer bei gesperrtem Handy** | Eine App darf im Hintergrund nicht einfach weiterzählen. Ohne geplante Benachrichtigung verpasst man das Ende, und nach einem Neustart wäre der Timer weg. | „Timer werden als lokale Benachrichtigung geplant und auf gespeicherten Endzeiten aufgebaut, damit sie App-Wechsel, Sperrbildschirm und Neustart überleben.“ |
| 12 | **Sprachsteuerung in der Küche** | Dunstabzug und Rührgerät sind laut. Beim Vorlesen hört die App sich selbst und schaltet ungewollt weiter (Echo). Sie braucht eine Mikrofon-Erlaubnis, und ohne Erkennung auf dem Gerät gehen Audiodaten an Apple. | „Sprache nur im Kochmodus nach Einschalten, Erkennung möglichst auf dem Gerät, nur feste Befehle, während des Vorlesens pausiert, mit sichtbarer Mikrofon-Anzeige.“ |
| 13 | **Expo Go reicht nicht** | In Expo Go hat der Apple-Login-Token die falsche „Audience“ (`host.exp.Exponent`) und wird von Supabase abgelehnt. Die Spracherkennung ist ein eigener nativer Baustein. Beides braucht einen eigenen „Development Build“ und dafür ein Apple-Entwicklerkonto. | „Ab Phase 4 (Login) nutzen wir einen Development Build über EAS. Davor wird das Apple-Entwicklerkonto geklärt.“ |
| 14 | **Laufende Kosten** | Apple-Entwicklerkonto 99 €/Jahr. Supabase Free pausiert Projekte nach einer Woche ohne Nutzung. EAS-Builds sind im Gratis-Tarif begrenzt. KI kostet pro Aufruf. | „Vor jeder kostenpflichtigen Stelle bekomme ich eine Kostenschätzung und gebe sie frei.“ |
| 15 | **Barrierefreiheit gehört zum Apple-Stil** | Echtes Apple-Design heißt: Dynamic Type, Dark Mode, VoiceOver und genug Kontrast. Wer das später nachrüstet, muss alles umbauen. | „Jeder Screen funktioniert mit großer Schrift, im Dark Mode und mit VoiceOver. Das wird im Design-Review geprüft.“ |
| 16 | **App-Name und Marke** | Namen wie „Chefkoch…“ sind geschützt, und viele Namen sind im App Store schon vergeben. | „Vor der Namenswahl prüfen wir App Store und Markenregister (DPMA/EUIPO).“ |
| 17 | **KI zerlegt falsch** | Die KI kann Mengen oder Schritte erfinden. Bei Backtemperaturen ist das ärgerlich, bei Allergenen gefährlich. | „Ein KI-Ergebnis ist immer ein Entwurf, den der Nutzer prüft und bestätigt, bevor es gespeichert wird.“ |
| 18 | **Bilder-Uploads missbrauchen** | Ohne Grenzen lädt jemand riesige oder falsche Dateien hoch, und Speicher und Kosten explodieren. | „Speicher-Regeln: nur eigene Ordner, nur JPEG/WebP, maximal 5 MB, Uploads pro Tag begrenzt.“ |
| 19 | **Leere App beim ersten Start** | Ein Feed ohne Freunde ist leer. Dann wirkt die App kaputt, und Leute löschen sie sofort wieder. | „Ein Entdecken-Tab zeigt die Start-Rezepte, die für alle sichtbar sind, auch ohne Login.“ |

---

## 2. Verbesserter Auftrag (in sich vollständig, zum Kopieren)

> Baue eine iPhone-Koch-App mit Expo (TypeScript strict, expo-router) und Supabase (EU-Region Frankfurt).
>
> **Kochmodus (Herzstück):** Jeder Schritt füllt den ganzen Bildschirm, mit den Zutaten dieses Schritts und einem Timer als Knopf. Dazu Portionen-Umrechnung (Zahl plus Einheit, Brüche, nicht skalierbare Zutaten, sinnvolles Runden) und Sprachsteuerung: feste Befehle, Erkennung auf dem Gerät, während des Vorlesens pausiert, Mikrofon-Anzeige. Er funktioniert offline und ohne Login, der Bildschirm bleibt an, und Timer laufen als lokale Benachrichtigung mit gespeicherten Endzeiten.
>
> **Rezepte:** Sie entstehen im eigenen Editor, per Link-Import, per KI aus Foto oder Text oder kommen als Start-Rezepte, die für alle im Entdecken-Tab sichtbar sind. Importierte Rezepte sind immer privat. KI-Rezepte sind privat, bis jemand bestätigt, dass es ein eigenes Rezept ist. Die Herkunft ist unveränderlich und wird an Kopien vererbt, fremde Fotos werden nie übernommen. Ein KI-Ergebnis ist immer ein Entwurf zum Bestätigen. Der KI-Schlüssel liegt nur auf dem Server, mit Tageslimit, und vor der ersten Nutzung erscheint ein Datenschutzhinweis.
>
> **Social v1:** Anmelden mit Apple, Profil, Folgen, Feed, Likes, Speichern, Melden, Blockieren, Wortfilter, Zustimmung zu den Nutzungsbedingungen, Admin-Bereich für Meldungen. Konto löschen entfernt alle Daten und nimmt die Apple-Tokens zurück.
>
> **Design:** Apple-Stil nach den Human Interface Guidelines: Systemschrift, SF Symbols (`expo-symbols`), Dynamic Type, Dark Mode, VoiceOver, Haptik. Die Skills `design-superpowers:creative`, `:design`, `:ds-make`, `:design-review` und `frontend-design` fließen in die Entscheidungen ein.
>
> **Sicherheit:** RLS auf allen Tabellen mit Tests, Sitzung im SecureStore, Fotos ohne Metadaten, Upload-Grenzen, SSRF-Schutz beim Import (auch bei Weiterleitungen und IPv6), keine Geheimnisse in der App, Privacy Manifest. Vor jeder Auslieferung laufen `security-review` und die Supabase-Advisors.
>
> **Recht:** Auftragsverarbeitungsverträge mit Supabase und Anthropic, Datenschutzerklärung und Impressum, App-Name vorher im App Store und Markenregister prüfen.
>
> **Reihenfolge:**
> 1. Plan
> 2. Vier Designs
> 3. Fundament
> 4. Kochmodus offline
> 5. Konten, Editor und Sync (Development Build)
> 6. Import und KI
> 7. Social
> 8. Sprache
> 9. Prüfung und TestFlight
>
> **Stopps:** nach dem Plan, nach den vier Designs, vor jeder kostenpflichtigen Stelle und nach jeder Phase mit einem Ergebnis zum Ausprobieren. Vor jeder Auslieferung prüft ein unabhängiger Agent ohne Vorwissen das Ergebnis gegen diese Anforderungen.

---

## 3. Umsetzung in Phasen (mit Stopps)

### Phase 0 – Freigabe dieses Plans ⛔ STOPP

### Phase 1 – Vier Design-Richtungen ✅ erledigt: gewählt **A · Klar** mit Rezept-Aufbau von **C** → siehe `DESIGN.md`
- Mit `design-superpowers:creative` und `frontend-design` entstehen **4 deutlich verschiedene Richtungen**, jeweils mit denselben 3 Screens: **Kochmodus-Schritt**, **Rezept-Übersicht** und **Feed/Entdecken**. Mögliche Richtungen:
  - „Ruhig wie Apple Notes/Health, viel Weiß“
  - „Dunkler Küchenmodus mit hohem Kontrast“
  - „Warm und editorial mit großen Fotos“
  - „Verspielt mit kräftiger Akzentfarbe“
- Jede Richtung kommt als klickbare HTML-Vorschau (privates Artifact) in iPhone-Größe, in Hell und Dunkel. Es werden nur Elemente verwendet, die es auch nativ gibt (Systemschrift, SF Symbols, iOS-Blätter und -Listen), damit die Übersetzung in die App 1:1 klappt.
- Ergebnis: `DESIGN.md` mit Farben, Schriftgrößen, Abständen, Radien, Haptik und Animationen (mit `design-superpowers:ds-make`).

### Phase 2 – Fundament ✅ lokal fertig (App-Gerüst, Design-Tokens, Migrationen + 157 pgTAP-Tests + Parallel-Probe grün, Befunde aus drei Reviews eingearbeitet) – wartet auf den Stopp „Supabase-Projekt anlegen“
- Expo-Projekt (aktuelles SDK) mit expo-router, TypeScript strict, ESLint und Jest.
- **Datenmodell** (Supabase-Migrationen):
  - `profiles` (mit `is_admin`, Zeitpunkt der Zustimmung zu den Nutzungsbedingungen)
  - `recipes` (owner, title, servings, `visibility` private|followers|public, `source_type` own|imported|ai|seed, `origin_recipe_id`, source_url, `confirmed_own`)
  - `ingredients` (amount, unit, name, scalable, group), `steps` (position, text, timer_seconds, image), `step_ingredients`
  - `follows`, `likes`, `saves`, `blocks`, `reports`
- **Regeln, die die Datenbank erzwingt:**
  - `imported` ⇒ immer `private`
  - `ai` ⇒ `private`, solange `confirmed_own` nicht gesetzt ist
  - `public` ist nur für `seed` erlaubt
  - Ein Trigger macht `source_type` unveränderlich, Kopien erben ihn
- RLS-Regeln plus pgTAP-Tests für jede Tabelle. Speicher-Bucket mit Regeln pro Nutzer-Ordner. Start-Rezepte haben keinen Besitzer (`owner_id` leer) und werden serverseitig mit `service_role` eingespielt.
- ⛔ STOPP vor dem Anlegen des Supabase-Projekts (Organisation, Region, Kosten bestätigen). Danach: Tests zusätzlich gegen die echte lokale Supabase-Umgebung, mit echten Uploads über den Speicher-Server.

### Phase 3 – Kochmodus (das Herz), offline und ohne Login
- Ein Schritt pro Bildschirm, große „Fertig“-Fläche unten, Wischen zurück und weiter, Fortschrittsbalken, Haptik.
- Pro Schritt nur dessen Zutaten. Ein Blatt mit allen Zutaten zum Hochziehen. Ganz am Anfang ein „Mise en place“-Schritt mit allen Zutaten.
- `expo-keep-awake` hält den Bildschirm an. Timer laufen über `expo-notifications` und gespeicherte Endzeiten, mehrere gleichzeitig.
- `src/lib/scaling/`: Portionen umrechnen, vollständig mit Unit-Tests abgedeckt.
- Fortschritt wird gespeichert, damit es nach einem Anruf oder App-Neustart an derselben Stelle weitergeht.
- Deine Start-Rezepte liegen als JSON in `assets/seed/` (offline) und werden zusätzlich in die DB übernommen (Entdecken, Likes). **Die Rezepte selbst brauche ich von dir.**
- ⛔ STOPP: Du probierst den Kochmodus in Expo Go auf deinem iPhone aus. Das geht kostenlos, ohne Apple-Konto.

### Phase 4 – Konten, Editor, Sync ⛔ STOPP vorher: Apple-Entwicklerkonto und EAS (Kosten)
- Development Build über EAS. Anmelden mit Apple (`expo-apple-authentication` und Supabase `signInWithIdToken`), Sitzung im SecureStore, Zustimmung zu den Nutzungsbedingungen.
- Editor: Schritte anlegen und umsortieren, Zutaten per Antippen Schritten zuordnen, Timer, Fotos (`expo-image-picker` und `expo-image-manipulator`, damit Metadaten entfernt und Bilder verkleinert werden).
- Offline-Cache mit TanStack Query plus Persistenz für gespeicherte und eigene Rezepte.

### Phase 5 – Import und KI ⛔ STOPP vorher: KI-Kosten, AVV
- Edge Function `import-url`: liest das schema.org-`Recipe`-Format (JSON-LD) aus, mit SSRF-Schutz (#8), ohne fremde Fotos. Das Ergebnis ist ein privater Entwurf, den die Function selbst mit `service_role` als `imported` speichert. So kann die App ihn nicht umetikettieren.
- Edge Function `ai-parse`: Claude (kleines, günstiges Modell, Auswahl mit dem `claude-api`-Skill) mit strukturierter Ausgabe, Tageslimit und Datenschutzhinweis vor der ersten Nutzung. Das Ergebnis ist ein Entwurf zum Bestätigen, gespeichert von der Function als `ai`.

### Phase 6 – Social v1
- Profil, Folgen, Feed (`followers`), Entdecken-Tab (`public`/Start-Rezepte), Likes, Speichern.
- Wortfilter für Titel, Texte und Profile. Melden (der Inhalt verschwindet sofort für den Meldenden und landet in der Warteschlange). Ein Admin-Bereich für dich mit „Inhalt entfernen“ und „Nutzer sperren“. Blockieren in beide Richtungen, per RLS erzwungen. Kontaktadresse in den Einstellungen.
- Edge Function `delete-account`: löscht alle Daten und Dateien und nimmt die Apple-Tokens zurück.

### Phase 7 – Sprachsteuerung
- `expo-speech-recognition` mit Erkennung auf dem Gerät, wo möglich, `expo-speech` zum Vorlesen. Während des Vorlesens ist die Erkennung pausiert.
- Feste Befehle: „weiter“, „zurück“, „Timer starten“, „vorlesen“, „Zutaten“.
- Nur im Kochmodus nach Einschalten, mit Mikrofon-Anzeige und erklärenden Texten für die Erlaubnis-Abfragen.

### Phase 8 – Prüfung und TestFlight
- `security-review`, Supabase `get_advisors`, `design-superpowers:design-review` (HIG, Kontrast, Dynamic Type, VoiceOver).
- Datenschutzerklärung, Impressum, Nutzungsbedingungen als Webseite. Privacy Manifest prüfen.
- Unabhängiger Prüf-Agent ohne Vorwissen. Danach ⛔ STOPP vor dem Hochladen zu TestFlight.

---

## 4. Kritische Dateien / Struktur
- `src/app/` – Screens (expo-router): `(tabs)/index` (Entdecken), `(tabs)/feed`, `(tabs)/meine`, `(tabs)/profil`, `recipe/[id]`, `cook/[id]`, `editor/[id]`, `settings`, `admin`
- `src/features/cook/` – Ablauf des Kochmodus, Timer, Sprache
- `src/lib/scaling/`, `src/lib/units/` – Umrechnung (mit Tests)
- `src/design/` – Design-Tokens aus `DESIGN.md`
- `supabase/migrations/` – Tabellen, RLS, Trigger und Check-Regeln
- `supabase/tests/` – pgTAP-RLS-Tests
- `supabase/functions/{import-url,ai-parse,delete-account}/`
- `assets/seed/` – Start-Rezepte
- `app.json` – Texte für Erlaubnis-Abfragen, Privacy Manifest

## 5. Verifikation
- **Unit-Tests (Jest):** Umrechnen und Einheiten, JSON-LD-Parser, Zustand des Kochmodus (weiter, zurück, fortsetzen), Timer-Wiederherstellung aus gespeicherten Endzeiten.
- **Datenbank-Tests (pgTAP):**
  - Fremde und Blockierte lesen und schreiben nichts Privates.
  - `imported` und unbestätigte `ai`-Rezepte lassen sich nicht teilen.
  - `source_type` lässt sich nicht ändern.
  - Nach `delete-account` bleiben keine Reste in Tabellen und Speicher.
- **Edge Functions:** SSRF-Tests (localhost, 10.x, 169.254.x, `::1`, `fd00::/8`, Weiterleitung auf intern), Größen- und Zeitlimit, KI-Tageslimit.
- **Upload:** Testbild mit GPS-Daten hochladen und prüfen, dass das gespeicherte Bild keine EXIF-Daten mehr hat.
- **UI:** Screenshots per Expo-Web und Playwright für Design-Checks, echtes iOS über den EAS-Build und die Simulator-/Automatisierungs-Werkzeuge des Expo-MCP. Kochmodus-Durchlauf im Flugmodus und mit gesperrtem Bildschirm.
- **Vor jeder Auslieferung:** Ein unabhängiger Agent prüft das Ergebnis gegen deine Anforderungen und diesen Plan.

## 6. Was ich von dir brauche (an den Stopps)
- Deine Start-Rezepte (Text oder Fotos)
- Apple-Entwicklerkonto (99 €/Jahr) – vorhanden oder neu, vor Phase 4
- Supabase-Organisation für das Projekt
- Einverständnis zu KI-Kosten und Tageslimit
- Später: einen App-Namen und eine Kontaktadresse für die Nutzungsbedingungen und das Impressum
