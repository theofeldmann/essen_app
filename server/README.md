# Mini-Server für den Rezept-Scan

Liest Fotos oder Text eines Rezepts mit Claude aus. Die Webseite schickt sie hierher, weil der Claude-Schlüssel nie in die Webseite darf. Läuft im kostenlosen Hobby-Plan von Vercel, in einem eigenen Projekt.

**Ablauf:** Herkunft → Einrichtung → Zugangscode → Eingabe → Tageslimit → Claude → Prüfung der Antwort. Erst danach bekommt die App das Rezept und öffnet es im Editor zum Vergleichen. Fotos und Texte werden weder gespeichert noch protokolliert.

| Datei | Inhalt |
|---|---|
| `recipe.ts` | Anweisung an Claude, Antwort-Schema, Prüfung und Grenzen (auch von der App genutzt) |
| `handler.ts` | Ablauf und Schutz, ohne Abhängigkeit vom Anbieter |
| `quota.ts` | Tageszähler, ohne Abhängigkeit vom Speicher |
| `blob.ts` | Speicher des Zählers: eine Datei mit einer Zeile in Vercel Blob |
| `api/scan.ts` | Vercel-Funktion: Einstellungen und Verbindung zu Claude |
| `vercel.json` | Region Frankfurt, Zeitlimit, Abbruch beim Schließen der App |
| `public/` | das Einzige, was außer der Funktion öffentlich ausgeliefert wird |

Prüfen: `npx jest` im Hauptordner, `npm ci && npm run check` in diesem Ordner.

## Einrichten

1. Auf https://vercel.com „Add New → Project“ wählen und das Repository `essen_app` importieren.
   - **Root Directory:** `server`
   - **Framework Preset:** „Other“
   - Der Rest steht in `vercel.json`. Der Scan ist danach noch gesperrt.
2. Im neuen Projekt unter „Storage“ einen **Blob**-Speicher anlegen, Zugriff **Private**, und mit dem Projekt verbinden. Den vorgeschlagenen Variablennamen nicht ändern.
3. Unter „Settings → Environment Variables“ zwei Werte eintragen, beide als **Sensitive** und nur für **Production**. Beides nie in einen Chat schreiben.
   - `ANTHROPIC_API_KEY`: in der Claude Console (https://platform.claude.com) unter „API Keys“ erstellen, eigens für diese App
   - `SCAN_ACCESS_CODE`: selbst ausdenken, mindestens 16 Zeichen, sonst bleibt der Scan aus. Die App fragt beim ersten Scan danach.
4. Unter „Deployments“ beim obersten Eintrag „Redeploy“ wählen. Erst dann gelten Speicher und Werte.
5. Die Production-Adresse von der Projektseite unter „Domains“ nehmen, `/api/scan` anhängen und in `src/features/scan/config.ts` eintragen. Adressen einzelner Deployments sind durch eine Vercel-Anmeldung geschützt und funktionieren nicht. Die Adresse ist nicht geheim, Claude Code kann den Eintrag machen. Solange sie leer ist, zeigt die Webseite keinen Scan an.

Fehlt etwas, antwortet der Server mit `not_configured`, und in den Logs der Funktion steht, was fehlt. Der Hobby-Plan zeigt Logs nur eine Stunde lang: einen Scan auslösen und gleich danach nachsehen.

Zum Schluss mindestens **zwei** Scans testen: Der erste legt die Zählerdatei an, erst der zweite überschreibt sie.

Freiwillige Einstellungen: `SCAN_DAILY_LIMIT` (Standard 30 pro Tag, höchstens 50), `SCAN_MODEL`, `SCAN_ALLOWED_ORIGINS`.

## Kosten begrenzen

- Das Tageslimit zählt jeden Aufruf vor Claude, auch erfolglose und abgebrochene. Pro gezähltem Scan gibt es höchstens einen Aufruf, denn der Server wiederholt nicht von selbst.
- In der Claude Console zusätzlich ein monatliches Ausgabenlimit setzen.
- Der Hobby-Plan kostet nichts. Ist die Freigrenze von Blob überschritten (2.000 Schreibvorgänge im Monat), sperrt Vercel den Speicher für 30 Tage, und der Scan bleibt so lange aus. 30 Scans am Tag brauchen rund 930.
- Alle Projekte eines Vercel-Kontos teilen sich dessen Freigrenzen. Eine Blob-Sperre könnte deshalb auch andere Projekte treffen, die Blob nutzen.

## Bekannte Grenzen

- Die Sperre nach zehn falschen Codes gilt pro IP-Adresse und nur im Speicher der laufenden Instanz. Gegen Erraten schützt deshalb vor allem die Länge des Codes.
- Der Zugangscode liegt im Browser unter der Adresse `theofeldmann.github.io`. Andere GitHub-Pages-Seiten desselben Kontos könnten ihn lesen. Dort also nur eigenen, vertrauenswürdigen Code veröffentlichen.
- Vercel nimmt höchstens 4,5 MB pro Anfrage an. Die App verkleinert Fotos passend (`SCAN_LIMITS`).
- Während Claude liest, sendet der Server alle drei Sekunden ein Leerzeichen, damit die Verbindung offen bleibt. Der HTTP-Status ist dann schon 200, Fehler stehen im Inhalt (`{ "error": … }`).
- Steht in `scan-zaehler.txt` etwas Unlesbares, bleibt der Scan aus. Dann die Datei im Blob-Speicher löschen, sie entsteht neu.
- Das Repository muss öffentlich bleiben: Bei privaten Repositories baut der Hobby-Plan nur Commits des Kontoinhabers.
