package main

import "strings"

type Locale string

const (
	LocaleEN Locale = "en"
	LocaleFR Locale = "fr"
	LocaleES Locale = "es"
	LocaleDE Locale = "de"
)

type Strings struct {
	Tagline          string
	CardConfig       string
	CardVersion      string
	CardDevices      string
	CardADB          string
	StatusOnline     string
	StatusOffline    string
	StatusChecking   string
	StatusUpToDate   string
	StatusUpdateAvail string
	StatusForced     string
	StatusMissing    string
	StatusReady      string
	MenuInstall      string
	MenuConnect      string
	MenuPair         string
	MenuRemoteCheck  string
	MenuLanguage     string
	MenuDiag         string
	MenuLogs         string
	MenuQuit         string
	LogsTitle        string
	LogsEmpty        string
	SelectTV         string
	EnterIP          string
	EnterPairAddr    string
	EnterPairCode    string
	HintMenu         string
	HintDevices      string
	HintInput        string
	HintResult       string
	WorkingConnect   string
	WorkingPair      string
	WorkingDownload  string
	WorkingInstall   string
	WorkingLaunch    string
	WorkingRemote    string
	DoneTitle        string
	ErrTitle         string
	DiagTitle        string
	RemoteTitle      string
	UpdateBanner     string
	UpdateForced     string
	NoDevices        string
	ADBFound         string
	ADBMissing       string
	CurrentVersion   string
	LatestVersion    string
	ReleaseLabel     string
	ReasonLabel      string
	BlocklistLabel   string
}

func parseLocale(raw string) Locale {
	switch strings.ToLower(strings.TrimPrefix(strings.TrimPrefix(strings.TrimSpace(raw), "--"), "-")) {
	case "fr", "fr-ca", "fr-fr":
		return LocaleFR
	case "es", "es-es", "es-mx":
		return LocaleES
	case "de", "de-de", "de-at", "de-ch":
		return LocaleDE
	default:
		return LocaleEN
	}
}

func nextLocale(l Locale) Locale {
	switch l {
	case LocaleEN:
		return LocaleFR
	case LocaleFR:
		return LocaleES
	case LocaleES:
		return LocaleDE
	default:
		return LocaleEN
	}
}

