sub init()
    m.prefs = loadPrefs()
    m.tr = getTranslations(m.prefs.locale)
    m.wallpapers = getWallpaperList()
    m.regions = getRegionList()
    m.locales = ["fr", "en", "es", "de"]

    m.wallpaper = m.top.findNode("wallpaper")
    m.wallpaperCaption = m.top.findNode("wallpaperCaption")
    m.previewVideo = m.top.findNode("previewVideo")
    m.homeView = m.top.findNode("homeView")
    m.guideView = m.top.findNode("guideView")
    m.settingsOverlay = m.top.findNode("settingsOverlay")
    m.videoPlayer = m.top.findNode("videoPlayer")

    m.clockLabel = m.top.findNode("clock")
    m.dateLabel = m.top.findNode("dateLabel")
    m.greetingLabel = m.top.findNode("greeting")
    m.weatherLabel = m.top.findNode("weather")
    m.settingsGear = m.top.findNode("settingsGear")
    m.guideStripNowTag = m.top.findNode("guideStripNowTag")
    m.guideStripNow = m.top.findNode("guideStripNow")
    m.guidePillImg = m.top.findNode("guidePillImg")
    m.guidePillLabel = m.top.findNode("guidePillLabel")
    m.focusedTitle = m.top.findNode("focusedTitle")
    m.homeDock = m.top.findNode("homeDock")

    m.guideTitle = m.top.findNode("guideTitle")
    m.guideHint = m.top.findNode("guideHint")
    m.guideRows = m.top.findNode("guideRows")

    m.settingsTitle = m.top.findNode("settingsTitle")
    m.settingsList = m.top.findNode("settingsList")
    m.settingsFooter = m.top.findNode("settingsFooter")

    m.allChannels = []
    m.homeItems = []
    m.guideRowsData = []
    m.focusedChannel = invalid
    ' Focus zones on home: "dock" | "guide" | "settings"
    m.homeFocusZone = "dock"
    m.returnToGuide = false

    applyWallpaper()
    applyStaticLabels()
    updateClock()

    m.clockTimer = CreateObject("roSGNode", "Timer")
    m.clockTimer.duration = 30
    m.clockTimer.repeat = true
    m.clockTimer.observeField("fire", "updateClock")
    m.clockTimer.control = "start"

    ' Delayed 1.5s muted live preview behind the frosted dock when resting on a channel
    m.previewTimer = CreateObject("roSGNode", "Timer")
    m.previewTimer.duration = 1.5
    m.previewTimer.repeat = false
    m.previewTimer.observeField("fire", "startMutedPreview")

    m.homeDock.observeField("rowItemFocused", "onHomeFocused")
    m.homeDock.observeField("rowItemSelected", "onHomeSelected")
    m.guideRows.observeField("rowItemFocused", "onGuideFocused")
    m.guideRows.observeField("rowItemSelected", "onGuideSelected")
    m.settingsList.observeField("itemSelected", "onSettingSelected")
    m.videoPlayer.observeField("state", "onVideoStateChanged")
    m.previewVideo.observeField("state", "onPreviewStateChanged")
    setHomeFocusZone("dock")

    startFetch()
end sub

sub stopMutedPreview()
    m.previewTimer.control = "stop"
    if m.previewVideo.visible or m.previewVideo.state = "playing" or m.previewVideo.state = "buffering" then
        m.previewVideo.control = "stop"
        m.previewVideo.visible = false
    end if
    m.wallpaperCaption.visible = true
end sub

sub scheduleMutedPreview()
    stopMutedPreview()
    if m.homeView.visible and not m.videoPlayer.visible and not m.settingsOverlay.visible and m.focusedChannel <> invalid then
        m.previewTimer.control = "start"
    end if
end sub

sub startMutedPreview()
    if not m.homeView.visible or m.videoPlayer.visible or m.settingsOverlay.visible then return
    if m.homeFocusZone <> "dock" or m.focusedChannel = invalid then return
    content = CreateObject("roSGNode", "ContentNode")
    content.url = m.focusedChannel.url
    content.streamFormat = "hls"
    content.live = true
    m.previewVideo.mute = true
    m.previewVideo.content = content
    m.previewVideo.visible = true
    m.previewVideo.control = "play"
    m.wallpaperCaption.visible = false
end sub

