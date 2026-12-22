# Mini-Server für den Rezept-Scan

Liest Fotos oder Text eines Rezepts mit Claude aus. Die Webseite schickt sie hierher, weil der Claude-Schlüssel nie in die Webseite darf. Läuft im kostenlosen Plan von Deno Deploy.

**Ablauf:** Herkunft → Einrichtung → Zugangscode → Eingabe → Tageslimit → Claude → Prüfung der Antwort. Erst danach bekommt die App das Rezept und öffnet es im Editor zum Vergleichen. Fotos und Texte werden weder gespeichert noch protokolliert.

| Datei | Inhalt |
|---|---|
| `recipe.ts` | Anweisung an Claude, Antwort-Schema, Prüfung und Grenzen (auch von der App genutzt) |
| `handler.ts` | Ablauf und Schutz, ohne Deno-Abhängigkeit |
| `quota.ts` | Tageszähler in Deno KV (nur eine Zahl pro Tag) |
| `main.ts` | Start, Einstellungen und Verbindung zu Claude |

Tests: `src/features/scan/*.test.ts` (Jest) und `deno task check`, `deno task test` in diesem Ordner.

## Einrichten

1. Auf https://console.deno.com mit GitHub anmelden und eine Organisation anlegen (Free).
2. „New App“, dann das Repository `essen_app` wählen. In der Build-Konfiguration als App-Verzeichnis `server` eintragen. Der Rest steht in `deno.json`.
3. Unter „Databases“ eine **Deno KV**-Datenbank anlegen und der App zuweisen. Ohne sie verweigert der Server den Scan.
4. Umgebungsvariablen, beide als **Secret** und nur für **Production**:
   - `ANTHROPIC_API_KEY`
   - `SCAN_ACCESS_CODE` (mindestens 16 Zeichen, sonst bleibt der Scan aus)
5. Die Production-Adresse der App (`https://<app>.<organisation>.deno.net`, keine Vorschau-Adresse) in `src/features/scan/config.ts` eintragen. Solange sie leer ist, zeigt die Webseite keinen Scan an.

Fehlt etwas, antwortet der Server mit `not_configured`, und im Protokoll der App steht, was fehlt.

Die Geheimnisse nur für Production freigeben: Vorschau-Versionen haben eine eigene Datenbank und damit ein eigenes Tageslimit.

Freiwillige Einstellungen: `SCAN_DAILY_LIMIT` (Standard 30 pro Tag), `SCAN_MODEL`, `SCAN_ALLOWED_ORIGINS`.

## Kosten begrenzen

Das Tageslimit zählt jeden Aufruf vor Claude, auch erfolglose und abgebrochene. Pro gezähltem Scan gibt es höchstens einen Aufruf, denn der Server wiederholt nicht von selbst. Zusätzlich in der Claude Console ein monatliches Ausgabenlimit setzen.

## Bekannte Grenzen

- Die Sperre nach zehn falschen Codes gilt nur im Speicher der laufenden Instanz und nach der gemeldeten IP-Adresse, die sich fälschen lassen könnte. Gegen Erraten schützt deshalb vor allem die Länge des Codes.
- Der Zugangscode liegt im Browser unter der Adresse `theofeldmann.github.io`. Andere GitHub-Pages-Seiten desselben Kontos könnten ihn lesen. Dort also nur eigenen, vertrauenswürdigen Code veröffentlichen.
- Während Claude liest, sendet der Server alle drei Sekunden ein Leerzeichen, damit Deno Deploy ihn nicht als untätig beendet. Der HTTP-Status ist dann schon 200, Fehler stehen im Inhalt (`{ "error": … }`).
- Ohne zugewiesene Datenbank nimmt `Deno.openKv()` still einen Speicher pro Instanz, das Tageslimit wäre dann wertlos. Der Server prüft deshalb, ob `DENO_KV_PATH_PREFIX` + `DENO_KV_DEFAULT_PATH` eine Netzadresse ergibt. `SCAN_LOCAL_KV=1` schaltet die Prüfung für Tests auf dem eigenen Rechner ab, auf Deno Deploy wirkt es nicht.
- Deno KV speichert in den USA. Dort liegt nur die Anzahl der Scans pro Tag.
