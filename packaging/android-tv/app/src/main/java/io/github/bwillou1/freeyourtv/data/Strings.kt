package io.github.bwillou1.freeyourtv.data

object Strings {
    private val table: Map<String, Map<String, String>> = mapOf(
        "en" to mapOf(
            "morning" to "GOOD MORNING",
            "afternoon" to "GOOD AFTERNOON",
            "evening" to "GOOD EVENING",
            "settings" to "Settings",
            "loading" to "Checking live public streams...",
            "empty" to "No active channels found for this region.",
            "disabled" to "This app is currently disabled by remote configuration.",
            "live" to "LIVE",
            "language" to "Language",
            "country" to "Country",
            "wallpaper" to "Wallpaper",
            "update" to "Check for update",
            "updateReady" to "Update available",
            "upToDate" to "You are on the latest version",
            "reset" to "Reset preferences",
            "close" to "Back",
            "playbackError" to "Stream unavailable or blocked.",
            "blockedStream" to "Stream blocked by safety shield.",
            "retry" to "Retry"
        ),
        "fr" to mapOf(
            "morning" to "BONJOUR",
            "afternoon" to "BON APRÈS-MIDI",
            "evening" to "BONSOIR",
            "settings" to "Réglages",
            "loading" to "Vérification des flux publics en direct...",
            "empty" to "Aucune chaîne active trouvée pour cette région.",
            "disabled" to "Cette application est désactivée par la configuration distante.",
            "live" to "EN DIRECT",
            "language" to "Langue",
            "country" to "Pays",
            "wallpaper" to "Fond d'écran",
            "update" to "Vérifier les mises à jour",
            "updateReady" to "Mise à jour disponible",
            "upToDate" to "Vous avez la dernière version",
            "reset" to "Réinitialiser les réglages",
            "close" to "Retour",
            "playbackError" to "Flux indisponible ou bloqué.",
            "blockedStream" to "Flux bloqué par le bouclier de sécurité.",
            "retry" to "Réessayer"
        ),
        "es" to mapOf(
            "morning" to "BUENOS DÍAS",
            "afternoon" to "BUENAS TARDES",
            "evening" to "BUENAS NOCHES",
            "settings" to "Ajustes",
            "loading" to "Comprobando transmisiones públicas...",
            "empty" to "No se encontraron canales activos para esta región.",
            "disabled" to "Esta aplicación está desactivada por la configuración remota.",
            "live" to "EN VIVO",
            "language" to "Idioma",
            "country" to "País",
            "wallpaper" to "Fondo",
            "update" to "Buscar actualización",
            "updateReady" to "Actualización disponible",
            "upToDate" to "Tienes la última versión",
            "reset" to "Restablecer ajustes",
            "close" to "Volver",
            "playbackError" to "Flujo no disponible o bloqueado.",
            "blockedStream" to "Flujo bloqueado por el escudo de seguridad.",
            "retry" to "Reintentar"
        ),
        "de" to mapOf(
            "morning" to "GUTEN MORGEN",
            "afternoon" to "GUTEN TAG",
            "evening" to "GUTEN ABEND",
            "settings" to "Einstellungen",
            "loading" to "Öffentliche Streams werden geprüft...",
            "empty" to "Keine aktiven Kanäle für diese Region gefunden.",
            "disabled" to "Diese App ist durch die Fernkonfiguration deaktiviert.",
            "live" to "LIVE",
            "language" to "Sprache",
            "country" to "Land",
            "wallpaper" to "Hintergrund",
            "update" to "Nach Update suchen",
            "updateReady" to "Update verfügbar",
            "upToDate" to "Aktuellste Version installiert",
            "reset" to "Einstellungen zurücksetzen",
            "close" to "Zurück",
            "playbackError" to "Stream nicht verfügbar oder blockiert.",
            "blockedStream" to "Stream durch Schutzfilter blockiert.",
            "retry" to "Erneut versuchen"
        )
    )

    fun t(locale: String, key: String): String {
        val map = table[locale] ?: table["en"]!!
        return map[key] ?: table["en"]?.get(key) ?: key
    }
}