sub onPreviewStateChanged()
    if m.previewVideo.state = "error" then
        m.previewVideo.control = "stop"
        m.previewVideo.visible = false
    end if
end sub

sub setHomeFocusZone(zone as string)
    m.homeFocusZone = zone
    if zone = "settings" then
        stopMutedPreview()
        m.settingsGear.uri = "pkg:/images/gear_focus.png"
        m.guidePillImg.uri = "pkg:/images/pill_btn.png"
        m.guidePillLabel.color = "0xF4F4F5FF"
        m.top.setFocus(true)
    else if zone = "guide" then
        stopMutedPreview()
        m.settingsGear.uri = "pkg:/images/gear_btn.png"
        m.guidePillImg.uri = "pkg:/images/pill_btn_focus.png"
        m.guidePillLabel.color = "0x09090BFF"
        m.top.setFocus(true)
    else
        m.settingsGear.uri = "pkg:/images/gear_btn.png"
        m.guidePillImg.uri = "pkg:/images/pill_btn.png"
        m.guidePillLabel.color = "0xF4F4F5FF"
        m.homeDock.setFocus(true)
        scheduleMutedPreview()
    end if
end sub

sub applyWallpaper()
    idx = m.prefs.wallpaperIdx
    if idx < 0 or idx >= m.wallpapers.Count() then idx = 0
    m.prefs.wallpaperIdx = idx
    m.wallpaper.uri = m.wallpapers[idx].url
    m.wallpaperCaption.text = m.wallpapers[idx].name
end sub

sub applyStaticLabels()
    m.tr = getTranslations(m.prefs.locale)
    m.settingsTitle.text = m.tr.settingsTitle
    m.settingsFooter.text = "OK: change  /  " + m.tr.settingsClose
    m.guideStripNowTag.text = m.tr.live
    if m.prefs.locale = "fr" then
        m.guidePillLabel.text = "Ouvrir le guide"
        m.guideTitle.text = "Guide TV (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: lire  /  Replay: favori  /  *: accueil"
    else if m.prefs.locale = "es" then
        m.guidePillLabel.text = "Abrir guia"
        m.guideTitle.text = "Guia TV (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: ver  /  Replay: favorito  /  *: inicio"
    else if m.prefs.locale = "de" then
        m.guidePillLabel.text = "Guide oeffnen"
        m.guideTitle.text = "TV-Guide (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: ansehen  /  Replay: Favorit  /  *: Start"
    else
        m.guidePillLabel.text = "Open guide"
        m.guideTitle.text = "TV Guide (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: watch  /  Replay: favorite  /  *: home"
    end if
end sub

sub startFetch()
    m.focusedTitle.text = m.tr.loading
    m.guideStripNow.text = m.tr.syncing
    m.fetchTask = CreateObject("roSGNode", "FetchTask")
    m.fetchTask.country = m.prefs.region
    m.fetchTask.observeField("channels", "onChannelsLoaded")
    m.fetchTask.observeField("weatherText", "onWeatherLoaded")
    m.fetchTask.control = "RUN"
end sub

sub onWeatherLoaded()
    w = m.fetchTask.weatherText
    if w <> invalid and w <> "" then
        m.weatherLabel.text = w
    else
        m.weatherLabel.text = UCase(m.prefs.region)
    end if
end sub

sub updateClock()
    dt = CreateObject("roDateTime")
    dt.ToLocalTime()
    h = dt.GetHours()
    mi = dt.GetMinutes()
    hs = Str(h).Trim()
    if Len(hs) < 2 then hs = "0" + hs
    ms = Str(mi).Trim()
    if Len(ms) < 2 then ms = "0" + ms
    m.clockLabel.text = hs + ":" + ms
    wdMapFr = { Monday: "LUN.", Tuesday: "MAR.", Wednesday: "MER.", Thursday: "JEU.", Friday: "VEN.", Saturday: "SAM.", Sunday: "DIM." }
    wdMapEs = { Monday: "LUN.", Tuesday: "MAR.", Wednesday: "MIE.", Thursday: "JUE.", Friday: "VIE.", Saturday: "SAB.", Sunday: "DOM." }
    wdMapDe = { Monday: "MO.", Tuesday: "DI.", Wednesday: "MI.", Thursday: "DO.", Friday: "FR.", Saturday: "SA.", Sunday: "SO." }
    wdEn = dt.GetWeekday()
    wdStr = UCase(wdEn.Left(3)) + "."
    if m.prefs.locale = "fr" and wdMapFr.DoesExist(wdEn) then
        wdStr = wdMapFr[wdEn]
    else if m.prefs.locale = "es" and wdMapEs.DoesExist(wdEn) then
        wdStr = wdMapEs[wdEn]
    else if m.prefs.locale = "de" and wdMapDe.DoesExist(wdEn) then
        wdStr = wdMapDe[wdEn]
    end if
    m.dateLabel.text = wdStr + " " + Str(dt.GetDayOfMonth()).Trim() + " " + UCase(dt.AsDateString("short-month-no-weekday").Left(3)) + "."
    if h < 12 then
        m.greetingLabel.text = m.tr.morning
    else if h < 18 then
        m.greetingLabel.text = m.tr.afternoon
    else
        m.greetingLabel.text = m.tr.evening
    end if
