sub init()
    m.prefs = loadPrefs()
    m.tr = getTranslations(m.prefs.locale)
    m.wallpapers = getWallpaperList()
    m.regions = getRegionList()
    m.locales = ["fr", "en", "es", "de"]

    m.wallpaper = m.top.findNode("wallpaper")
    m.clockLabel = m.top.findNode("clock")
    m.greetingLabel = m.top.findNode("greeting")
    m.weatherLabel = m.top.findNode("weather")
    m.metaLabel = m.top.findNode("meta")
    m.hintLabel = m.top.findNode("hint")
    m.focusedTitle = m.top.findNode("focusedTitle")
    m.focusedMeta = m.top.findNode("focusedMeta")
    m.channelRows = m.top.findNode("channelRows")
    m.settingsOverlay = m.top.findNode("settingsOverlay")
    m.settingsTitle = m.top.findNode("settingsTitle")
    m.settingsList = m.top.findNode("settingsList")
    m.settingsFooter = m.top.findNode("settingsFooter")
    m.videoPlayer = m.top.findNode("videoPlayer")

    m.allChannels = []
    m.rowsData = []
    m.focusedChannel = invalid

    applyWallpaper()
    applyStaticLabels()
    updateClock()

    m.clockTimer = CreateObject("roSGNode", "Timer")
    m.clockTimer.duration = 30
    m.clockTimer.repeat = true
    m.clockTimer.observeField("fire", "updateClock")
    m.clockTimer.control = "start"

    m.channelRows.observeField("rowItemFocused", "onItemFocused")
    m.channelRows.observeField("rowItemSelected", "onItemSelected")
    m.settingsList.observeField("itemSelected", "onSettingSelected")
    m.videoPlayer.observeField("state", "onVideoStateChanged")
    m.channelRows.setFocus(true)

    startFetch()
end sub

sub applyWallpaper()
    idx = m.prefs.wallpaperIdx
    if idx < 0 or idx >= m.wallpapers.Count() then idx = 0
    m.prefs.wallpaperIdx = idx
    m.wallpaper.uri = m.wallpapers[idx].url
end sub

sub applyStaticLabels()
    m.tr = getTranslations(m.prefs.locale)
    m.hintLabel.text = m.tr.optionsHint + "  /  " + m.tr.favHint
    m.settingsTitle.text = m.tr.settingsTitle
    m.settingsFooter.text = "OK: change  /  " + m.tr.settingsClose
end sub

sub startFetch()
    m.focusedTitle.text = m.tr.loading
    m.focusedMeta.text = m.tr.syncing
    m.metaLabel.text = UCase(m.prefs.region) + "  /  " + UCase(m.prefs.locale) + "  /  v1.0.1"

    m.fetchTask = CreateObject("roSGNode", "FetchTask")
    m.fetchTask.country = m.prefs.region
    m.fetchTask.observeField("channels", "onChannelsLoaded")
    m.fetchTask.observeField("weatherText", "onWeatherLoaded")
    m.fetchTask.control = "RUN"
end sub

sub onWeatherLoaded()
    w = m.fetchTask.weatherText
    if w <> invalid and w <> "" then
        m.weatherLabel.text = UCase(m.prefs.region) + "  /  " + w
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
    if h < 12 then
        m.greetingLabel.text = m.tr.morning + "  /  FREE-YOUR-TV"
    else if h < 18 then
        m.greetingLabel.text = m.tr.afternoon + "  /  FREE-YOUR-TV"
    else
        m.greetingLabel.text = m.tr.evening + "  /  FREE-YOUR-TV"
    end if
end sub

sub onChannelsLoaded()
    channels = m.fetchTask.channels
    if channels = invalid or channels.Count() = 0 then
        err = m.fetchTask.errorMessage
        if err = "" then err = m.tr.noChannels
        m.allChannels = []
        m.rowsData = []
        m.channelRows.content = invalid
        m.focusedTitle.text = "free-your-tv"
        m.focusedMeta.text = err
        return
    end if

    m.allChannels = channels
    rebuildRows()
end sub

