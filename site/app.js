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
    statStars: 'stars',
    statForks: 'forks',
    statLicense: 'license',
    statStreams: 'hardcoded streams',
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
    installWebBody: 'Open the hosted URL on Chrome, Safari, Edge, Samsung Tizen, LG webOS, or Android TV. No installation required.',
    installPwaTitle: 'Install as a PWA',
    installPwaBody: 'Use your browser Install / Add to Home Screen prompt for full-screen playback on phones, tablets, and desktops.',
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
    statStars: 'étoiles',
    statForks: 'forks',
    statLicense: 'licence',
    statStreams: 'flux codés en dur',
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
    installWebBody: 'Ouvrez l’URL sur Chrome, Safari, Edge, Samsung Tizen, LG webOS ou Android TV sans rien installer.',
    installPwaTitle: 'Installer en PWA',
    installPwaBody: 'Utilisez l’option Installer / Ajouter à l’écran d’accueil de votre navigateur pour un mode plein écran.',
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
    statStars: 'estrellas',
    statForks: 'forks',
    statLicense: 'licencia',
    statStreams: 'flujos fijos',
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
    installWebBody: 'Abre la URL en Chrome, Safari, Edge, Samsung Tizen, LG webOS o Android TV sin instalar nada.',
    installPwaTitle: 'Instalar como PWA',
    installPwaBody: 'Usa la opción Instalar / Añadir a inicio del navegador para pantalla completa.',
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
    statStars: 'Sterne',
    statForks: 'Forks',
    statLicense: 'Lizenz',
    statStreams: 'feste Streams',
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
    installWebBody: 'Öffne die URL in Chrome, Safari, Edge, Samsung Tizen, LG webOS oder Android TV ohne Installation.',
    installPwaTitle: 'Als PWA installieren',
    installPwaBody: 'Nutze die Option Installieren / Zum Startbildschirm für Vollbildwiedergabe.',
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
    en: 'Full D-Pad navigation, native Android intent launching for free apps (TOU.TV, TVA+, Noovo, Tele-Quebec, YouTube), and browser/PWA mode.',
    fr: 'Navigation D-Pad complète, lancement natif des apps gratuites (TOU.TV, TVA+, Noovo, Télé-Québec, YouTube) et mode PWA.',
    es: 'Navegación D-Pad completa, apertura nativa de apps gratuitas y modo PWA.',
    de: 'Volle D-Pad-Steuerung, nativer App-Start für kostenlose Dienste und PWA-Modus.'
  },
  firetv: {
    status: 'SUPPORTED',
    en: 'Works via Amazon Silk browser or native intent launching for installed free apps. Add to home screen for fast access.',
    fr: 'Fonctionne dans le navigateur Amazon Silk et lance les apps gratuites installées via intent Android.',
    es: 'Funciona con el navegador Amazon Silk y abre apps gratuitas instaladas.',
    de: 'Läuft im Amazon-Silk-Browser und startet installierte kostenlose Apps.'
  },
  roku: {
    status: 'WEB / LAUNCHER',
    en: 'Compatible with web launcher views and paired phone remote control over Nostr.',
    fr: 'Compatible via vue web et télécommande mobile jumelée par QR code.',
    es: 'Compatible mediante vista web y control remoto móvil por código QR.',
    de: 'Kompatibel über Webansicht und gekoppelte Handy-Fernbedienung.'
  },
  tizen: {
    status: 'SUPPORTED',
    en: 'Runs directly in Samsung Smart TV browser with keyboard/remote arrow support and auto-hiding controls.',
    fr: 'Fonctionne dans le navigateur Samsung Tizen avec flèches de télécommande et contrôles auto-masqués.',
    es: 'Funciona en el navegador Samsung Tizen con control por flechas.',
    de: 'Läuft direkt im Samsung-Tizen-Browser mit Pfeiltasten-Steuerung.'
  },
  webos: {
    status: 'SUPPORTED',
    en: 'Runs directly in LG webOS browser with native HLS fallback and clean 10-foot UI.',
    fr: 'Fonctionne dans le navigateur LG webOS avec lecture HLS native et interface salon.',
    es: 'Funciona en el navegador LG webOS con soporte HLS nativo.',
    de: 'Läuft im LG-webOS-Browser mit nativem HLS-Fallback.'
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
    link.setAttribute('href', `${url.pathname.replace(/^\//, '/')}${url.search}${hashPart ? `#${hashPart}` : ''}`);
  });
}

function updateCompatResult(deviceKey, lang) {
  const box = document.getElementById('compat-result');
  if (!box) return;
  const entry = DEVICE_INFO[deviceKey] || DEVICE_INFO.androidtv;
  box.innerHTML = `<div class="compat-status"><span class="live-dot" aria-hidden="true"></span>${entry.status}</div><p>${entry[lang] || entry.en}</p>`;
}

let activeLang = detectLang();
let activeDevice = 'androidtv';
let activeCaptionKey = 'shotHome';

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
    if (img && src) img.setAttribute('src', src);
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

// Optional live repository numbers from the public GitHub API.
const starsEl = document.getElementById('stat-stars');
const forksEl = document.getElementById('stat-forks');
if (starsEl || forksEl) {
  fetch('https://api.github.com/repos/Bwillou1/free-your-tv')
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data) return;
      if (starsEl && typeof data.stargazers_count === 'number') {
        starsEl.textContent = String(data.stargazers_count);
      }
      if (forksEl && typeof data.forks_count === 'number') {
        forksEl.textContent = String(data.forks_count);
      }
    })
    .catch(() => {
      // Quiet fallback keeps "--" if offline or rate-limited.
    });
}

applyLang(activeLang, false);
