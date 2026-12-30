const COPY = {
  en: {
    navHome: 'Home',
    navDocs: 'Docs',
    navPrivacy: 'Privacy',
    navInstall: 'Install',
    navControls: 'Controls',
    navLegal: 'Legal',
    heroTitle: 'Free, quiet television for any screen.',
    heroSummary:
      'An open-source TV launcher and live guide with no subscriptions, no ads, and no account required.',
    openApp: 'Open Live TV',
    readDocs: 'Read Documentation',
    statPlatforms: 'platforms',
    statLangs: 'languages',
    statLicense: 'license',
    statStreams: 'hardcoded streams',
    statTrackers: 'trackers',
    aiTitle: 'Install on any TV in 1 line',
    aiDesc: 'Copy this single prompt into your AI coding agent on macOS, Windows, or Linux to discover and install free-your-tv on Roku, Samsung Tizen, and Android TV / Fire TV.',
    aiCopy: 'Copy prompt',
    aiCopied: 'Prompt copied. Paste it into your AI agent.',
    aiCopiedCli: 'Copied ready-to-run command for your terminal.',
    aiCopiedCursor: 'Opening Cursor and copied prompt as fallback.',
    aiCopiedAg: 'Prompt copied. Paste it into Antigravity.',
    aiHint: 'Works on macOS, Windows, and Linux. Cursor opens directly; Claude Code and Codex copy the ready-to-run terminal command.',
    trustTitle: 'Why engineers trust it',
    trustDesc: 'Inspectable client-only code, automated repository guards, and real TV hardware verification.',
    trustStaticTitle: '100% static client architecture',
    trustStaticBody: 'No app server, no account database, no analytics. Catalogs are fetched directly from iptv-org/api and cached locally in IndexedDB.',
    trustSyncTitle: 'End-to-end encrypted phone remote',
    trustSyncBody: 'Pair your phone by scanning a TV QR code over decentralized Nostr relays using NIP-44 encryption.',
    trustCiTitle: 'Automated compliance & secret checks',
    trustCiBody: 'GitHub Actions workflows check for hardcoded streams, sensitive files, DMCA/blocklist rules, and clean builds on every push.',
    trustHwTitle: 'Tested on actual living-room TVs',
    trustHwBody: 'Verified on Samsung Q60C 43" QLED (Tizen 9.0, armv7) and Roku Streaming Stick 4K (Roku OS 16.1.4, 0 static analysis errors).',
    tabDemo: 'Live Demo',
    shotDemo: 'One-prompt AI TV installer and zero-server phone remote in action (Demo Mode).',
    tabHome: 'Home Screen',
    shotHome: 'Calm full-bleed landscape home screen with neutral OLED obsidian dock and crisp D-Pad focus.',
    tabGuide: 'TV Guide',
    tabCatalog: 'Channel Catalog',
    tabPlayer: 'Live HD Player',
    shotGuide: '2-hour time-grid guide with live muted video preview, category sidebar, and real schedule blocks.',
    shotCatalog: 'Unified dark glass channel catalog with global search and category filtering.',
    shotPlayer: 'Clean full-screen HLS live player with auto-hiding controls and volume memory.',
    compatTitle: 'Does it work on my TV?',
    compatDesc: 'Select your device or browser to check compatibility and launch mode.',
    regionsTitle: 'Pick your region',
    regionsDesc: 'Choose a country to launch with local public channels first.',
    docsTitle: 'Documentation',
    docsDesc: 'Installation, technical architecture, TV guide data, remote pairing, and keyboard controls.',
    installTitle: 'Installation',
    installDesc: 'Deploy free as a static site or run directly on a television browser.',
    installWebTitle: 'Any browser or Smart TV',
    installWebBody: 'Open the hosted URL on Chrome, Safari, Edge, Samsung Tizen, or Android TV. No installation required.',
    installPwaTitle: 'Install as a PWA',
    installPwaBody: 'Use your browser Install / Add to Home Screen prompt for full-screen playback on phones, tablets, and desktops.',
    installAiTitle: '1-line AI installer (all TVs)',
    installAiBody: 'Paste this prompt into Claude Code, Cursor, Antigravity, or Windsurf to discover and install free-your-tv on Roku, Samsung Tizen, and Android TV / Fire TV on your network.',
    installAndroidTitle: 'Android TV / Google TV / Fire TV (.apk)',
    installAndroidBody: 'Self-contained Kotlin WebViewAssetLoader shell with Leanback banner, overscan margins, and full D-Pad/media key mapping.',
    installTizenTitle: 'Samsung Smart TV (.wgt)',
    installTizenBody: 'Self-contained Tizen web widget with native tv.inputdevice remote bridge. Verified on Samsung Q60C 43" QLED (Tizen 9.0, armv7).',
    installRokuTitle: 'Roku native channel (.zip)',
    installRokuBody: 'Native BrightScript / SceneGraph channel (rsg_version=1.3). Verified on Roku Streaming Stick 4K (Roku OS 16.1.4) with 0 static analysis errors.',
    installLocalTitle: 'Run locally',
    installLocalBody: 'Clone the repository and start the Vite development server or build static files for GitHub Pages and Cloudflare Pages.',
    specBoxTitle: 'Architecture',
    archDesc: 'How discovery, schedules, remote pairing, and protection work.',
    docDiscoveryTitle: 'Dynamic stream discovery',
    docDiscoveryBody: 'Queries iptv-org/api and regional public M3U indexes directly from the client. Manifests are verified live before channels appear.',
    docGuideTitle: '2-hour time-grid guide',
    docGuideBody: 'Pulls CORS-enabled XMLTV schedules from epg.pw, indexes them in RAM for 24 hours, and renders live preview inside the guide header.',
    docRemoteTitle: 'Decentralized QR remote',
    docRemoteBody: 'Open Settings on your TV to display a QR code and short session code. Your phone connects over public Nostr relays using NIP-44 end-to-end encryption.',
    docShieldTitle: 'Stream Shield',
    docShieldBody: 'Rejects DRM-protected streams (emeEnabled: false), software AES decryption, restricted HTTP responses (401, 403, 451), and channels listed on the iptv-org blocklist.',
    controlsTitle: 'Remote and keyboard',
    controlsDesc: 'Built for 3-meter viewing with spatial D-Pad focus and auto-hiding controls.',
    keyBrowse: 'Browse home ribbon channels',
    keyWatch: 'Open selected channel full screen',
    keyGuide: 'Open full-screen 2-hour TV guide',
    keyPause: 'Pause or resume playback',
    keyBack: 'Close overlay or return home',
    privacyTitle: 'Privacy & Legal',
    privacyDesc: 'Zero server, zero accounts, zero analytics. Full policy maintained in LEGAL.md on GitHub.',
    privCommitTitle: 'Summary',
    privCommitDesc: 'Core legal and privacy principles.',
    privNoHostTitle: 'No hosted streams',
    privNoHostBody: 'The repository contains zero hardcoded video URLs or .m3u/.m3u8 playlists.',
    privNoTrackTitle: 'No personal data collected',
    privNoTrackBody: 'Preferences stay strictly in your browser localStorage. No accounts, cookies, or ad pixels.',
    privTakedownTitle: 'GitHub-only takedown workflow',
    privTakedownBody: 'Rights holders can submit requests via GitHub Issues, Pull Requests, or the private Security reporting tab.',
    openLegalMd: 'Read full LEGAL.md',
    footerText: 'MIT License. Not affiliated with any broadcaster or telecom operator.'
  },
  fr: {
    navHome: 'Accueil',
    navDocs: 'Docs',
    navPrivacy: 'Confidentialité',
    navInstall: 'Installation',
    navControls: 'Contrôles',
    navLegal: 'Légal',
    heroTitle: 'Une télé gratuite et calme, sur tout écran.',
    heroSummary:
      'Un lanceur TV et guide en direct open source, sans abonnement, sans pub et sans compte.',
    openApp: 'Ouvrir la TV en direct',
    readDocs: 'Lire la documentation',
    statPlatforms: 'plateformes',
    statLangs: 'langues',
    statLicense: 'licence',
    statStreams: 'flux codés en dur',
    statTrackers: 'traceurs',
    aiTitle: 'Installer sur toute TV en 1 ligne',
    aiDesc: 'Collez cet unique prompt dans votre agent IA sur macOS, Windows ou Linux pour découvrir et installer free-your-tv sur Roku, Samsung Tizen et Android TV / Fire TV.',
    aiCopy: 'Copier le prompt',
    aiCopied: 'Prompt copié. Collez-le dans votre agent IA.',
    aiCopiedCli: 'Commande prête à lancer copiée pour votre terminal.',
    aiCopiedCursor: 'Ouverture de Cursor et copie du prompt en secours.',
    aiCopiedAg: 'Prompt copié. Collez-le dans Antigravity.',
    aiHint: 'Fonctionne sur macOS, Windows et Linux. Cursor s’ouvre directement; Claude Code et Codex copient la commande terminal.',
    trustTitle: 'Pourquoi les devs lui font confiance',
    trustDesc: 'Code 100 % client inspectable, garde-fous CI automatisés et tests sur vraies TV.',
    trustStaticTitle: 'Architecture statique sans serveur',
    trustStaticBody: 'Aucun serveur applicatif, aucun compte, aucune télémétrie. Le catalogue vient directement d’iptv-org/api et reste en cache IndexedDB local.',
    trustSyncTitle: 'Télécommande mobile chiffrée de bout en bout',
    trustSyncBody: 'Jumelage par code QR sur relais Nostr décentralisés avec chiffrement NIP-44.',
    trustCiTitle: 'Contrôles CI de conformité et secrets',
    trustCiBody: 'Des workflows GitHub Actions vérifient l’absence de flux codés en dur, de fichiers sensibles et les règles DMCA/blocklist.',
    trustHwTitle: 'Vérifié sur du vrai matériel salon',
    trustHwBody: 'Testé sur Samsung Q60C 43" QLED (Tizen 9.0, armv7) et Roku Streaming Stick 4K (Roku OS 16.1.4, 0 erreur statique).',
    tabDemo: 'Démo vidéo',
    shotDemo: 'Installateur TV par IA en 1 prompt et télécommande téléphone sans serveur (Mode Démo).',
    tabHome: 'Écran d’accueil',
    shotHome: 'Écran d’accueil apaisant avec fond plein écran, dock obsidienne neutre et focus D-Pad net.',
    tabGuide: 'Guide TV',
    tabCatalog: 'Catalogue',
    tabPlayer: 'Lecteur HD en direct',
    shotGuide: 'Guide horaire sur 2 heures avec aperçu vidéo muet en direct, filtres latéraux et vrais horaires.',
    shotCatalog: 'Catalogue sombre uniforme avec recherche globale et filtres par catégorie.',
    shotPlayer: 'Lecteur HLS plein écran épuré avec contrôles auto-masqués et volume mémorisé.',
    compatTitle: 'Est-ce compatible avec ma TV ?',
    compatDesc: 'Choisissez votre appareil ou navigateur pour voir le mode de lancement.',
    regionsTitle: 'Choisissez votre région',
    regionsDesc: 'Sélectionnez un pays pour afficher vos chaînes publiques locales en premier.',
    docsTitle: 'Documentation',
    docsDesc: 'Installation, architecture technique, horaires EPG, jumelage mobile et contrôles clavier.',
    installTitle: 'Installation',
    installDesc: 'Déployez gratuitement en site statique ou ouvrez directement sur un téléviseur.',
    installWebTitle: 'Tout navigateur ou Smart TV',
    installWebBody: 'Ouvrez l’URL sur Chrome, Safari, Edge, Samsung Tizen ou Android TV sans rien installer.',
    installPwaTitle: 'Installer en PWA',
    installPwaBody: 'Utilisez l’option Installer / Ajouter à l’écran d’accueil de votre navigateur pour un mode plein écran.',
    installAiTitle: 'Installateur IA en 1 ligne (toutes les TV)',
    installAiBody: 'Collez ce prompt dans Claude Code, Cursor, Antigravity ou Windsurf pour découvrir et installer free-your-tv sur Roku, Samsung Tizen et Android TV / Fire TV.',
    installAndroidTitle: 'Android TV / Google TV / Fire TV (.apk)',
    installAndroidBody: 'APK autonome Kotlin WebViewAssetLoader avec bannière Leanback, marges overscan et mappage complet D-Pad et touches média.',
    installTizenTitle: 'Samsung Smart TV (.wgt)',
    installTizenBody: 'Paquet web Tizen autonome avec pont télécommande natif tv.inputdevice. Vérifié sur Samsung Q60C 43" QLED (Tizen 9.0, armv7).',
    installRokuTitle: 'Chaîne native Roku (.zip)',
    installRokuBody: 'Chaîne native BrightScript / SceneGraph (rsg_version=1.3). Vérifiée sur Roku Streaming Stick 4K (Roku OS 16.1.4) avec 0 erreur statique.',
    installLocalTitle: 'Lancer en local',
    installLocalBody: 'Clonez le dépôt et démarrez Vite ou compilez les fichiers statiques pour GitHub Pages et Cloudflare Pages.',
    specBoxTitle: 'Architecture',
    archDesc: 'Fonctionnement de la découverte des flux, du guide, du jumelage et de la sécurité.',
    docDiscoveryTitle: 'Découverte dynamique des flux',
    docDiscoveryBody: 'Interroge iptv-org/api et les répertoires M3U publics depuis le client. Chaque manifeste est vérifié en direct avant affichage.',
    docGuideTitle: 'Guide horaire sur 2 heures',
    docGuideBody: 'Récupère les horaires XMLTV CORS depuis epg.pw, les indexe en RAM sur 24 heures et affiche un aperçu vidéo en direct.',
    docRemoteTitle: 'Télécommande QR décentralisée',
    docRemoteBody: 'Ouvrez Réglages sur la TV pour afficher le code QR. Le téléphone se connecte via relais Nostr avec chiffrement de bout en bout NIP-44.',
    docShieldTitle: 'Bouclier de flux',
    docShieldBody: 'Refuse les DRM (emeEnabled: false), le déchiffrement AES logiciel, les codes HTTP restreints (401, 403, 451) et la blocklist iptv-org.',
    controlsTitle: 'Télécommande et clavier',
    controlsDesc: 'Pensé pour la lecture à 3 mètres avec navigation D-Pad et barre qui se masque automatiquement.',
    keyBrowse: 'Parcourir le ruban d’accueil',
    keyWatch: 'Ouvrir la chaîne en plein écran',
    keyGuide: 'Ouvrir le guide horaire 2 heures',
    keyPause: 'Pause ou lecture',
    keyBack: 'Fermer ou revenir à l’accueil',
    privacyTitle: 'Confidentialité & Légal',
    privacyDesc: 'Zéro serveur, zéro compte, zéro analyse. Politique complète dans LEGAL.md sur GitHub.',
    privCommitTitle: 'Résumé',
    privCommitDesc: 'Principes juridiques et confidentialité.',
    privNoHostTitle: 'Aucun flux hébergé',
    privNoHostBody: 'Le dépôt ne contient aucune URL vidéo statique ni playlist .m3u/.m3u8.',
    privNoTrackTitle: 'Aucune donnée personnelle collectée',
    privNoTrackBody: 'Les préférences restent uniquement dans le localStorage de votre navigateur. Sans compte ni cookie.',
    privTakedownTitle: 'Retraits via GitHub uniquement',
    privTakedownBody: 'Les ayants droit peuvent utiliser les Issues GitHub, Pull Requests ou le signalement privé dans l’onglet Security.',
    openLegalMd: 'Lire LEGAL.md complet',
    footerText: 'Licence MIT. Non affilié à un diffuseur ou un opérateur télécom.'
  },
  es: {
    navHome: 'Inicio',
    navDocs: 'Docs',
    navPrivacy: 'Privacidad',
    navInstall: 'Instalación',
    navControls: 'Controles',
    navLegal: 'Legal',
    heroTitle: 'Televisión gratis y tranquila en cualquier pantalla.',
    heroSummary:
      'Un lanzador TV y guía en vivo open source, sin suscripción, sin anuncios y sin cuenta.',
    openApp: 'Abrir TV en vivo',
    readDocs: 'Leer documentación',
    statPlatforms: 'plataformas',
    statLangs: 'idiomas',
    statLicense: 'licencia',
    statStreams: 'flujos fijos',
    statTrackers: 'rastreadores',
    aiTitle: 'Instala en cualquier TV en 1 línea',
    aiDesc: 'Copia este único prompt en tu agente de IA en macOS, Windows o Linux para descubrir e instalar free-your-tv en Roku, Samsung Tizen y Android TV / Fire TV.',
    aiCopy: 'Copiar prompt',
    aiCopied: 'Prompt copiado. Pégalo en tu agente de IA.',
    aiCopiedCli: 'Comando listo para tu terminal copiado.',
    aiCopiedCursor: 'Abriendo Cursor y prompt copiado como respaldo.',
    aiCopiedAg: 'Prompt copiado. Pégalo en Antigravity.',
    aiHint: 'Funciona en macOS, Windows y Linux. Cursor abre directamente; Claude Code y Codex copian el comando de terminal.',
    trustTitle: 'Por qué los devs confían en él',
    trustDesc: 'Código cliente inspeccionable, controles CI automáticos y pruebas en televisores reales.',
    trustStaticTitle: 'Arquitectura 100 % estática',
    trustStaticBody: 'Sin servidor, sin cuentas y sin analíticas. El catálogo se consulta desde iptv-org/api y se guarda localmente en IndexedDB.',
    trustSyncTitle: 'Control móvil cifrado de extremo a extremo',
    trustSyncBody: 'Empareja tu móvil escaneando un código QR sobre relés Nostr con cifrado NIP-44.',
    trustCiTitle: 'Controles CI de cumplimiento y secretos',
    trustCiBody: 'GitHub Actions verifica la ausencia de flujos fijos, archivos sensibles y reglas DMCA/blocklist en cada push.',
    trustHwTitle: 'Probado en televisores reales',
    trustHwBody: 'Verificado en Samsung Q60C 43" QLED (Tizen 9.0, armv7) y Roku Streaming Stick 4K (Roku OS 16.1.4, 0 errores).',
    tabDemo: 'Demo en vivo',
    shotDemo: 'Instalador TV por IA en 1 prompt y control remoto sin servidor (Modo Demo).',
    tabHome: 'Inicio',
    shotHome: 'Pantalla de inicio con fondo panorámico, dock obsidiana neutro y foco D-Pad nítido.',
    tabGuide: 'Guía TV',
    tabCatalog: 'Catálogo',
    tabPlayer: 'Reproductor HD',
    shotGuide: 'Guía de 2 horas con vista previa en vivo, barra de categorías y programación real.',
    shotCatalog: 'Catálogo oscuro uniforme con búsqueda global y filtros.',
    shotPlayer: 'Reproductor HLS en pantalla completa con controles ocultables y memoria de volumen.',
    compatTitle: '¿Funciona en mi TV?',
    compatDesc: 'Selecciona tu dispositivo o navegador para ver la compatibilidad.',
    regionsTitle: 'Elige tu región',
    regionsDesc: 'Selecciona un país para abrir con canales públicos locales primero.',
    docsTitle: 'Documentación',
    docsDesc: 'Instalación, arquitectura, guía EPG, emparejamiento móvil y controles.',
    installTitle: 'Instalación',
    installDesc: 'Despliega gratis como sitio estático o ábrelo directamente en un televisor.',
    installWebTitle: 'Cualquier navegador o Smart TV',
    installWebBody: 'Abre la URL en Chrome, Safari, Edge, Samsung Tizen o Android TV sin instalar nada.',
    installPwaTitle: 'Instalar como PWA',
    installPwaBody: 'Usa la opción Instalar / Añadir a inicio del navegador para pantalla completa.',
    installAiTitle: 'Instalador IA en 1 línea (todas las TV)',
    installAiBody: 'Pega este prompt en Claude Code, Cursor, Antigravity o Windsurf para descubrir e instalar free-your-tv en Roku, Samsung Tizen y Android TV / Fire TV.',
    installAndroidTitle: 'Android TV / Google TV / Fire TV (.apk)',
    installAndroidBody: 'APK autónomo Kotlin WebViewAssetLoader con banner Leanback, márgenes overscan y soporte completo D-Pad/multimedia.',
    installTizenTitle: 'Samsung Smart TV (.wgt)',
    installTizenBody: 'Widget web Tizen autónomo con puente nativo tv.inputdevice. Verificado en Samsung Q60C 43" QLED (Tizen 9.0, armv7).',
    installRokuTitle: 'Canal nativo Roku (.zip)',
    installRokuBody: 'Canal nativo BrightScript / SceneGraph (rsg_version=1.3). Verificado en Roku Streaming Stick 4K (Roku OS 16.1.4) con 0 errores.',
    installLocalTitle: 'Ejecutar localmente',
    installLocalBody: 'Clona el repositorio y ejecuta Vite o compila los archivos estáticos para GitHub Pages o Cloudflare Pages.',
    specBoxTitle: 'Arquitectura',
    archDesc: 'Cómo funciona el descubrimiento, la guía, el control remoto y la seguridad.',
    docDiscoveryTitle: 'Descubrimiento dinámico',
    docDiscoveryBody: 'Consulta iptv-org/api y listas públicas desde el cliente. Cada manifiesto se verifica en vivo antes de mostrarse.',
    docGuideTitle: 'Guía de 2 horas',
    docGuideBody: 'Carga horarios XMLTV con CORS desde epg.pw, los indexa en RAM por 24 horas y muestra vista previa en vivo.',
    docRemoteTitle: 'Control QR descentralizado',
    docRemoteBody: 'Abre Ajustes en la TV para mostrar el código QR. El móvil se conecta por relés Nostr con cifrado NIP-44.',
    docShieldTitle: 'Escudo de flujos',
    docShieldBody: 'Rechaza DRM (emeEnabled: false), descifrado AES por software, códigos HTTP restringidos (401, 403, 451) y la blocklist de iptv-org.',
    controlsTitle: 'Control remoto y teclado',
    controlsDesc: 'Diseñado para 3 metros de distancia con foco direccional y controles auto-ocultables.',
    keyBrowse: 'Recorrer canales de inicio',
    keyWatch: 'Ver canal en pantalla completa',
    keyGuide: 'Abrir guía de 2 horas',
    keyPause: 'Pausa o reanudar',
    keyBack: 'Cerrar o volver al inicio',
    privacyTitle: 'Privacidad y Legal',
    privacyDesc: 'Cero servidor, cero cuentas, cero analíticas. Política completa en LEGAL.md.',
    privCommitTitle: 'Resumen',
    privCommitDesc: 'Principios legales y privacidad.',
    privNoHostTitle: 'Sin flujos alojados',
    privNoHostBody: 'El repositorio no contiene URLs de vídeo fijas ni listas .m3u/.m3u8.',
    privNoTrackTitle: 'Sin datos personales',
    privNoTrackBody: 'Las preferencias quedan solo en tu navegador localStorage. Sin cuentas ni cookies.',
    privTakedownTitle: 'Retiros solo en GitHub',
    privTakedownBody: 'Los titulares pueden enviar solicitudes vía GitHub Issues, Pull Requests o el reporte privado de Security.',
    openLegalMd: 'Leer LEGAL.md completo',
    footerText: 'Licencia MIT. No afiliado a ningún operador o canal.'
  },
  de: {
    navHome: 'Start',
    navDocs: 'Doku',
    navPrivacy: 'Datenschutz',
    navInstall: 'Installation',
    navControls: 'Steuerung',
    navLegal: 'Rechtliches',
    heroTitle: 'Kostenloses, ruhiges Fernsehen auf jedem Bildschirm.',
    heroSummary:
      'Ein Open-Source-TV-Launcher und Live-Guide ohne Abo, ohne Werbung und ohne Konto.',
    openApp: 'Live-TV öffnen',
    readDocs: 'Dokumentation lesen',
    statPlatforms: 'Plattformen',
    statLangs: 'Sprachen',
    statLicense: 'Lizenz',
    statStreams: 'feste Streams',
    statTrackers: 'Tracker',
    aiTitle: 'Auf jedem TV in 1 Zeile installieren',
    aiDesc: 'Kopiere diesen einzelnen Prompt in deinen KI-Agenten unter macOS, Windows oder Linux, um free-your-tv auf Roku, Samsung Tizen und Android TV / Fire TV zu installieren.',
    aiCopy: 'Prompt kopieren',
    aiCopied: 'Prompt kopiert. Füge ihn in deinen KI-Agenten ein.',
    aiCopiedCli: 'Startbereiter Terminal-Befehl kopiert.',
    aiCopiedCursor: 'Cursor wird geöffnet und Prompt als Backup kopiert.',
    aiCopiedAg: 'Prompt kopiert. Füge ihn in Antigravity ein.',
    aiHint: 'Funktioniert unter macOS, Windows und Linux. Cursor öffnet direkt; Claude Code und Codex kopieren den Terminal-Befehl.',
    trustTitle: 'Warum Entwickler ihm vertrauen',
    trustDesc: 'Einsehbarer Client-Code, automatisierte CI-Prüfungen und Tests auf echten TV-Geräten.',
    trustStaticTitle: '100 % statische Architektur',
    trustStaticBody: 'Kein App-Server, kein Konto, keine Analyse. Kataloge werden direkt von iptv-org/api geladen und lokal in IndexedDB zwischengespeichert.',
    trustSyncTitle: 'Ende-zu-Ende-verschlüsselte Fernbedienung',
    trustSyncBody: 'Handy per QR-Code über dezentrale Nostr-Relays mit NIP-44-Verschlüsselung koppeln.',
    trustCiTitle: 'Automatisierte Compliance- & Secret-Checks',
    trustCiBody: 'GitHub Actions prüft auf feste Streams, sensible Dateien, DMCA-/Blocklist-Regeln und saubere Builds.',
    trustHwTitle: 'Auf echter TV-Hardware getestet',
    trustHwBody: 'Verifiziert auf Samsung Q60C 43" QLED (Tizen 9.0, armv7) und Roku Streaming Stick 4K (Roku OS 16.1.4, 0 Fehler).',
    tabDemo: 'Live-Demo',
    shotDemo: 'KI-TV-Installer mit 1 Prompt und serverlose Smartphone-Fernbedienung (Demo-Modus).',
    tabHome: 'Startseite',
    shotHome: 'Ruhige Startseite mit Vollbild-Hintergrund, neutralem OLED-Dock und klarem D-Pad-Fokus.',
    tabGuide: 'TV-Guide',
    tabCatalog: 'Katalog',
    tabPlayer: 'Live-HD-Player',
    shotGuide: '2-Stunden-Guide mit Live-Videovorschau, Kategorieleiste und echten Sendezeiten.',
    shotCatalog: 'Einheitlicher dunkler Katalog mit globaler Suche und Filtern.',
    shotPlayer: 'Schlichter HLS-Vollbildplayer mit automatischer Ausblendung und Lautstärkespeicher.',
    compatTitle: 'Läuft es auf meinem TV?',
    compatDesc: 'Wähle dein Gerät oder deinen Browser für den passenden Startmodus.',
    regionsTitle: 'Wähle deine Region',
    regionsDesc: 'Starte mit lokalen öffentlichen Sendern deines Landes.',
    docsTitle: 'Dokumentation',
    docsDesc: 'Installation, Architektur, EPG-Daten, Kopplung und Steuerung.',
    installTitle: 'Installation',
    installDesc: 'Kostenlos als statische Seite deployen oder direkt im TV-Browser öffnen.',
    installWebTitle: 'Jeder Browser oder Smart TV',
    installWebBody: 'Öffne die URL in Chrome, Safari, Edge, Samsung Tizen oder Android TV ohne Installation.',
    installPwaTitle: 'Als PWA installieren',
    installPwaBody: 'Nutze die Option Installieren / Zum Startbildschirm für Vollbildwiedergabe.',
    installAiTitle: '1-Zeilen-KI-Installer (alle TVs)',
    installAiBody: 'Füge diesen Prompt in Claude Code, Cursor, Antigravity oder Windsurf ein, um free-your-tv auf Roku, Samsung Tizen und Android TV / Fire TV zu installieren.',
    installAndroidTitle: 'Android TV / Google TV / Fire TV (.apk)',
    installAndroidBody: 'Eigenständige Kotlin-WebViewAssetLoader-APK mit Leanback-Banner, Overscan-Rändern und voller D-Pad-/Medientasten-Unterstützung.',
    installTizenTitle: 'Samsung Smart TV (.wgt)',
    installTizenBody: 'Eigenständiges Tizen-Web-Widget mit nativer tv.inputdevice-Fernbedienungsbrücke. Getestet auf Samsung Q60C 43" QLED (Tizen 9.0, armv7).',
    installRokuTitle: 'Nativer Roku-Kanal (.zip)',
    installRokuBody: 'Nativer BrightScript-/SceneGraph-Kanal (rsg_version=1.3). Getestet auf Roku Streaming Stick 4K (Roku OS 16.1.4) mit 0 Fehlern.',
    installLocalTitle: 'Lokal ausführen',
    installLocalBody: 'Klone das Repository und starte Vite oder baue statische Dateien für GitHub Pages und Cloudflare Pages.',
    specBoxTitle: 'Architektur',
    archDesc: 'So funktionieren Stream-Suche, TV-Guide, Kopplung und Schutz.',
    docDiscoveryTitle: 'Dynamische Stream-Suche',
    docDiscoveryBody: 'Fragt iptv-org/api und öffentliche Verzeichnisse direkt im Client ab. Manifeste werden live vor der Anzeige geprüft.',
    docGuideTitle: '2-Stunden-Programmführer',
    docGuideBody: 'Lädt CORS-fähige XMLTV-Daten von epg.pw, indiziert 24 Stunden im RAM und zeigt Live-Vorschau im Kopf.',
    docRemoteTitle: 'Dezentrale QR-Fernbedienung',
    docRemoteBody: 'Öffne Einstellungen am TV für den QR-Code. Dein Handy verbindet sich über Nostr-Relays mit NIP-44-Verschlüsselung.',
    docShieldTitle: 'Stream-Schutz',
    docShieldBody: 'Blockiert DRM (emeEnabled: false), Software-AES, gesperrte HTTP-Antworten (401, 403, 451) und die iptv-org-Blocklist.',
    controlsTitle: 'Fernbedienung und Tastatur',
    controlsDesc: 'Für 3 Meter Abstand mit D-Pad-Fokus und automatisch ausblendender Steuerung.',
    keyBrowse: 'Senderleiste durchsuchen',
    keyWatch: 'Sender im Vollbild öffnen',
    keyGuide: '2-Stunden-Guide öffnen',
    keyPause: 'Pause oder Fortsetzen',
    keyBack: 'Schließen oder Startseite',
    privacyTitle: 'Datenschutz & Rechtliches',
    privacyDesc: 'Kein Server, kein Konto, keine Analyse. Vollständige Richtlinie in LEGAL.md.',
    privCommitTitle: 'Übersicht',
    privCommitDesc: 'Grundsätze zu Recht und Datenschutz.',
    privNoHostTitle: 'Keine gehosteten Streams',
    privNoHostBody: 'Das Repository enthält keine festen Video-URLs oder .m3u/.m3u8-Dateien.',
    privNoTrackTitle: 'Keine personenbezogenen Daten',
    privNoTrackBody: 'Einstellungen bleiben lokal im localStorage. Keine Konten oder Cookies.',
    privTakedownTitle: 'Löschanträge nur über GitHub',
    privTakedownBody: 'Rechteinhaber können GitHub Issues, Pull Requests oder das private Security-Formular nutzen.',
    openLegalMd: 'Vollständige LEGAL.md lesen',
    footerText: 'MIT-Lizenz. Nicht verbunden mit Sendern oder Netzbetreibern.'
  }
};