sub rebuildRows()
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

    m.rowsData = []
    root = CreateObject("roSGNode", "ContentNode")
    if rowFavs.Count() > 0 then addRow(root, m.tr.rowFavorites, rowFavs)
    addRow(root, m.tr.rowFeatured + " (" + UCase(m.prefs.region) + ")", rowFeatured)
    if rowNews.Count() > 0 then addRow(root, m.tr.rowNews, rowNews)
    if rowSports.Count() > 0 then addRow(root, m.tr.rowSports, rowSports)
    if rowMovies.Count() > 0 then addRow(root, m.tr.rowMovies, rowMovies)
    if rowDocs.Count() > 0 then addRow(root, m.tr.rowDocs, rowDocs)
    if rowMusic.Count() > 0 then addRow(root, m.tr.rowMusic, rowMusic)
    if rowKids.Count() > 0 then addRow(root, m.tr.rowKids, rowKids)
    addRow(root, m.tr.rowAll, rowAll)

    m.channelRows.content = root
    m.metaLabel.text = UCase(m.prefs.region) + "  /  " + Str(m.allChannels.Count()).Trim() + " " + m.tr.channelsUnit + "  /  v1.0.1"
    if rowFeatured.Count() > 0 then
        m.focusedChannel = rowFeatured[0]
        m.focusedTitle.text = rowFeatured[0].title
        m.focusedMeta.text = m.tr.live + "  /  " + rowFeatured[0].category + "  /  " + m.tr.okToWatch
    end if
end sub

sub addRow(root as object, label as string, items as object)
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
    m.rowsData.Push(items)
end sub

sub onItemFocused()
    sel = m.channelRows.rowItemFocused
    if sel = invalid or sel.Count() < 2 then return
    r = sel[0]
    c = sel[1]
    if r < 0 or r >= m.rowsData.Count() then return
    row = m.rowsData[r]
    if c < 0 or c >= row.Count() then return
    ch = row[c]
    m.focusedChannel = ch
    m.focusedTitle.text = ch.title
    m.focusedMeta.text = m.tr.live + "  /  " + ch.category + "  /  " + m.tr.okToWatch
end sub

sub onItemSelected()
    sel = m.channelRows.rowItemSelected
    if sel = invalid or sel.Count() < 2 then return
    r = sel[0]
    c = sel[1]
    if r < 0 or r >= m.rowsData.Count() then return
    row = m.rowsData[r]
    if c < 0 or c >= row.Count() then return
    ch = row[c]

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
            m.focusedMeta.text = m.tr.drmStopped
        else
            m.focusedMeta.text = m.tr.streamError
        end if
        m.channelRows.setFocus(true)
    end if
end sub

sub openSettings()
    renderSettingsList()
    m.settingsOverlay.visible = true
    m.settingsList.setFocus(true)
end sub

sub closeSettings()
    m.settingsOverlay.visible = false
    m.channelRows.setFocus(true)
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
        ' Cycle language: fr -> en -> es -> de
        cur = 0
        for i = 0 to m.locales.Count() - 1
            if m.locales[i] = m.prefs.locale then cur = i
        end for
        m.prefs.locale = m.locales[(cur + 1) mod m.locales.Count()]
        savePrefs(m.prefs)
        applyStaticLabels()
        updateClock()
        rebuildRows()
        renderSettingsList()
    else if idx = 1 then
        ' Cycle region across all 10 priority countries
        cur = 0
        for i = 0 to m.regions.Count() - 1
            if m.regions[i].code = m.prefs.region then cur = i
        end for
        m.prefs.region = m.regions[(cur + 1) mod m.regions.Count()].code
        savePrefs(m.prefs)
        renderSettingsList()
        startFetch()
    else if idx = 2 then
        ' Cycle CC0 wallpaper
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
            m.channelRows.setFocus(true)
            return true
        end if
        if m.settingsOverlay.visible then
            closeSettings()
            return true
        end if
    end if

    if key = "options" and not m.videoPlayer.visible then
        if m.settingsOverlay.visible then
            closeSettings()
        else
            openSettings()
        end if
        return true
    end if

    if key = "replay" and not m.videoPlayer.visible and not m.settingsOverlay.visible and m.focusedChannel <> invalid then
        m.prefs.favorites = toggleFavoriteId(m.prefs.favorites, m.focusedChannel.id)
        savePrefs(m.prefs)
        rebuildRows()
        return true
    end if

    return false
end function
