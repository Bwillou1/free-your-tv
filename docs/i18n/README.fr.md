# free-your-tv

Interface TV open source (licence MIT) et lecteur HLS web/PWA. L'application est gratuite ; l'accès aux services, contenus et abonnements éventuels dépend exclusivement de chaque fournisseur officiel.

[English](../../README.md) | [Français](README.fr.md) | [Español](README.es.md) | [Deutsch](README.de.md)

> **En bref : comment ça marche ?**
>
> **free-your-tv** remplace l'écran d'accueil chargé de votre Smart TV par une interface télé calme et sans publicité. Vous l'ouvrez sur votre TV ou dans un navigateur, choisissez votre pays, et parcourez des flux publics déjà accessibles en ligne. Sans compte, sans abonnement, sans serveur de télémétrie et sans serveur relais vidéo : votre TV lit directement les répertoires communautaires publics (`iptv-org`), ignore les flux bloqués par les vérifications techniques, et transforme votre téléphone en télécommande privée via un simple code QR. *(Les services tiers contactés reçoivent toutefois les métadonnées de connexion habituelles comme votre adresse IP ; voir [LEGAL.md](../../LEGAL.md).)*

## Présentation

`free-your-tv` est un lanceur TV et lecteur HLS web/PWA open source (licence MIT). L'application fonctionne sans serveur applicatif central exploité par le projet et ne stocke aucun fichier vidéo sur son propre serveur. En revanche, l'appareil contacte directement des fournisseurs tiers (et peut mettre en cache certaines métadonnées et URL de catalogues dans `localStorage`, `IndexedDB` et `Cache API`).

- **Découverte dynamique :** interroge l'API publique `iptv-org` côté client, analyse des listes `#EXTM3U` tierces et vérifie la disponibilité technique des flux dans le navigateur (sans certifier les droits ni l'autorisation territoriale).
- **Guide horaire (EPG) 2 heures :** lecture XMLTV à la demande (`epg.pw`, `epgshare01.online` et annuaire `iptv-org`).
- **Télécommande QR décentralisée (Nostr NIP-44) :** chiffrement du contenu des messages entre téléphone et TV sans compte ni serveur central ; les relais Nostr voient néanmoins la connexion réseau et les métadonnées publiques des événements.
- **Bouclier de flux (Web) et configuration distante (`site/config.json`, `site/blocklist.json`) :** sur le client Web, refuse les flux présents dans les listes de blocage actives, DRM, chiffrés ou renvoyant HTTP 401/403/451. Ce contrôle de manifeste n'est **pas** implémenté à l'identique sur Roku (où l'aperçu vidéo automatique a été désactivé).
- **Interface multilingue (4 langues) :** anglais, français, espagnol et allemand.

## Liens utiles

- Site web : https://bwillou1.github.io/free-your-tv/
- Application en direct : https://bwillou1.github.io/free-your-tv/app/
- Installation TV assistée par IA (toutes les TV) : [scripts/AI_INSTALL_ALL_TVS.md](../../scripts/AI_INSTALL_ALL_TVS.md)
- Formats TV (webOS, Tizen, Android TV / Fire TV, Roku) : [packaging/README.md](../../packaging/README.md)
- Guide Roku natif : [roku/README.md](../../roku/README.md)
- Guide Samsung Tizen : [packaging/tizen/README.md](../../packaging/tizen/README.md)
- Guide LG webOS : [packaging/webos/README.md](../../packaging/webos/README.md)
- Guide Android TV : [packaging/android-tv/README.md](../../packaging/android-tv/README.md)
- Matrice de compatibilité TV : [COMPATIBILITY.md](../../COMPATIBILITY.md)
- Sources et crédits : [CREDITS.md](../../CREDITS.md)
- Informations juridiques : [LEGAL.md](../../LEGAL.md)

## Développement

```sh
npm install
npm run dev
npm run typecheck
npm run build
```