end sub

sub onChannelsLoaded()
    channels = m.fetchTask.channels
    if channels = invalid or channels.Count() = 0 then
        err = m.fetchTask.errorMessage
        if err = "" then err = m.tr.noChannels
        m.allChannels = []
        m.homeItems = []
        m.guideRowsData = []
        m.homeDock.content = invalid
        m.guideRows.content = invalid
        m.focusedTitle.text = "free-your-tv"
        m.guideStripNow.text = err
        return
    end if

    m.allChannels = channels
    rebuildViews()
end sub

sub updateNowPlayingStrip(ch as object)
    if ch = invalid then return
    m.focusedTitle.text = ch.title
    m.guideStripNow.text = ch.title + "  /  " + ch.category
end sub

sub rebuildViews()
    rowFavs = []
    rowFeatured = []
    rowNews = []
    rowSports = []
    rowMovies = []
    rowDocs = []
    rowMusic = []
    rowKids = []
    rowAll = []

    idx = 1
    for each ch in m.allChannels
        numStr = Str(idx).Trim()
        if Len(numStr) < 2 then numStr = "0" + numStr
        isFav = isFavoriteId(m.prefs.favorites, ch.id)
        entry = {
            id: ch.id,
            title: ch.title,
            url: ch.url,
            logo: ch.logo,
            category: ch.category,
            num: numStr,
            fav: isFav
        }
        rowAll.Push(entry)
        if isFav then rowFavs.Push(entry)
        if rowFeatured.Count() < 12 then rowFeatured.Push(entry)
        if ch.category = "News" then rowNews.Push(entry)
        if ch.category = "Sports" then rowSports.Push(entry)
        if ch.category = "Movies" then rowMovies.Push(entry)
        if ch.category = "Docs" then rowDocs.Push(entry)
        if ch.category = "Music" then rowMusic.Push(entry)
        if ch.category = "Kids" then rowKids.Push(entry)
        idx = idx + 1
    end for

    m.homeItems = []
    seen = {}
    for each item in rowFavs
        m.homeItems.Push(item)
        seen[LCase(item.id)] = true
    end for
    for each item in rowFeatured
        if not seen.DoesExist(LCase(item.id)) then
            m.homeItems.Push(item)
            seen[LCase(item.id)] = true
        end if
    end for

    homeRoot = CreateObject("roSGNode", "ContentNode")
    addRowNode(homeRoot, "", m.homeItems)
    m.homeDock.content = homeRoot

    m.guideRowsData = []
    guideRoot = CreateObject("roSGNode", "ContentNode")
    if rowFavs.Count() > 0 then addGuideRow(guideRoot, m.tr.rowFavorites, rowFavs)
    addGuideRow(guideRoot, m.tr.rowFeatured + " (" + UCase(m.prefs.region) + ")", rowFeatured)
    if rowNews.Count() > 0 then addGuideRow(guideRoot, m.tr.rowNews, rowNews)
    if rowSports.Count() > 0 then addGuideRow(guideRoot, m.tr.rowSports, rowSports)
    if rowMovies.Count() > 0 then addGuideRow(guideRoot, m.tr.rowMovies, rowMovies)
    if rowDocs.Count() > 0 then addGuideRow(guideRoot, m.tr.rowDocs, rowDocs)
    if rowMusic.Count() > 0 then addGuideRow(guideRoot, m.tr.rowMusic, rowMusic)
    if rowKids.Count() > 0 then addGuideRow(guideRoot, m.tr.rowKids, rowKids)
    addGuideRow(guideRoot, m.tr.rowAll, rowAll)
    m.guideRows.content = guideRoot

    if m.homeItems.Count() > 0 then
        m.focusedChannel = m.homeItems[0]
        updateNowPlayingStrip(m.focusedChannel)
        scheduleMutedPreview()
    end if
