# free-your-tv

Hol dir dein Wohnzimmer zurück. Ein aufgeräumtes, werbefreies TV-Erlebnis: ohne Abos, ohne Ballast und ohne Tracking.

[English](../../README.md) | [Français](README.fr.md) | [Español](README.es.md) | [Deutsch](README.de.md)

## Überblick

`free-your-tv` ist ein Open-Source-TV-Launcher und HLS-Player als Web-App/PWA (MIT-Lizenz). Die Anwendung benötigt keinen zentralen Server, hostet keine Videos und enthält keine fest kodierten Stream-URLs.

- **Dynamische Erkennung:** fragt die öffentliche `iptv-org`-API clientseitig ab und prüft `#EXTM3U`-Manifeste live im Browser.
- **2-Stunden-Programmführer (EPG):** XMLTV-Abruf auf Anfrage (CORS-fähiges `epg.pw` und `iptv-org`-Verzeichnis).
- **Dezentrale QR-Fernbedienung (Nostr NIP-44):** Kopplung zwischen Smartphone und TV ohne Konto, Passwort oder zentralen Server.
- **Stream-Schutz und JSON-Gate (`site/config.json`, `site/blocklist.json`):** blockiert DRM-, verschlüsselte, gesperrte oder HTTP-401/403/451-Streams sofort, auch während der Wiedergabe.
- **4 Sprachen:** Englisch, Französisch, Spanisch und Deutsch.

## Nützliche Links

- Website: https://bwillou1.github.io/free-your-tv/
- Live-App: https://bwillou1.github.io/free-your-tv/app/
- KI-gestützte TV-Installation (alle TVs): [scripts/AI_INSTALL_ALL_TVS.md](../../scripts/AI_INSTALL_ALL_TVS.md)
- TV-Pakete (webOS, Tizen, Android TV / Fire TV, Roku): [packaging/README.md](../../packaging/README.md)
- Native Roku-Anleitung: [roku/README.md](../../roku/README.md)
- Samsung-Tizen-Anleitung: [packaging/tizen/README.md](../../packaging/tizen/README.md)
- LG-webOS-Anleitung: [packaging/webos/README.md](../../packaging/webos/README.md)
- Android-TV-Anleitung: [packaging/android-tv/README.md](../../packaging/android-tv/README.md)
- TV-Kompatibilitätsliste: [COMPATIBILITY.md](../../COMPATIBILITY.md)
- Quellen und Danksagungen: [CREDITS.md](../../CREDITS.md)
- Rechtliche Hinweise: [LEGAL.md](../../LEGAL.md)

## Entwicklung

```sh
npm install
npm run dev
npm run typecheck
npm run build
```
