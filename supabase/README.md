# Datenbank (Supabase)

| Ordner | Inhalt |
|---|---|
| `migrations/` | Tabellen, Regeln (Check-Constraints, Trigger), Rechte und Row Level Security. Wird später auf das echte Projekt (Region Frankfurt) angewendet. |
| `tests/database/` | pgTAP-Tests: für jede Zugriffsregel ein Test, der prüft, dass Fremde nichts lesen oder ändern können. |
| `tests/local/` | **Nur für lokale Tests:** eine Nachbildung der Supabase-Teile (`auth.uid()`, Rollen, Speicher) und Hilfsfunktionen. Wird nie auf ein echtes Projekt angewendet. |

## Tests ausführen

```bash
npm run test:db
```

Startet ein frisches, temporäres Postgres, spielt Nachbildung und Migrationen ein und führt alle Tests mit `pg_prove` aus. Voraussetzung: Postgres 15+ mit pgTAP (`apt-get install postgresql-16-pgtap`).

Die Nachbildung bildet auch die Upload-Abläufe des echten Speicher-Servers nach:
- `tests.storage_upload`: erst eine Probe mit den Rechten des Nutzers, die zurückgerollt wird, dann dasselbe Schreiben mit Admin-Rechten. Überschreiben läuft als `INSERT … ON CONFLICT DO UPDATE`.
- `tests.storage_signed_url` und `tests.storage_signed_upload`: signierter Link, also nur die Probe beim Anfordern und das Schreiben später ohne Regelprüfung.

Zum Schluss startet das Skript zwei echte Datenbank-Sitzungen gleichzeitig. Damit prüft es, dass parallele Uploads und Meldungen die Limits nicht überlisten.

Sobald das Supabase-Projekt existiert, kommt ein zweiter Testlauf gegen die echte lokale Supabase-Umgebung (`supabase start`). Dazu gehören echte Uploads über den Speicher-Server, auch über signierte Links, die das Tageslimit prüfen. Dabei wird auch bestätigt, dass die Migration den Trigger auf `storage.objects` anlegen darf. Die Hilfen aus `tests/local/` werden dafür in eine Variante ohne `create role` überführt.

## Wichtigste Regeln

- **RLS auf jeder Tabelle**, Rechte pro Spalte: `is_admin`, `like_count`, `source_type`, `source_url` und der Besitzer sind von der App aus nicht änderbar.
- **Sichtbarkeit:** `private` (nur ich), `followers` (wer mir folgt), `public` (nur Start-Rezepte). Nutzer können nichts öffentlich machen.
- **Herkunft:** Importierte Rezepte sind immer privat. KI-Rezepte bleiben privat, bis jemand „eigenes Rezept“ bestätigt. Kopien fremder Rezepte gelten als importiert. Nicht sichtbare Rezepte lassen sich nicht kopieren.
- **Blockieren** wirkt in beide Richtungen und beendet das Folgen. **Melden** blendet den Inhalt für den Meldenden sofort aus. **Gesperrte** Nutzer sind unsichtbar und können nichts posten.
- **Bilder:** privater Bucket, Upload nur in den eigenen Ordner `<user-id>/…`, nur JPEG/WebP, max. 5 MB, max. 50 Uploads pro Tag. Ein Bild ist nur sichtbar, wenn das zugehörige Rezept oder Profil sichtbar ist. Fremde Bilder lassen sich nicht in eigene Rezepte einbauen.
- **Konto löschen:** Durch den Fremdschlüssel verschwinden Profil, Rezepte, Likes und Folgen. Bilder und Apple-Tokens entfernt in Phase 6 die Edge Function `delete-account`.

## Bewusste Entscheidungen für v1

- „Follower“ heißt: Jeder angemeldete Nutzer kann folgen, ohne Bestätigung. Für einen Kreis aus Freunden reicht das. Folge-Anfragen wären eine Erweiterung für Phase 2.
- Admins sehen für die Moderation alle Profile und alle nicht privaten Inhalte, auch gemeldete, ausgeblendete und gesperrte, aber nie private Rezepte.
- **Melden:** Jedes Ziel nur einmal, höchstens 20 Meldungen pro Tag. Gemeldete Rezepte und Nutzer verschwinden sofort für den Meldenden. Bereits blockierte Nutzer lassen sich trotzdem melden.
- **Ausgeblendete Rezepte** (`hidden_at`, setzt nur die Moderation) lassen sich nicht per Kopie wieder veröffentlichen.
- **Upload-Limit:** Höchstens 50 Uploads (neu, überschrieben oder verschoben) in 24 Stunden und höchstens 500 Dateien pro Nutzer. Der Supabase-Speicher-Server prüft die RLS-Regeln nur mit einem Probe-Insert, den er zurückrollt. Bei signierten Upload-Links prüft er beim späteren Hochladen gar nicht mehr. Deshalb zählt ein Trigger auf `storage.objects` beim **tatsächlichen Schreiben**, unter einer Sperre pro Nutzer, in `private.upload_log`. So greifen beide Grenzen auf jedem Weg: normal, Überschreiben, signierter Link, Löschen und neu Hochladen, gleichzeitige Uploads.
- **Melden:** Zeitpunkt und Status setzt der Server. Das Tageslimit wird unter einer Sperre geprüft, damit gleichzeitige Meldungen es nicht überlisten.