end sub

sub addRowNode(root as object, label as string, items as object)
    if items.Count() = 0 then return
    rowNode = root.CreateChild("ContentNode")
    rowNode.title = label
    for each item in items
        node = rowNode.CreateChild("ContentNode")
        node.title = item.title
        node.url = item.url
        node.hdPosterUrl = item.logo
        node.shortDescriptionLine1 = item.num
        node.shortDescriptionLine2 = item.category
        if item.fav then
            node.releaseDate = "fav"
        else
            node.releaseDate = ""
        end if
    end for
end sub

sub addGuideRow(root as object, label as string, items as object)
    if items.Count() = 0 then return
    addRowNode(root, label, items)
    m.guideRowsData.Push(items)
end sub

sub onHomeFocused()
    sel = m.homeDock.rowItemFocused
    if sel = invalid or sel.Count() < 2 then return
    c = sel[1]
    if c < 0 or c >= m.homeItems.Count() then return
    m.focusedChannel = m.homeItems[c]
    updateNowPlayingStrip(m.focusedChannel)
    scheduleMutedPreview()
end sub

sub onHomeSelected()
    ' Guard: never launch a TV channel when focus is on Guide pill or Settings gear
    if not m.homeView.visible or m.homeFocusZone <> "dock" then return
    if m.guideView.visible or m.settingsOverlay.visible then return
    sel = m.homeDock.rowItemSelected
    if sel = invalid or sel.Count() < 2 then return
    c = sel[1]
    if c < 0 or c >= m.homeItems.Count() then return
    m.returnToGuide = false
    playChannel(m.homeItems[c])
end sub

sub onGuideFocused()
    sel = m.guideRows.rowItemFocused
    if sel = invalid or sel.Count() < 2 then return
    r = sel[0]
    c = sel[1]
    if r < 0 or r >= m.guideRowsData.Count() then return
    row = m.guideRowsData[r]
    if c < 0 or c >= row.Count() then return
    m.focusedChannel = row[c]
end sub

sub onGuideSelected()
    if not m.guideView.visible or m.settingsOverlay.visible then return
    sel = m.guideRows.rowItemSelected
    if sel = invalid or sel.Count() < 2 then return
    r = sel[0]
    c = sel[1]
    if r < 0 or r >= m.guideRowsData.Count() then return
    row = m.guideRowsData[r]
    if c < 0 or c >= row.Count() then return
    m.returnToGuide = true
    playChannel(row[c])
end sub

sub playChannel(ch as object)
    stopMutedPreview()
    content = CreateObject("roSGNode", "ContentNode")
    content.url = ch.url
    content.title = ch.title
    content.streamFormat = "hls"
    content.live = true

    m.videoPlayer.content = content
    m.videoPlayer.visible = true
    m.videoPlayer.control = "play"
    m.videoPlayer.setFocus(true)
end sub

sub onVideoStateChanged()
    state = m.videoPlayer.state
    if state = "error" then
        errMsg = ""
        if m.videoPlayer.errorMsg <> invalid then errMsg = LCase(m.videoPlayer.errorMsg)
        m.videoPlayer.control = "stop"
        m.videoPlayer.visible = false
        if Instr(1, errMsg, "403") > 0 or Instr(1, errMsg, "401") > 0 or Instr(1, errMsg, "451") > 0 or Instr(1, errMsg, "drm") > 0 or Instr(1, errMsg, "forbidden") > 0 or Instr(1, errMsg, "denied") > 0 then
            m.guideStripNow.text = m.tr.drmStopped
        else
            m.guideStripNow.text = m.tr.streamError
        end if
        restorePreviousView()
    end if
end sub

sub restorePreviousView()
    if m.returnToGuide and m.guideView.visible then
        m.guideRows.setFocus(true)
    else
        m.guideView.visible = false
        m.homeView.visible = true
        setHomeFocusZone("dock")
    end if
