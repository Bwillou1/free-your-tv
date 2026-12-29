# free-your-tv

Reprenez le contrôle de votre salon. Une expérience TV épurée, sans publicité et prête à regarder : sans abonnement, sans encombrement et sans pistage.

[English](README.md) | [Français](README.fr.md) | [Español](README.es.md) | [Deutsch](README.de.md)

## Présentation

`free-your-tv` est un lanceur TV et lecteur HLS web/PWA open source (licence MIT). L'application fonctionne sans serveur central, n'héberge aucune vidéo et ne contient aucun lien de flux vidéo codé en dur.

- **Découverte dynamique :** interroge l'API publique `iptv-org` côté client et vérifie la disponibilité des flux `#EXTM3U` dans le navigateur.
- **Guide horaire (EPG) 2 heures :** lecture XMLTV à la demande (`epg.pw` compatible CORS et annuaire `iptv-org`).
- **Télécommande QR décentralisée (Nostr NIP-44) :** appairage téléphone vers TV sans compte, sans mot de passe et sans serveur central.
- **Bouclier de flux et goulot JSON (`site/config.json`, `site/blocklist.json`) :** refuse les flux DRM, chiffrés, bloqués ou renvoyant HTTP 401/403/451, y compris en cours de lecture.
- **Interface multilingue (4 langues) :** anglais, français, espagnol et allemand.

## Liens utiles

- Site web : https://bwillou1.github.io/free-your-tv/
- Application en direct : https://bwillou1.github.io/free-your-tv/app/
- Installation TV assistée par IA : [PROMPT.md](PROMPT.md)
- Formats TV (webOS, Tizen, Android TV / Fire TV, Roku) : [packaging/README.md](packaging/README.md)
- Matrice de compatibilité TV : [COMPATIBILITY.md](COMPATIBILITY.md)
- Sources et crédits : [CREDITS.md](CREDITS.md)
- Informations juridiques : [LEGAL.md](LEGAL.md)

## Développement

```sh
npm install
npm run dev
npm run typecheck
npm run build
```
