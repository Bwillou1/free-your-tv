'  ============================================================
'  MainScene.brs - Top-level scene orchestrator.
'  Holds the home screen, player overlay, settings modal and
'  pairing modal as child groups and routes D-Pad / back / OK
'  between them. Mirrors the web TV app's navigation state machine
'  (main.ts + dpad.ts + numericZap.ts).
' 
'  Child -> parent requests use the Roku observeField pattern:
'  children set a request field, the parent observes it and acts.
'  ============================================================

sub init()
    m.home = m.top.findNode("home")
    m.tvGuide = m.top.findNode("tvGuide")
    m.player = m.top.findNode("player")
    m.settings = m.top.findNode("settings")
    m.wallpaperPicker = m.top.findNode("wallpaperPicker")
    m.pairing = m.top.findNode("pairing")

    ' Exit confirmation dialog (certification req 4.6).
    m.exitDialog = m.top.findNode("exitDialog")
    m.exitDialogTitle = m.top.findNode("exitDialogTitle")
    m.exitDialogMsg = m.top.findNode("exitDialogMsg")
    m.exitOkBtn = m.top.findNode("exitOkBtn")
    m.exitCancelBtn = m.top.findNode("exitCancelBtn")
    m.exitDialog.visible = false

    m.prefs = loadPrefs()
    setLocale(m.prefs.locale)

    m.exitDialogTitle.text = t("app.exitTitle")
    m.exitDialogMsg.text = t("app.exitMessage")
    m.exitOkBtn.text = t("app.exitOk")
    m.exitCancelBtn.text = t("app.exitCancel")
    m.exitOkBtn.observeField("buttonSelected", "onConfirmExit")
    m.exitCancelBtn.observeField("buttonSelected", "onCancelExit")

    ' Optional safe-zone overlay for layout/UX testing (graphics doc).
    ' Toggle with the "safeZone" scene field; defaults to off.
    toggleSafeZone(m.top.safeZone)

    ' --- Wire home screen ---
    m.home.prefs = m.prefs
    m.home.observeField("playChannel", "onPlayChannelRequested")
    m.home.observeField("openShortcut", "onOpenShortcutRequested")
    m.home.observeField("openGuide", "onOpenGuideRequested")
    m.home.observeField("openSettings", "onOpenSettingsRequested")
    m.home.callFunc("onPrefsReady")

    ' --- Wire settings screen ---
    m.settings.prefs = m.prefs
    m.settings.observeField("requestClose", "onSettingsCloseRequested")
    m.settings.observeField("regionChanged", "onRegionChangedRequested")
    m.settings.observeField("wallpaperChanged", "onWallpaperChangedRequested")
    m.settings.observeField("openWallpaperPicker", "onOpenWallpaperPickerRequested")
    m.settings.observeField("openPairing", "onOpenPairingRequested")
    m.settings.observeField("openGithubQr", "onOpenGithubQrRequested")
    m.settings.observeField("profileChanged", "onProfileChangedRequested")
    m.settings.observeField("headerRefresh", "onHeaderRefreshRequested")

    ' --- Wire TV Guide / Catalogue overlay ---
    m.tvGuide.observeField("requestClose", "onTvGuideCloseRequested")
    m.tvGuide.observeField("playChannel", "onTvGuidePlayRequested")

    ' --- Wire player overlay ---
    m.player.observeField("requestClose", "onPlayerCloseRequested")

    ' --- Wire pairing modal ---
    m.pairing.observeField("requestClose", "onPairingCloseRequested")

    ' --- Wire wallpaper gallery picker ---
    m.wallpaperPicker.observeField("changed", "onWallpaperPickerChanged")
    m.wallpaperPicker.observeField("requestClose", "onWallpaperPickerCloseRequested")

    ' Focus goes to the home dock (a real focusable RowList).
    m.home.callFunc("setHomeFocusZone", "dock")

    ' --- Wire deep linking (certification req 5.1 & 5.2) ---
    m.pendingDeepLink = invalid
    m.top.observeField("deepLink", "onDeepLinkRequested")
    m.home.observeField("allChannels", "onChannelsReadyForDeepLink")

    ' Signal launch completion beacon (certification req 3.2).
    m.top.signalBeacon("AppLaunchComplete")