end sub

sub openGuide()
    stopMutedPreview()
    m.homeView.visible = false
    m.guideView.visible = true
    m.guideRows.setFocus(true)
end sub

sub closeGuide()
    m.guideView.visible = false
    m.homeView.visible = true
    setHomeFocusZone("dock")
end sub

sub openSettings()
    stopMutedPreview()
    renderSettingsList()
    m.settingsOverlay.visible = true
    m.settingsList.setFocus(true)
end sub

sub closeSettings()
    m.settingsOverlay.visible = false
    setHomeFocusZone("settings")
end sub

sub renderSettingsList()
    regionLabel = m.prefs.region
    for each rg in m.regions
        if rg.code = m.prefs.region then regionLabel = rg.label + " (" + rg.code + ")"
    end for
    wpName = m.wallpapers[m.prefs.wallpaperIdx].name

    root = CreateObject("roSGNode", "ContentNode")
    addSettingRow(root, m.tr.settingsLang + ":  " + UCase(m.prefs.locale))
    addSettingRow(root, m.tr.settingsRegion + ":  " + regionLabel)
    addSettingRow(root, m.tr.settingsWallpaper + ":  " + wpName)
    addSettingRow(root, m.tr.settingsClose)
    m.settingsList.content = root
end sub

sub addSettingRow(root as object, title as string)
    node = root.CreateChild("ContentNode")
    node.title = title
end sub

sub onSettingSelected()
    idx = m.settingsList.itemSelected
    if idx = 0 then
        cur = 0
        for i = 0 to m.locales.Count() - 1
            if m.locales[i] = m.prefs.locale then cur = i
        end for
        m.prefs.locale = m.locales[(cur + 1) mod m.locales.Count()]
        savePrefs(m.prefs)
        applyStaticLabels()
        updateClock()
        rebuildViews()
        renderSettingsList()
    else if idx = 1 then
        cur = 0
        for i = 0 to m.regions.Count() - 1
            if m.regions[i].code = m.prefs.region then cur = i
        end for
        m.prefs.region = m.regions[(cur + 1) mod m.regions.Count()].code
        savePrefs(m.prefs)
        applyStaticLabels()
        renderSettingsList()
        startFetch()
    else if idx = 2 then
        m.prefs.wallpaperIdx = (m.prefs.wallpaperIdx + 1) mod m.wallpapers.Count()
        savePrefs(m.prefs)
        applyWallpaper()
        renderSettingsList()
    else if idx = 3 then
        closeSettings()
    end if
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false

    if key = "back" then
        if m.videoPlayer.visible then
            m.videoPlayer.control = "stop"
            m.videoPlayer.visible = false
            restorePreviousView()
            return true
        end if
        if m.settingsOverlay.visible then
            closeSettings()
            return true
        end if
        if m.guideView.visible then
            closeGuide()
            return true
        end if
    end if

    if m.videoPlayer.visible or m.settingsOverlay.visible then return false

    ' Star (*) opens / closes TV Guide directly
    if key = "options" then
        if m.guideView.visible then
            closeGuide()
        else
            openGuide()
        end if
        return true
    end if

    ' Replay button toggles Favorite on the focused channel
    if key = "replay" and m.focusedChannel <> invalid then
        m.prefs.favorites = toggleFavoriteId(m.prefs.favorites, m.focusedChannel.id)
        savePrefs(m.prefs)
        rebuildViews()
        if m.guideView.visible then
            m.guideRows.setFocus(true)
        else
            setHomeFocusZone("dock")
        end if
        return true
    end if

    ' 3-stop home navigation: dock <-> guide strip <-> settings gear
    if m.homeView.visible then
        if m.homeFocusZone = "dock" then
            if key = "up" then
                setHomeFocusZone("guide")
                return true
            else if key = "down" then
                openGuide()
                return true
            end if
        else if m.homeFocusZone = "guide" then
            if key = "OK" then
                openGuide()
                return true
            else if key = "up" then
                setHomeFocusZone("settings")
                return true
            else if key = "down" then
                setHomeFocusZone("dock")
                return true
            end if
        else if m.homeFocusZone = "settings" then
            if key = "OK" then
                openSettings()
                return true
            else if key = "down" then
                setHomeFocusZone("guide")
                return true
            end if
        end if
    end if

    return false
end function
