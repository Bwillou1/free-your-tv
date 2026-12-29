function getTranslations(locale as string) as object
    if locale = "fr" then
        return {
            morning: "BONJOUR",
            afternoon: "BON APRES-MIDI",
            evening: "BONSOIR",
            loading: "Chargement des chaines...",
            syncing: "Synchronisation de la blocklist et des flux publics",
            live: "EN DIRECT",
            okToWatch: "OK pour regarder",
            optionsHint: "* Reglages",
            favHint: "Replay: favori",
            rowFavorites: "Favoris",
            rowFeatured: "En vedette",
            rowNews: "Infos et actualites",
            rowSports: "Sport",
            rowMovies: "Cinema et series",
            rowDocs: "Documentaires et nature",
            rowMusic: "Musique",
            rowKids: "Jeunesse",
            rowAll: "Toutes les chaines",
            noChannels: "Aucune chaine active disponible.",
            drmStopped: "Acces restreint ou flux protege DRM arrete.",
            streamError: "Flux indisponible. Choisissez une autre chaine.",
            settingsTitle: "Reglages",
            settingsLang: "Langue",
            settingsRegion: "Region / Pays",
            settingsWallpaper: "Fond d'ecran",
            settingsClose: "Fermer (Back)",
            nowPrefix: "Maintenant: ",
            nextPrefix: "Ensuite: ",
            channelsUnit: "chaines"
        }
    else if locale = "es" then
        return {
            morning: "BUENOS DIAS",
            afternoon: "BUENAS TARDES",
            evening: "BUENAS NOCHES",
            loading: "Cargando canales...",
            syncing: "Sincronizando blocklist y transmisiones publicas",
            live: "EN VIVO",
            okToWatch: "OK para ver",
            optionsHint: "* Ajustes",
            favHint: "Replay: favorito",
            rowFavorites: "Favoritos",
            rowFeatured: "Destacados",
            rowNews: "Noticias",
            rowSports: "Deportes",
            rowMovies: "Cine y series",
            rowDocs: "Documentales",
            rowMusic: "Musica",
            rowKids: "Infantil",
            rowAll: "Todos los canales",
            noChannels: "No hay canales activos disponibles.",
            drmStopped: "Acceso restringido o flujo DRM detenido.",
            streamError: "Transmision no disponible. Elija otro canal.",
            settingsTitle: "Ajustes",
            settingsLang: "Idioma",
            settingsRegion: "Region / Pais",
            settingsWallpaper: "Fondo de pantalla",
            settingsClose: "Cerrar (Back)",
            nowPrefix: "Ahora: ",
            nextPrefix: "Despues: ",
            channelsUnit: "canales"
        }
    else if locale = "de" then
        return {
            morning: "GUTEN MORGEN",
            afternoon: "GUTEN TAG",
            evening: "GUTEN ABEND",
            loading: "Sender werden geladen...",
            syncing: "Blocklist und oeffentliche Streams werden synchronisiert",
            live: "LIVE",
            okToWatch: "OK zum Ansehen",
            optionsHint: "* Einstellungen",
            favHint: "Replay: Favorit",
            rowFavorites: "Favoriten",
            rowFeatured: "Empfohlen",
            rowNews: "Nachrichten",
            rowSports: "Sport",
            rowMovies: "Filme und Serien",
            rowDocs: "Dokumentationen",
            rowMusic: "Musik",
            rowKids: "Kinder",
            rowAll: "Alle Sender",
            noChannels: "Keine aktiven Sender verfuegbar.",
            drmStopped: "Zugriff beschraenkt oder DRM-Stream gestoppt.",
            streamError: "Stream nicht verfuegbar. Anderen Sender waehlen.",
            settingsTitle: "Einstellungen",
            settingsLang: "Sprache",
            settingsRegion: "Region / Land",
            settingsWallpaper: "Hintergrund",
            settingsClose: "Schliessen (Back)",
            nowPrefix: "Jetzt: ",
            nextPrefix: "Danach: ",
            channelsUnit: "Sender"
        }
    else
        return {
            morning: "GOOD MORNING",
            afternoon: "GOOD AFTERNOON",
            evening: "GOOD EVENING",
            loading: "Loading channels...",
            syncing: "Syncing blocklist and public streams",
            live: "LIVE",
            okToWatch: "OK to watch",
            optionsHint: "* Settings",
            favHint: "Replay: favorite",
            rowFavorites: "Favorites",
            rowFeatured: "Featured",
            rowNews: "News",
            rowSports: "Sports",
            rowMovies: "Movies & Series",
            rowDocs: "Documentaries & Nature",
            rowMusic: "Music",
            rowKids: "Kids",
            rowAll: "All Channels",
            noChannels: "No active channels available.",
            drmStopped: "Access restricted or DRM-protected stream stopped.",
            streamError: "Stream unavailable. Choose another channel.",
            settingsTitle: "Settings",
            settingsLang: "Language",
            settingsRegion: "Region / Country",
            settingsWallpaper: "Wallpaper",
            settingsClose: "Close (Back)",
            nowPrefix: "Now: ",
            nextPrefix: "Next: ",
            channelsUnit: "channels"
        }
    end if
end function

function getWallpaperList() as object
    base = "https://bwillou1.github.io/free-your-tv/app/wallpapers/"
    return [
        { name: "Lake Usoriyama", url: base + "06-osorezan-lake-usoriyama.jpg" },
        { name: "Lake Pukaki", url: base + "02-lake-pukaki.jpg" },
        { name: "Aurora Borealis", url: base + "05-aurora-borealis.jpg" },
        { name: "Lake Tahoe", url: base + "07-lake-tahoe-autumn-island.jpg" },
        { name: "Ecola Sunset", url: base + "08-ecola-shoreline-sunset.jpg" },
        { name: "Deep Winter Fog", url: base + "10-deep-winter-fog.jpg" },
        { name: "Tateyama Route", url: base + "01-tateyama-kurobe-alpine-route.jpg" },
        { name: "Desert Dunes", url: base + "09-california-desert-dunes.jpg" }
    ]
end function

function getRegionList() as object
    return [
        { code: "CA", label: "Canada / Quebec" },
        { code: "US", label: "United States" },
        { code: "MX", label: "Mexico" },
        { code: "FR", label: "France" },
        { code: "BE", label: "Belgium" },
        { code: "CH", label: "Switzerland" },
        { code: "GB", label: "United Kingdom" },
        { code: "DE", label: "Germany" },
        { code: "AT", label: "Austria" },
        { code: "ES", label: "Spain" }
    ]
end function