end sub

' ---- Deep Linking (launch args & roInputEvent) ----
sub onDeepLinkRequested()
    dl = m.top.deepLink
    if dl = invalid or Type(dl) <> "roAssociativeArray" then
        return
    end if
    cid = ""
    if dl.contentId <> invalid then
        cid = trimStr(toStr(dl.contentId))
    end if
    if cid = "" then
        return
    end if
    m.pendingDeepLink = dl
    tryHandlePendingDeepLink()
end sub

sub onChannelsReadyForDeepLink()
    if m.pendingDeepLink <> invalid then
        tryHandlePendingDeepLink()
    end if
end sub

sub tryHandlePendingDeepLink()
    if m.pendingDeepLink = invalid then
        return
    end if
    targetId = LCase(trimStr(toStr(m.pendingDeepLink.contentId)))

    ' Neutral app-screen deep links (no third-party channel required)
    if targetId = "settings" then
        m.pendingDeepLink = invalid
        m.wallpaperPicker.visible = false
        m.pairing.visible = false
        m.tvGuide.visible = false
        m.player.visible = false
        m.settings.prefs = m.prefs
        m.settings.visible = true
        m.settings.callFunc("open")
        return
    else if targetId = "guide" or targetId = "catalogue" then
        m.pendingDeepLink = invalid
        m.settings.visible = false
        m.wallpaperPicker.visible = false
        m.pairing.visible = false
        m.player.visible = false
        m.tvGuide.visible = true
        m.tvGuide.callFunc("open", m.home.allChannels, m.prefs.favorites, m.prefs.region, m.prefs.locale)
        return
    end if

    channels = m.home.allChannels
    if channels = invalid or channels.Count() = 0 then
        return
    end if

    ' Neutral live deep link ("live" / "first"): starts the #1 active verified
    ' public stream dynamically (zero hardcoded URLs, zero broadcaster names).
    if targetId = "live" or targetId = "first" then
        ch = channels[0]
        m.pendingDeepLink = invalid
        m.settings.visible = false
        m.wallpaperPicker.visible = false
        m.pairing.visible = false
        m.tvGuide.visible = false
        m.player.visible = true
        m.player.callFunc("play", ch, channels, 0, m.prefs.locale)
        return
    end if

    targetIdx = -1
    for i = 0 to channels.Count() - 1
        ch = channels[i]
        chId = LCase(toStr(ch.id))
        chTitle = LCase(toStr(ch.title))
        if chId = targetId or chTitle = targetId then
            targetIdx = i
            exit for
        end if
    end for
    if targetIdx >= 0 then
        ch = channels[targetIdx]
        m.pendingDeepLink = invalid
        ' Close any open modal before launching deep-linked channel.
        m.settings.visible = false
        m.wallpaperPicker.visible = false
        m.pairing.visible = false
        m.tvGuide.visible = false
        m.player.visible = true
        m.player.callFunc("play", ch, channels, targetIdx, m.prefs.locale)
    end if
end sub

' ---- Home -> Player ----
sub onPlayChannelRequested()
    ch = m.home.playChannel
    if ch = invalid or Type(ch) <> "roAssociativeArray" then
        return
    end if
    if m.player.visible then
        return
    end if
    list = []
    if m.home.allChannels <> invalid then
        for each c in m.home.allChannels
            list.Push(c)
        end for
    end if
    idx = -1
    for i = 0 to list.Count() - 1
        if list[i].id = ch.id then
            idx = i
        end if
    end for
    if idx < 0 then
        list.Unshift(ch)
        idx = 0
    end if
    m.player.visible = true
    m.player.callFunc("play", ch, list, idx, m.prefs.locale)
end sub

sub onPlayerCloseRequested()
    m.player.requestClose = false
    m.player.visible = false
    m.home.playChannel = invalid
    m.tvGuide.playChannel = invalid
    if m.tvGuide.visible then
        m.tvGuide.callFunc("open", m.home.allChannels, m.prefs.favorites, m.prefs.region, m.prefs.locale)
    else
        m.home.callFunc("setHomeFocusZone", "dock")
    end if