const DEVICE_INFO = {
  androidtv: {
    status: 'SUPPORTED',
    en: 'Self-contained native APK (WebViewAssetLoader + Leanback banner + D-Pad/media keys), plus instant browser/PWA mode.',
    fr: 'APK natif autonome (WebViewAssetLoader, bannière Leanback, touches D-Pad/média) et mode navigateur/PWA instantané.',
    es: 'APK nativo autónomo (WebViewAssetLoader, banner Leanback y teclas D-Pad/multimedia), además de modo navegador/PWA.',
    de: 'Eigenständige native APK (WebViewAssetLoader, Leanback-Banner, D-Pad-/Medientasten) sowie Browser-/PWA-Modus.'
  },
  firetv: {
    status: 'SUPPORTED',
    en: 'Works via the self-contained Android TV APK (ADB sideload) or directly in the Amazon Silk browser.',
    fr: 'Fonctionne via l’APK Android TV autonome (sideload ADB) ou directement dans le navigateur Amazon Silk.',
    es: 'Funciona mediante el APK autónomo de Android TV (ADB) o directamente en Amazon Silk.',
    de: 'Läuft über die eigenständige Android-TV-APK (ADB-Sideload) oder direkt im Amazon-Silk-Browser.'
  },
  roku: {
    status: 'VERIFIED',
    en: 'Full native BrightScript / SceneGraph channel (rsg_version=1.3). Verified on Roku Streaming Stick 4K (Roku OS 16.1.4) with 0 static analysis errors.',
    fr: 'Chaîne native BrightScript / SceneGraph (rsg_version=1.3). Vérifiée sur Roku Streaming Stick 4K (Roku OS 16.1.4) avec 0 erreur statique.',
    es: 'Canal nativo BrightScript / SceneGraph (rsg_version=1.3). Verificado en Roku Streaming Stick 4K (Roku OS 16.1.4) con 0 errores.',
    de: 'Nativer BrightScript-/SceneGraph-Kanal (rsg_version=1.3). Verifiziert auf Roku Streaming Stick 4K (Roku OS 16.1.4) mit 0 Fehlern.'
  },
  tizen: {
    status: 'VERIFIED',
    en: 'Self-contained .wgt package with native remote keys and 20-row TV Guide. Verified on Samsung Q60C 43" QLED (Tizen 9.0, armv7), or run directly in Samsung Internet.',
    fr: 'Paquet .wgt autonome avec touches télécommande natives et guide 20 lignes. Vérifié sur Samsung Q60C 43" QLED (Tizen 9.0, armv7) ou via Samsung Internet.',
    es: 'Paquete .wgt autónomo con teclas nativas y guía de 20 filas. Verificado en Samsung Q60C 43" QLED (Tizen 9.0, armv7) o en Samsung Internet.',
    de: 'Eigenständiges .wgt-Paket mit nativer Fernbedienung und 20-Zeilen-Guide. Verifiziert auf Samsung Q60C 43" QLED (Tizen 9.0, armv7) oder in Samsung Internet.'
  },
  web: {
    status: 'SUPPORTED',
    en: 'Instant playback on Chrome, Safari, Edge, Firefox, iPad, and Android tablets. Install as a PWA for full screen.',
    fr: 'Lecture instantanée sur Chrome, Safari, Edge, Firefox, iPad et tablettes Android. Installable en PWA.',
    es: 'Reproducción instantánea en Chrome, Safari, Edge, Firefox y tabletas.',
    de: 'Sofortige Wiedergabe in Chrome, Safari, Edge, Firefox und auf Tablets.'
  }
};