## Bekannte Grenzen

- Wer ein fremdes Rezept von Hand abtippt, kann es als „eigenes“ anlegen. Das kann keine Datenbank erkennen. Dagegen helfen die Nutzungsbedingungen und das Melden mit Grund „copyright“. Import und KI speichern ihre Entwürfe in Phase 5 serverseitig, damit die App sie nicht umetikettieren kann.
- Ein sichtbares fremdes Bild kann man herunterladen (oder serverseitig kopieren) und als eigenes hochladen. Das kann keine Datenbank verhindern. Die Kopierfunktion der App übernimmt deshalb nie Bilder.
- Supabase prüft beim Upload nur den angegebenen Dateityp, nicht den Inhalt. Die App wandelt jedes Bild vor dem Upload neu in JPEG um (Phase 4). Dabei verschwinden auch die Metadaten.

## Regeln für künftige Migrationen

- Neue Tabellen in `public` bekommen **keine** automatischen Rechte mehr: Rechte und RLS-Regeln ausdrücklich vergeben.
- Neue Funktionen in `public` sind über die API aufrufbar. Deshalb immer `revoke all on function … from public, anon` und gezielt `grant`. Hilfsfunktionen gehören ins Schema `private`.
- Ein Test (`01_rls_enabled`) schlägt fehl, wenn sich die Rechte von anon/authenticated unerwartet ändern.

## Rezept-Scan (Mini-Server)

`functions/scan-recipe` liest Fotos oder Text eines Rezepts mit Claude aus. Die Webseite schickt die Fotos dorthin, weil der Claude-Schlüssel nie in die Webseite darf.

**Ablauf:** Herkunft → Einrichtung → Zugangscode → Eingabe → Tageslimit → Claude → Prüfung der Antwort. Erst danach bekommt die App das Rezept und öffnet es im Editor zum Vergleichen. Fotos und Texte werden weder gespeichert noch protokolliert.

| Datei | Inhalt |
|---|---|
| `recipe.ts` | Anweisung an Claude, Antwort-Schema, Prüfung und Grenzen (auch von der App genutzt) |
| `handler.ts` | Ablauf und Schutz, ohne Deno-Abhängigkeit |
| `index.ts` | Verbindung zu Claude und zur Datenbank |
| `migrations/20261222120000_scan_usage.sql` | Tageszähler, läuft auch allein in einem leeren Projekt |

**Einrichten** (eigenes Supabase-Projekt, nicht das von Fridged):

1. Nur die Migration `20261222120000_scan_usage.sql` anwenden. Die Community-Tabellen kommen später.
2. Funktion `scan-recipe` mit `verify_jwt = false` veröffentlichen.
3. Im Dashboard unter Edge Functions → Secrets eintragen: `ANTHROPIC_API_KEY` und `SCAN_ACCESS_CODE` (mindestens 16 Zeichen, sonst bleibt der Scan aus).
4. Die Adresse der Funktion in `src/features/scan/config.ts` eintragen. Solange sie leer ist, zeigt die App keinen Scan an.

Freiwillige Einstellungen: `SCAN_DAILY_LIMIT` (Standard 30 pro Tag), `SCAN_MODEL`, `SCAN_ALLOWED_ORIGINS`.

**Kosten begrenzen:** Das Tageslimit zählt jeden Aufruf vor Claude, auch erfolglose und abgebrochene. Pro gezähltem Scan gibt es höchstens einen Aufruf, denn der Server wiederholt nicht von selbst. Zusätzlich in der Claude Console ein monatliches Ausgabenlimit setzen.

**Bekannte Grenzen:**

- Die Sperre nach zehn falschen Codes gilt nur im Speicher der laufenden Instanz und nach der gemeldeten IP-Adresse, die sich fälschen lassen könnte. Gegen Erraten schützt deshalb vor allem die Länge des Codes.
- Der Zugangscode liegt im Browser unter der Adresse `theofeldmann.github.io`. Andere GitHub-Pages-Seiten desselben Kontos könnten ihn lesen. Dort also nur eigenen, vertrauenswürdigen Code veröffentlichen.
- Kommen später die älteren Community-Migrationen dazu, verlangt `supabase db push` vermutlich `--include-all`, weil die Scan-Migration dann schon angewendet ist.