end sub

' ---- Home -> Shortcut (web/TV, no native block) ----
sub onOpenShortcutRequested()
    ' Roku OS does not support opening external web browsers or
    ' running roUrlTransfer on the render thread.
    return
end sub

' ---- Home -> Settings ----
sub onOpenSettingsRequested()
    if m.settings.visible then
        return
    end if
    m.settings.prefs = m.prefs
    m.settings.visible = true
    m.settings.callFunc("open")
end sub

sub onSettingsCloseRequested()
    m.settings.requestClose = false
    m.settings.visible = false
    m.home.openSettings = false
    m.prefs = m.settings.prefs
    m.home.prefs = m.prefs
    m.home.callFunc("setHomeFocusZone", "dock")
end sub

sub onRegionChangedRequested()
    m.prefs = m.settings.prefs
    m.home.prefs = m.prefs
    m.home.callFunc("startFetch")
end sub

sub onWallpaperChangedRequested()
    m.prefs = m.settings.prefs
    m.home.prefs = m.prefs
    m.home.callFunc("applyWallpaper")
end sub

sub onOpenWallpaperPickerRequested()
    if m.wallpaperPicker.visible then
        return
    end if
    intervalMin = 0
    if m.prefs.wallpaperIntervalMin <> invalid then
        intervalMin = m.prefs.wallpaperIntervalMin
    end if
    m.settings.visible = false
    m.wallpaperPicker.visible = true
    m.wallpaperPicker.callFunc("open", m.prefs.wallpaperIdx, intervalMin, m.prefs.locale)
end sub

sub onWallpaperPickerChanged()
    m.prefs.wallpaperIdx = m.wallpaperPicker.selectedIdx
    m.prefs.wallpaperIntervalMin = m.wallpaperPicker.intervalMin
    savePrefs(m.prefs)
    m.home.prefs = m.prefs
    m.home.callFunc("applyWallpaper")
end sub

sub onWallpaperPickerCloseRequested()
    m.wallpaperPicker.requestClose = false
    m.wallpaperPicker.visible = false
    m.settings.prefs = m.prefs
    m.settings.visible = true
    m.settings.callFunc("open")
end sub

sub onHeaderRefreshRequested()
    m.home.callFunc("updateHeader")
end sub

sub onProfileChangedRequested()
    m.home.callFunc("reloadProfile")
end sub

' ---- Settings -> Pairing ----
sub onOpenPairingRequested()
    token = generatePairToken()
    remoteUrl = "https://bwillou1.github.io/free-your-tv/app/remote/"
    if m.pairing.visible then
        return
    end if
    m.settings.visible = false
    m.pairing.visible = true
    m.pairing.callFunc("open", token, remoteUrl, m.prefs.locale)
end sub

sub onOpenGithubQrRequested()
    if m.pairing.visible then
        return
    end if
    m.settings.visible = false
    m.pairing.visible = true
    loc = m.prefs.locale
    if loc = "fr" then
        titleText = "Projet GitHub"
        subText = "Scannez ce code avec votre téléphone pour consulter le code source open source, les règles de sécurité et contribuer."
        badgeLbl = "Dépôt officiel"
    else if loc = "es" then
        titleText = "Proyecto GitHub"
        subText = "Escanee este código con su teléfono para ver el código fuente abierto y las reglas de seguridad."
        badgeLbl = "Repositorio oficial"
    else if loc = "de" then
        titleText = "GitHub-Projekt"
        subText = "Scannen Sie diesen Code mit Ihrem Telefon, um den Open-Source-Quellcode anzusehen."
        badgeLbl = "Offizielles Repo"
    else
        titleText = "GitHub Project"
        subText = "Scan this code with your phone to view the open source repository, security rules, and contribute."
        badgeLbl = "Official repository"
    end if
    m.pairing.callFunc("openUrlQr", titleText, subText, "https://github.com/Bwillou1/free-your-tv", badgeLbl, "Bwillou1", loc)
end sub

sub onPairingCloseRequested()
    m.pairing.requestClose = false
    m.pairing.visible = false
    m.settings.visible = true
    m.settings.callFunc("open")