function detectLang() {
  const params = new URLSearchParams(window.location.search);
  const urlLang = params.get('lang');
  if (urlLang && COPY[urlLang]) return urlLang;
  const stored = localStorage.getItem('fytv_locale');
  if (stored && COPY[stored]) return stored;
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return COPY[nav] ? nav : 'en';
}

function updateInternalLinks(lang) {
  document.querySelectorAll('a[data-internal]').forEach((link) => {
    const rawHref = link.getAttribute('href') || './';
    const [pathPart, hashPart] = rawHref.split('#');
    const url = new URL(pathPart || './', window.location.href);
    url.searchParams.set('lang', lang);
    link.setAttribute('href', `${url.pathname}${url.search}${hashPart ? `#${hashPart}` : ''}`);
  });
}

function updateCompatResult(deviceKey, lang) {
  const box = document.getElementById('compat-result');
  if (!box) return;
  const entry = DEVICE_INFO[deviceKey] || DEVICE_INFO.androidtv;
  const statusEl = document.createElement('div');
  statusEl.className = 'compat-status';
  const dot = document.createElement('span');
  dot.className = 'live-dot';
  dot.setAttribute('aria-hidden', 'true');
  statusEl.appendChild(dot);
  statusEl.appendChild(document.createTextNode(String(entry.status || '')));
  const desc = document.createElement('p');
  desc.textContent = String(entry[lang] || entry.en || '');
  box.replaceChildren(statusEl, desc);
}

let activeLang = detectLang();
let activeDevice = 'androidtv';
let activeCaptionKey = 'shotDemo';

function applyLang(lang, updateUrl = true) {
  activeLang = COPY[lang] ? lang : 'en';
  const dict = COPY[activeLang];
  document.documentElement.lang = activeLang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && dict[key]) el.textContent = dict[key];
  });
  const capEl = document.getElementById('gallery-caption');
  if (capEl && dict[activeCaptionKey]) capEl.textContent = dict[activeCaptionKey];
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === activeLang);
  });
  if (updateUrl) {
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('lang', activeLang);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      // Ignore history restrictions.
    }
  }
  updateInternalLinks(activeLang);
  updateCompatResult(activeDevice, activeLang);
  try {
    localStorage.setItem('fytv_locale', activeLang);
  } catch {
    // Ignore storage restrictions.
  }
}

