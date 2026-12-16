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

Sobald das Supabase-Projekt existiert, laufen dieselben Tests zusätzlich mit `supabase test db` gegen die lokale Supabase-Umgebung.

## Wichtigste Regeln

- **RLS auf jeder Tabelle**, Rechte pro Spalte: `is_admin`, `like_count`, `source_type`, `source_url` und der Besitzer sind von der App aus nicht änderbar.
- **Sichtbarkeit:** `private` (nur ich), `followers` (wer mir folgt), `public` (nur Start-Rezepte). Nutzer können nichts öffentlich machen.
- **Herkunft:** Importierte Rezepte sind immer privat. KI-Rezepte bleiben privat, bis jemand „eigenes Rezept“ bestätigt. Kopien fremder Rezepte gelten als importiert. Nicht sichtbare Rezepte lassen sich nicht kopieren.
- **Blockieren** wirkt in beide Richtungen und beendet das Folgen. **Melden** blendet den Inhalt für den Meldenden sofort aus. **Gesperrte** Nutzer sind unsichtbar und können nichts posten.
- **Bilder:** privater Bucket, Upload nur in den eigenen Ordner `<user-id>/…`, nur JPEG/WebP, max. 5 MB, max. 50 Uploads pro Tag. Ein Bild ist nur sichtbar, wenn das zugehörige Rezept oder Profil sichtbar ist. Fremde Bilder lassen sich nicht in eigene Rezepte einbauen.
- **Konto löschen:** Durch den Fremdschlüssel verschwinden Profil, Rezepte, Likes und Folgen. Bilder und Apple-Tokens entfernt in Phase 6 die Edge Function `delete-account`.

## Bewusste Entscheidungen für v1

- „Follower“ heißt: Jeder angemeldete Nutzer kann folgen, ohne Bestätigung. Für einen Kreis aus Freunden reicht das. Folge-Anfragen wären eine Erweiterung für Phase 2.
- Admins sehen für die Moderation alle nicht privaten Inhalte, auch gemeldete und gesperrte, aber nie private Rezepte.