end sub

sub onOpenGuideRequested()
    if m.tvGuide.visible then
        return
    end if
    m.tvGuide.visible = true
    m.tvGuide.callFunc("open", m.home.allChannels, m.prefs.favorites, m.prefs.region, m.prefs.locale)
end sub

sub onTvGuideCloseRequested()
    m.tvGuide.requestClose = false
    m.tvGuide.visible = false
    m.home.openGuide = false
    m.home.callFunc("setHomeFocusZone", "guide")
end sub

sub onTvGuidePlayRequested()
    ch = m.tvGuide.playChannel
    if ch = invalid or Type(ch) <> "roAssociativeArray" then
        return
    end if
    if m.player.visible then
        return
    end if
    list = []
    if m.home.allChannels <> invalid then
        for each c in m.home.allChannels
            list.Push(c)
        end for
    end if
    idx = -1
    for i = 0 to list.Count() - 1
        if list[i].id = ch.id then
            idx = i
        end if
    end for
    if idx < 0 then
        list.Unshift(ch)
        idx = 0
    end if
    m.player.visible = true
    m.player.callFunc("play", ch, list, idx, m.prefs.locale)
end sub

' Generate a short pairing token (mirrors the web pairToken concept).
function generatePairToken() as string
    dt = CreateObject("roDateTime")
    seed = dt.GetSeconds() + dt.GetMinutes() * 60 + dt.GetHours() * 3600
    chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    out = ""
    for i = 0 to 5
        out = out + Mid(chars, (seed mod 32) + 1, 1)
        seed = seed * 7 + 13
    end for
    return out
end function

' ---- Exit confirmation dialog (certification req 4.6) ----
' Back on the home screen (no overlay open) asks for confirmation
' before exiting the app. Confirming sets the exitApp field, which the
' main loop in main.brs observes and uses to terminate the app.
sub showExitDialog()
    if m.exitDialog.visible then
        return
    end if
    m.exitDialog.visible = true
    m.exitOkBtn.setFocus(true)
end sub

sub hideExitDialog()
    m.exitDialog.visible = false
    m.home.callFunc("setHomeFocusZone", "dock")
end sub

sub onConfirmExit()
    m.top.exitApp = true
end sub

sub onCancelExit()
    hideExitDialog()
end sub

' ---- Safe-zone overlay (graphics doc) ----
' Draws Title/Action safe-zone outlines over the scene when toggled.
' DEV/TEST tool: set the MainScene "safeZone" field to true to enable.
sub toggleSafeZone(enabled as boolean)
    if enabled then
        SafeZone(m.top, true)
    else
        SafeZone(m.top, false)
    end if
end sub

' ---- Global D-Pad routing ----
function onKeyEvent(key as string, press as boolean) as boolean
    if not press then
        return false
    end if

    ' Exit dialog owns Back (cancel) and Left/Right focus switching.
    if m.exitDialog.visible then
        if key = "back" then
            hideExitDialog()
            return true
        else if key = "left" then
            m.exitOkBtn.setFocus(true)
            return true
        else if key = "right" then
            m.exitCancelBtn.setFocus(true)
            return true
        end if
        return false
    end if

    ' Player owns keys while visible.
    if m.player.visible then
        return m.player.callFunc("handleKey", key, press)
    end if

    ' TV Guide / Catalogue owns keys while visible.
    if m.tvGuide.visible then
        return m.tvGuide.callFunc("handleKey", key, press)
    end if

    ' Wallpaper picker owns keys while visible.
    if m.wallpaperPicker.visible then
        return m.wallpaperPicker.callFunc("handleKey", key, press)
    end if

    ' Settings modal owns back.
    if m.settings.visible then
        return m.settings.callFunc("handleKey", key, press)
    end if

    ' Pairing modal owns back.
    if m.pairing.visible then
        return m.pairing.callFunc("handleKey", key, press)
    end if

    ' Back on the home screen (no overlay) requests app exit with
    ' confirmation (certification req 4.6).
    if key = "back" then
        showExitDialog()
        return true
    end if

    ' Home handles the rest.
    return m.home.callFunc("handleKey", key, press)
end function
