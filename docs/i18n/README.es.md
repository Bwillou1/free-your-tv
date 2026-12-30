# free-your-tv

Recupera tu sala de estar. Una experiencia de TV limpia, sin anuncios y lista para ver: sin suscripciones, sin desorden y sin rastreo.

[English](../../README.md) | [Français](README.fr.md) | [Español](README.es.md) | [Deutsch](README.de.md)

## Descripción

`free-your-tv` es un lanzador de TV y reproductor HLS web/PWA de código abierto (licencia MIT). Funciona sin servidor central, no aloja vídeos y no incluye enlaces de transmisión codificados.

- **Descubrimiento dinámico:** consulta la API pública `iptv-org` en el cliente y verifica los manifiestos `#EXTM3U` desde el navegador.
- **Guía horaria (EPG) de 2 horas:** lectura XMLTV bajo demanda (`epg.pw` compatible con CORS y directorio `iptv-org`).
- **Control remoto QR descentralizado (Nostr NIP-44):** emparejamiento entre teléfono y TV sin cuenta, sin contraseña y sin servidor central.
- **Escudo de transmisiones y control JSON (`site/config.json`, `site/blocklist.json`):** rechaza flujos DRM, cifrados, bloqueados o con error HTTP 401/403/451, incluso durante la reproducción.
- **Interfaz en 4 idiomas:** inglés, francés, español y alemán.

## Enlaces útiles

- Sitio web: https://bwillou1.github.io/free-your-tv/
- Aplicación en vivo: https://bwillou1.github.io/free-your-tv/app/
- Instalación TV asistida por IA (todas las TV): [scripts/AI_INSTALL_ALL_TVS.md](../../scripts/AI_INSTALL_ALL_TVS.md)
- Formatos TV (webOS, Tizen, Android TV / Fire TV, Roku): [packaging/README.md](../../packaging/README.md)
- Guía nativa Roku: [roku/README.md](../../roku/README.md)
- Guía Samsung Tizen: [packaging/tizen/README.md](../../packaging/tizen/README.md)
- Guía LG webOS: [packaging/webos/README.md](../../packaging/webos/README.md)
- Guía Android TV: [packaging/android-tv/README.md](../../packaging/android-tv/README.md)
- Matriz de compatibilidad TV: [COMPATIBILITY.md](../../COMPATIBILITY.md)
- Fuentes y créditos: [CREDITS.md](../../CREDITS.md)
- Información legal: [LEGAL.md](../../LEGAL.md)

## Desarrollo

```sh
npm install
npm run dev
npm run typecheck
npm run build
```
