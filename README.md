# Minimal Chess

Online-Schach mit privaten Raumcodes, Einladungslinks, serverseitig geprüften Zügen und Uhren. Lokales Spiel und Bot bleiben verfügbar.

## Start

Node.js 22: `npm test` und `npm start`. Öffne http://localhost:10000.

## Render

Web Service aus diesem Repository erstellen, Node, Branch main, Build `npm install && npm test`, Start `npm start`, Free (optional). Alternativ render.yaml als Blueprint verwenden. Health Check: /health.

Räume bleiben bei laufendem Server im Arbeitsspeicher, laufen nach sechs Stunden Inaktivität ab und gehen bei Neustart verloren. Kein Login, keine Datenbank. Einladung nur an gewünschte Mitspieler weitergeben. Der erste Beitritt reserviert Schwarz; die Session im selben Tab ermöglicht Wiederverbindung. Uhren starten mit dem ersten Zug. Die Online-Verbindung verwendet HTTP-Polling.

## Soundeffekte

Jeder neue gültige Zug spielt Deep Wind (0,6 s). Bei Schachmatt folgt nach der Gleitanimation der gekürzte Victory Sound. Die Klänge werden nach der ersten Browserinteraktion freigegeben; beim Laden alter Spielstände werden sie nicht erneut abgespielt. Keine Hintergrundmusik.