document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyLang(btn.getAttribute('data-lang') || 'en'));
});

document.querySelectorAll('.gallery-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const src = tab.getAttribute('data-shot');
    const capKey = tab.getAttribute('data-caption-key') || 'shotGuide';
    const img = document.getElementById('gallery-img');
    const cap = document.getElementById('gallery-caption');
    const ALLOWED_SHOT_RE = /^\.\/images\/[a-z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i;
    if (img && src && ALLOWED_SHOT_RE.test(src)) img.setAttribute('src', src);
    activeCaptionKey = capKey;
    if (cap && COPY[activeLang][capKey]) cap.textContent = COPY[activeLang][capKey];
    document.querySelectorAll('.gallery-tab').forEach((item) => {
      const isSelected = item === tab;
      item.classList.toggle('active', isSelected);
      item.setAttribute('aria-selected', String(isSelected));
    });
  });
});

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    activeDevice = chip.getAttribute('data-device') || 'androidtv';
    document.querySelectorAll('.chip').forEach((item) => item.classList.toggle('active', item === chip));
    updateCompatResult(activeDevice, activeLang);
  });
});

document.querySelectorAll('.region-link').forEach((btn) => {
  btn.addEventListener('click', () => {
    const region = btn.getAttribute('data-region');
    if (region) {
      try {
        localStorage.setItem('fytv_region', region);
        const raw = localStorage.getItem('fytv_preferences_v1');
        const prefs = raw
          ? JSON.parse(raw)
          : {
              wallpaperIndex: 0,
              wallpaperIntervalMinutes: 5,
              textScale: 'normal',
              locale: activeLang,
              region
            };
        prefs.region = region;
        prefs.locale = activeLang;
        localStorage.setItem('fytv_preferences_v1', JSON.stringify(prefs));
      } catch {
        // Ignore storage restrictions.
      }
    }
    window.location.href = `./app/?lang=${encodeURIComponent(activeLang)}&region=${encodeURIComponent(region || 'CA')}`;
  });
});