func getStrings(l Locale) Strings {
	switch l {
	case LocaleFR:
		return Strings{
			Tagline:           "Tableau de bord TV en direct  ·  Zéro IA  ·  Android / Google / Fire TV",
			CardConfig:        "CONFIG",
			CardVersion:       "VERSION",
			CardDevices:       "APPAREILS",
			CardADB:           "ADB",
			StatusOnline:      "EN LIGNE",
			StatusOffline:     "HORS LIGNE",
			StatusChecking:    "SYNC...",
			StatusUpToDate:    "À JOUR",
			StatusUpdateAvail: "MISE À JOUR",
			StatusForced:      "OBLIGATOIRE",
			StatusMissing:     "ABSENT",
			StatusReady:       "PRÊT",
			MenuInstall:       "Installer / Mettre à jour (Android TV / Google TV / Fire TV)",
			MenuConnect:       "Connecter une TV par IP (ADB :5555)",
			MenuPair:          "Jumelage sans fil (Android 11+ / Google TV)",
			MenuRemoteCheck:   "Vérifier config.json et les mises à jour en direct",
			MenuLanguage:      "Changer de langue  [FR -> ES]",
			MenuDiag:          "Diagnostic des outils et TV connectées",
			MenuLogs:          "Voir les journaux en direct (Logs)",
			MenuQuit:          "Quitter",
			LogsTitle:         "Journaux en direct (FreeYourTV CLI)",
			LogsEmpty:         "Aucun événement enregistré pour l'instant.",
			SelectTV:          "Choisis une TV connectée :",
			EnterIP:           "Adresse IP de la TV (le port :5555 est ajouté automatiquement) :",
			EnterPairAddr:     "IP:PORT de jumelage affiché sur la TV :",
			EnterPairCode:     "Code à 6 chiffres affiché sur la TV :",
			HintMenu:          "↑/↓ naviguer  ·  enter sélectionner  ·  l langue  ·  r actualiser  ·  q quitter",
			HintDevices:       "↑/↓ naviguer  ·  enter installer et lancer  ·  esc retour",
			HintInput:         "enter valider  ·  esc retour",
			HintResult:        "enter retour au menu  ·  q quitter",
			WorkingConnect:    "Connexion à %s...",
			WorkingPair:       "Jumelage avec %s...",
			WorkingDownload:   "Téléchargement du dernier APK depuis GitHub...",
			WorkingInstall:    "Installation sur %s (réglages conservés)...",
			WorkingLaunch:     "Lancement de FreeYourTV sur la TV...",
			WorkingRemote:     "Connexion à bwillou1.github.io/free-your-tv/config.json...",
			DoneTitle:         "Prêt à regarder !",
			ErrTitle:          "Erreur",
			DiagTitle:         "Diagnostic",
			RemoteTitle:       "État en direct (GitHub Pages)",
			UpdateBanner:      "MISE À JOUR DISPONIBLE",
			UpdateForced:      "MISE À JOUR OBLIGATOIRE",
			NoDevices:         "Aucune TV connectée pour le moment",
			ADBFound:          "adb trouvé",
			ADBMissing:        "adb introuvable (brew install android-platform-tools)",
			CurrentVersion:    "Version locale",
			LatestVersion:     "Dernière version",
			ReleaseLabel:      "Release",
			ReasonLabel:       "Raison",
			BlocklistLabel:    "Blocklist",
		}
	case LocaleES:
		return Strings{
			Tagline:           "Panel TV en vivo  ·  Sin IA  ·  Android / Google / Fire TV",
			CardConfig:        "CONFIG",
			CardVersion:       "VERSIÓN",
			CardDevices:       "EQUIPOS",
			CardADB:           "ADB",
			StatusOnline:      "EN LÍNEA",
			StatusOffline:     "SIN CONEXIÓN",
			StatusChecking:    "SYNC...",
			StatusUpToDate:    "AL DÍA",
			StatusUpdateAvail: "ACTUALIZAR",
			StatusForced:      "OBLIGATORIA",
			StatusMissing:     "FALTA",
			StatusReady:       "LISTO",
			MenuInstall:       "Instalar / Actualizar (Android TV / Google TV / Fire TV)",
			MenuConnect:       "Conectar una TV por IP (ADB :5555)",
			MenuPair:          "Emparejamiento inalámbrico (Android 11+ / Google TV)",
			MenuRemoteCheck:   "Comprobar config.json y actualizaciones en vivo",
			MenuLanguage:      "Cambiar idioma  [ES -> DE]",
			MenuDiag:          "Diagnóstico de herramientas y TV conectadas",
			MenuLogs:          "Ver registros en vivo (Logs)",
			MenuQuit:          "Salir",
			LogsTitle:         "Registros en vivo (FreeYourTV CLI)",
			LogsEmpty:         "Aún no hay eventos registrados.",
			SelectTV:          "Elige una TV conectada:",
			EnterIP:           "Dirección IP de la TV (el puerto :5555 se añade solo):",
			EnterPairAddr:     "IP:PUERTO mostrado en la TV:",
			EnterPairCode:     "Código de 6 dígitos mostrado en la TV:",
			HintMenu:          "↑/↓ mover  ·  enter seleccionar  ·  l idioma  ·  r actualizar  ·  q salir",
			HintDevices:       "↑/↓ mover  ·  enter instalar y abrir  ·  esc volver",
			HintInput:         "enter confirmar  ·  esc volver",
			HintResult:        "enter volver al menú  ·  q salir",
			WorkingConnect:    "Conectando a %s...",
			WorkingPair:       "Emparejando con %s...",
			WorkingDownload:   "Descargando el último APK de GitHub...",
			WorkingInstall:    "Instalando en %s (ajustes conservados)...",
			WorkingLaunch:     "Abriendo FreeYourTV en la TV...",
			WorkingRemote:     "Conectando a bwillou1.github.io/free-your-tv/config.json...",
			DoneTitle:         "¡Listo para ver!",
			ErrTitle:          "Error",
			DiagTitle:         "Diagnóstico",
			RemoteTitle:       "Estado en vivo (GitHub Pages)",
			UpdateBanner:      "ACTUALIZACIÓN DISPONIBLE",
			UpdateForced:      "ACTUALIZACIÓN OBLIGATORIA",
			NoDevices:         "No hay TV conectadas todavía",
			ADBFound:          "adb encontrado",
			ADBMissing:        "adb no encontrado (brew install android-platform-tools)",
			CurrentVersion:    "Versión local",
			LatestVersion:     "Última versión",
			ReleaseLabel:      "Release",
			ReasonLabel:       "Motivo",
			BlocklistLabel:    "Blocklist",
		}
	case LocaleDE:
		return Strings{
			Tagline:           "Live-TV-Dashboard  ·  Ohne KI  ·  Android / Google / Fire TV",
			CardConfig:        "CONFIG",
			CardVersion:       "VERSION",
			CardDevices:       "GERÄTE",
			CardADB:           "ADB",
			StatusOnline:      "ONLINE",
			StatusOffline:     "OFFLINE",
			StatusChecking:    "SYNC...",
			StatusUpToDate:    "AKTUELL",
			StatusUpdateAvail: "UPDATE DA",
			StatusForced:      "PFLICHT",
			StatusMissing:     "FEHLT",
			StatusReady:       "BEREIT",
			MenuInstall:       "Installieren / Aktualisieren (Android TV / Google TV / Fire TV)",
			MenuConnect:       "TV per IP verbinden (ADB :5555)",
			MenuPair:          "Kabellose Kopplung (Android 11+ / Google TV)",
			MenuRemoteCheck:   "config.json und Updates live prüfen",
			MenuLanguage:      "Sprache wechseln  [DE -> EN]",
			MenuDiag:          "Diagnose von Tools und verbundenen TVs",
			MenuLogs:          "Live-Logs anzeigen",
			MenuQuit:          "Beenden",
			LogsTitle:         "Live-Logs (FreeYourTV CLI)",
			LogsEmpty:         "Noch keine Einträge vorhanden.",
			SelectTV:          "Verbundenen TV auswählen:",
			EnterIP:           "TV-IP-Adresse (Port :5555 wird automatisch ergänzt):",
			EnterPairAddr:     "IP:PORT vom TV-Bildschirm:",
			EnterPairCode:     "6-stelliger Code vom TV-Bildschirm:",
			HintMenu:          "↑/↓ bewegen  ·  enter wählen  ·  l sprache  ·  r aktualisieren  ·  q beenden",
			HintDevices:       "↑/↓ bewegen  ·  enter installieren & starten  ·  esc zurück",
			HintInput:         "enter bestätigen  ·  esc zurück",
			HintResult:        "enter zurück zum Menü  ·  q beenden",
			WorkingConnect:    "Verbinde mit %s...",
			WorkingPair:       "Kopple mit %s...",
			WorkingDownload:   "Lade neueste APK von GitHub...",
			WorkingInstall:    "Installiere auf %s (Einstellungen bleiben)...",
			WorkingLaunch:     "Starte FreeYourTV auf dem TV...",
			WorkingRemote:     "Verbinde mit bwillou1.github.io/free-your-tv/config.json...",
			DoneTitle:         "Bereit zum Schauen!",
			ErrTitle:          "Fehler",
			DiagTitle:         "Diagnose",
			RemoteTitle:       "Live-Status (GitHub Pages)",
			UpdateBanner:      "UPDATE VERFÜGBAR",
			UpdateForced:      "PFLICHT-UPDATE",
			NoDevices:         "Noch keine TVs verbunden",
			ADBFound:          "adb gefunden",
			ADBMissing:        "adb fehlt (brew install android-platform-tools)",
			CurrentVersion:    "Lokale Version",
			LatestVersion:     "Neueste Version",
			ReleaseLabel:      "Release",
			ReasonLabel:       "Grund",
			BlocklistLabel:    "Blocklist",
		}
	default:
		return Strings{
			Tagline:           "Live TV dashboard  ·  Zero AI  ·  Android / Google / Fire TV",
			CardConfig:        "CONFIG",
			CardVersion:       "VERSION",
			CardDevices:       "DEVICES",
			CardADB:           "ADB",
			StatusOnline:      "ONLINE",
			StatusOffline:     "OFFLINE",
			StatusChecking:    "SYNC...",
			StatusUpToDate:    "UP TO DATE",
			StatusUpdateAvail: "UPDATE",
			StatusForced:      "REQUIRED",
			StatusMissing:     "MISSING",
			StatusReady:       "READY",
			MenuInstall:       "Install / Update (Android TV / Google TV / Fire TV)",
			MenuConnect:       "Connect a TV by IP address (ADB :5555)",
			MenuPair:          "Wireless Pairing (Android 11+ / Google TV)",
			MenuRemoteCheck:   "Check live config.json & updates",
			MenuLanguage:      "Switch language  [EN -> FR]",
			MenuDiag:          "Diagnostics for local tools & connected TVs",
			MenuLogs:          "View live logs",
			MenuQuit:          "Quit",
			LogsTitle:         "Live Logs (FreeYourTV CLI)",
			LogsEmpty:         "No events recorded yet.",
			SelectTV:          "Select a connected TV:",
			EnterIP:           "Enter TV IP address (port :5555 added automatically):",
			EnterPairAddr:     "Pairing IP:PORT shown on TV:",
			EnterPairCode:     "6-digit code shown on TV:",
			HintMenu:          "↑/↓ move  ·  enter select  ·  l language  ·  r refresh  ·  q quit",
			HintDevices:       "↑/↓ move  ·  enter install & launch  ·  esc back",
			HintInput:         "enter submit  ·  esc back",
			HintResult:        "enter back to menu  ·  q quit",
			WorkingConnect:    "Connecting to %s...",
			WorkingPair:       "Pairing with %s...",
			WorkingDownload:   "Downloading latest APK from GitHub...",
			WorkingInstall:    "Installing on %s (settings kept)...",
			WorkingLaunch:     "Launching FreeYourTV on your TV...",
			WorkingRemote:     "Connecting to bwillou1.github.io/free-your-tv/config.json...",
			DoneTitle:         "Ready to watch!",
			ErrTitle:          "Error",
			DiagTitle:         "Diagnostics",
			RemoteTitle:       "Live Status (GitHub Pages)",
			UpdateBanner:      "UPDATE AVAILABLE",
			UpdateForced:      "UPDATE REQUIRED",
			NoDevices:         "No TVs connected yet",
			ADBFound:          "adb found",
			ADBMissing:        "adb missing (brew install android-platform-tools)",
			CurrentVersion:    "Local version",
			LatestVersion:     "Latest version",
			ReleaseLabel:      "Release",
			ReasonLabel:       "Reason",
			BlocklistLabel:    "Blocklist",
		}
	}
}
