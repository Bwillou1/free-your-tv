const COPY = {
  en: {
    navRegions: 'Regions',
    navInstall: 'Install',
    navDocs: 'Docs',
    navControls: 'Controls',
    navLegal: 'Legal',
    heroTitle: 'Open-source broadcast TV launcher and live player.',
    heroSummary:
      'Runs entirely in the browser or as a Smart TV launcher. Discovers public live streams dynamically, includes a 2-hour EPG guide, and pairs with your phone over Nostr. No server, no account, no ads, no tracking.',
    openApp: 'Open Live TV',
    openRemote: 'Phone Remote',
    viewSource: 'Source on GitHub',
    specBoxTitle: 'System summary',
    specLicense: 'License',
    specRuntime: 'Runtime',
    specLocales: 'Languages',
    specStreams: 'Stream URLs',
    specPrivacy: 'Telemetry',
    regionsTitle: 'Starter regions',
    regionsDesc: 'Select a country to save it locally and open the live TV player with regional priority.',
    installTitle: 'Installation',
    installDesc: 'Deploy free as a static site or run directly on a television browser.',
    installWebTitle: 'Any browser or Smart TV',
    installWebBody: 'Open the hosted URL on Chrome, Safari, Edge, Samsung Tizen, LG webOS, or Roku web views. No installation required.',
    installPwaTitle: 'Install as a PWA',
    installPwaBody: 'Use your browser Install / Add to Home Screen prompt for full-screen playback on phones, tablets, and desktops.',
    installLocalTitle: 'Run locally',
    installLocalBody: 'Clone the repository and start the Vite development server or build static files for GitHub Pages and Cloudflare Pages.',
    docsTitle: 'Documentation',
    docsDesc: 'How stream discovery, TV guide schedules, security, and pairing work.',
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
    footerText: 'MIT License. Independent open-source software, not affiliated with any broadcaster or telecom operator.'
  },
  fr: {
    navRegions: 'Régions',
    navInstall: 'Installation',
    navDocs: 'Docs',
    navControls: 'Contrôles',
    navLegal: 'Légal',
    heroTitle: 'Lanceur TV open source et lecteur en direct.',
    heroSummary:
      'Fonctionne entièrement dans le navigateur ou comme lanceur Smart TV. Découvre les flux publics dynamiquement, intègre un guide horaire 2 heures et se pilote au téléphone via Nostr. Sans serveur, sans compte, sans pub, sans pistage.',
    openApp: 'Ouvrir la TV en direct',
    openRemote: 'Télécommande mobile',
    viewSource: 'Code sur GitHub',
    specBoxTitle: 'Fiche technique',
    specLicense: 'Licence',
    specRuntime: 'Exécution',
    specLocales: 'Langues',
    specStreams: 'URLs de flux',
    specPrivacy: 'Télémétrie',
    regionsTitle: 'Régions de départ',
    regionsDesc: 'Choisissez un pays pour le mémoriser localement et ouvrir la TV avec les chaînes régionales en tête.',
    installTitle: 'Installation',
    installDesc: 'Déployez gratuitement en site statique ou ouvrez directement sur un téléviseur.',
    installWebTitle: 'Tout navigateur ou Smart TV',
    installWebBody: 'Ouvrez l’URL sur Chrome, Safari, Edge, Samsung Tizen, LG webOS ou Android TV sans rien installer.',
    installPwaTitle: 'Installer en PWA',
    installPwaBody: 'Utilisez l’option Installer / Ajouter à l’écran d’accueil de votre navigateur pour un mode plein écran.',
    installLocalTitle: 'Lancer en local',
    installLocalBody: 'Clonez le dépôt et démarrez Vite ou compilez les fichiers statiques pour GitHub Pages et Cloudflare Pages.',
    docsTitle: 'Documentation',
    docsDesc: 'Fonctionnement de la découverte des flux, du guide horaire, de la sécurité et du jumelage.',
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
    footerText: 'Licence MIT. Projet open source indépendant, non affilié à un diffuseur ou un opérateur télécom.'
  },
  es: {
    navRegions: 'Regiones',
    navInstall: 'Instalación',
    navDocs: 'Docs',
    navControls: 'Controles',
    navLegal: 'Legal',
    heroTitle: 'Lanzador de TV open source y reproductor en vivo.',
    heroSummary:
      'Funciona completamente en el navegador o en Smart TV. Descubre flujos públicos dinámicamente, incluye guía de 2 horas y control remoto vía Nostr. Sin servidor, sin cuenta, sin anuncios y sin rastreo.',
    openApp: 'Abrir TV en vivo',
    openRemote: 'Control móvil',
    viewSource: 'Código en GitHub',
    specBoxTitle: 'Resumen técnico',
    specLicense: 'Licencia',
    specRuntime: 'Ejecución',
    specLocales: 'Idiomas',
    specStreams: 'URLs fijas',
    specPrivacy: 'Telemetría',
    regionsTitle: 'Regiones iniciales',
    regionsDesc: 'Selecciona un país para guardarlo localmente y abrir la TV con prioridad regional.',
    installTitle: 'Instalación',
    installDesc: 'Despliega gratis como sitio estático o ábrelo directamente en un televisor.',
    installWebTitle: 'Cualquier navegador o Smart TV',
    installWebBody: 'Abre la URL en Chrome, Safari, Edge, Samsung Tizen, LG webOS o Android TV sin instalar nada.',
    installPwaTitle: 'Instalar como PWA',
    installPwaBody: 'Usa la opción Instalar / Añadir a inicio del navegador para pantalla completa.',
    installLocalTitle: 'Ejecutar localmente',
    installLocalBody: 'Clona el repositorio y ejecuta Vite o compila los archivos estáticos para GitHub Pages o Cloudflare Pages.',
    docsTitle: 'Documentación',
    docsDesc: 'Cómo funciona el descubrimiento de flujos, la guía, la seguridad y el emparejamiento.',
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
    footerText: 'Licencia MIT. Software independiente de código abierto, sin afiliación a operadores.'
  },
  de: {
    navRegions: 'Regionen',
    navInstall: 'Installation',
    navDocs: 'Doku',
    navControls: 'Steuerung',
    navLegal: 'Rechtliches',
    heroTitle: 'Open-Source-TV-Launcher und Live-Player.',
    heroSummary:
      'Läuft vollständig im Browser oder auf Smart TVs. Findet öffentliche Streams dynamisch, bietet einen 2-Stunden-Guide und eine Handy-Fernbedienung über Nostr. Ohne Server, Konto, Werbung oder Tracking.',
    openApp: 'Live-TV öffnen',
    openRemote: 'Fernbedienung',
    viewSource: 'Quellcode auf GitHub',
    specBoxTitle: 'Systemübersicht',
    specLicense: 'Lizenz',
    specRuntime: 'Laufzeit',
    specLocales: 'Sprachen',
    specStreams: 'Feste URLs',
    specPrivacy: 'Telemetrie',
    regionsTitle: 'Startregionen',
    regionsDesc: 'Wähle ein Land, um es lokal zu speichern und mit regionaler Priorität zu starten.',
    installTitle: 'Installation',
    installDesc: 'Kostenlos als statische Seite deployen oder direkt im TV-Browser öffnen.',
    installWebTitle: 'Jeder Browser oder Smart TV',
    installWebBody: 'Öffne die URL in Chrome, Safari, Edge, Samsung Tizen, LG webOS oder Android TV ohne Installation.',
    installPwaTitle: 'Als PWA installieren',
    installPwaBody: 'Nutze die Option Installieren / Zum Startbildschirm für Vollbildwiedergabe.',
    installLocalTitle: 'Lokal ausführen',
    installLocalBody: 'Klone das Repository und starte Vite oder baue statische Dateien für GitHub Pages und Cloudflare Pages.',
    docsTitle: 'Dokumentation',
    docsDesc: 'So funktionieren Stream-Suche, TV-Guide, Sicherheit und Kopplung.',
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
    footerText: 'MIT-Lizenz. Unabhängige Open-Source-Software, nicht mit Sendern oder Anbietern verbunden.'
  }
};

function detectLang() {
  const stored = localStorage.getItem('fytv_locale');
  if (stored && COPY[stored]) return stored;
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return COPY[nav] ? nav : 'en';
}

function applyLang(lang) {
  const dict = COPY[lang] || COPY.en;
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
  });
  try {
    localStorage.setItem('fytv_locale', lang);
  } catch {
    // Ignore storage restrictions.
  }
}

document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyLang(btn.getAttribute('data-lang') || 'en'));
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
              locale: detectLang(),
              region
            };
        prefs.region = region;
        prefs.locale = document.documentElement.lang || detectLang();
        localStorage.setItem('fytv_preferences_v1', JSON.stringify(prefs));
      } catch {
        // Ignore storage restrictions.
      }
    }
    window.location.href = '../';
  });
});

applyLang(detectLang());