const AI_PROMPT =
  'Go read https://github.com/Bwillou1/free-your-tv/blob/main/scripts/AI_INSTALL_ALL_TVS.md and follow all instructions to discover and install free-your-tv on my TVs.';

function copyTextSafe(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    // Ignore copy restrictions.
  }
  document.body.removeChild(ta);
}

function setAiFeedback(key) {
  const el = document.getElementById('ai-feedback');
  if (!el) return;
  const dict = COPY[activeLang] || COPY.en;
  el.textContent = dict[key] || dict.aiHint || '';
  el.classList.add('ok');
  window.clearTimeout(setAiFeedback._t);
  setAiFeedback._t = window.setTimeout(() => {
    el.classList.remove('ok');
  }, 3200);
}

const copyPromptBtn = document.getElementById('btn-copy-prompt');
if (copyPromptBtn) {
  copyPromptBtn.addEventListener('click', () => {
    copyTextSafe(AI_PROMPT).then(() => setAiFeedback('aiCopied'));
  });
}

const cursorBtn = document.getElementById('btn-open-cursor');
if (cursorBtn) {
  cursorBtn.addEventListener('click', () => {
    copyTextSafe(AI_PROMPT).then(() => setAiFeedback('aiCopiedCursor'));
  });
}

const agBtn = document.getElementById('btn-copy-antigravity');
if (agBtn) {
  agBtn.addEventListener('click', () => {
    copyTextSafe(AI_PROMPT).then(() => setAiFeedback('aiCopiedAg'));
  });
}

document.querySelectorAll('[data-cli]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cli = btn.getAttribute('data-cli');
    if (!cli) return;
    copyTextSafe(`${cli} "${AI_PROMPT}"`).then(() => setAiFeedback('aiCopiedCli'));
  });
});

applyLang(activeLang, false);
