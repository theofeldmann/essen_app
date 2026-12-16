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

Die Nachbildung bildet auch den Upload-Ablauf des echten Speicher-Servers nach: erst eine Probe mit den Rechten des Nutzers, die zurückgerollt wird, dann das Schreiben mit Admin-Rechten (`tests.storage_upload`).

Sobald das Supabase-Projekt existiert, kommt ein zweiter Testlauf gegen die echte lokale Supabase-Umgebung (`supabase start`). Dazu gehören echte Uploads über den Speicher-Server, die das Tageslimit prüfen. Die Hilfen aus `tests/local/` werden dafür in eine Variante ohne `create role` überführt.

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
- **Upload-Limit:** Höchstens 50 neue oder überschriebene Dateien in 24 Stunden und höchstens 500 Dateien pro Nutzer. Die Prüfung darf nur lesen, weil der Supabase-Speicher-Server die Regeln mit einem Probe-Insert prüft, den er zurückrollt. Wer löscht und neu hochlädt, kann mehr als 50 Uploads am Tag machen, belegt aber nie mehr als 500 × 5 MB Speicher.
- **Melden:** Zeitpunkt und Status setzt der Server. Das Tageslimit wird unter einer Sperre geprüft, damit gleichzeitige Meldungen es nicht überlisten.

## Bekannte Grenzen

- Wer ein fremdes Rezept von Hand abtippt, kann es als „eigenes“ anlegen. Das kann keine Datenbank erkennen. Dagegen helfen die Nutzungsbedingungen und das Melden mit Grund „copyright“. Import und KI speichern ihre Entwürfe in Phase 5 serverseitig, damit die App sie nicht umetikettieren kann.
- Ein sichtbares fremdes Bild kann man herunterladen (oder serverseitig kopieren) und als eigenes hochladen. Das kann keine Datenbank verhindern. Die Kopierfunktion der App übernimmt deshalb nie Bilder.
- Supabase prüft beim Upload nur den angegebenen Dateityp, nicht den Inhalt. Die App wandelt jedes Bild vor dem Upload neu in JPEG um (Phase 4). Dabei verschwinden auch die Metadaten.

## Regeln für künftige Migrationen

- Neue Tabellen in `public` bekommen **keine** automatischen Rechte mehr: Rechte und RLS-Regeln ausdrücklich vergeben.
- Neue Funktionen in `public` sind über die API aufrufbar. Deshalb immer `revoke all on function … from public, anon` und gezielt `grant`. Hilfsfunktionen gehören ins Schema `private`.
- Ein Test (`01_rls_enabled`) schlägt fehl, wenn sich die Rechte von anon/authenticated unerwartet ändern.
