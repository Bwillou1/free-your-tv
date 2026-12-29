sub init()
    m.prefs = loadPrefs()
    m.tr = getTranslations(m.prefs.locale)
    m.wallpapers = getWallpaperList()
    m.regions = getRegionList()
    m.locales = ["fr", "en", "es", "de"]

    m.wallpaper = m.top.findNode("wallpaper")
    m.homeView = m.top.findNode("homeView")
    m.guideView = m.top.findNode("guideView")
    m.settingsOverlay = m.top.findNode("settingsOverlay")
    m.videoPlayer = m.top.findNode("videoPlayer")

    m.clockLabel = m.top.findNode("clock")
    m.greetingLabel = m.top.findNode("greeting")
    m.weatherLabel = m.top.findNode("weather")
    m.settingsBtnBorder = m.top.findNode("settingsBtnBorder")
    m.settingsBtnBg = m.top.findNode("settingsBtnBg")
    m.settingsBtnLabel = m.top.findNode("settingsBtnLabel")
    m.focusedTitle = m.top.findNode("focusedTitle")
    m.focusedMeta = m.top.findNode("focusedMeta")
    m.guidePillLabel = m.top.findNode("guidePillLabel")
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
    m.topBtnFocused = false
    m.returnToGuide = false

    applyWallpaper()
    applyStaticLabels()
    updateClock()

    m.clockTimer = CreateObject("roSGNode", "Timer")
    m.clockTimer.duration = 30
    m.clockTimer.repeat = true
    m.clockTimer.observeField("fire", "updateClock")
    m.clockTimer.control = "start"

    m.homeDock.observeField("rowItemFocused", "onHomeFocused")
    m.homeDock.observeField("rowItemSelected", "onHomeSelected")
    m.guideRows.observeField("rowItemFocused", "onGuideFocused")
    m.guideRows.observeField("rowItemSelected", "onGuideSelected")
    m.settingsList.observeField("itemSelected", "onSettingSelected")
    m.videoPlayer.observeField("state", "onVideoStateChanged")
    m.homeDock.setFocus(true)

    startFetch()
end sub

sub setTopButtonFocus(active as boolean)
    m.topBtnFocused = active
    if active then
        m.settingsBtnBorder.color = "0xFFFFFFFF"
        m.settingsBtnBg.color = "0xFFFFFFFF"
        m.settingsBtnLabel.color = "0x09090BFF"
        m.top.setFocus(true)
    else
        m.settingsBtnBorder.color = "0xFFFFFF30"
        m.settingsBtnBg.color = "0x09090BA8"
        m.settingsBtnLabel.color = "0xF4F4F5FF"
    end if
end sub

sub applyWallpaper()
    idx = m.prefs.wallpaperIdx
    if idx < 0 or idx >= m.wallpapers.Count() then idx = 0
    m.prefs.wallpaperIdx = idx
    m.wallpaper.uri = m.wallpapers[idx].url
end sub

sub applyStaticLabels()
    m.tr = getTranslations(m.prefs.locale)
    m.settingsBtnLabel.text = m.tr.settingsTitle
    m.settingsTitle.text = m.tr.settingsTitle
    m.settingsFooter.text = "OK: change  /  " + m.tr.settingsClose
    if m.prefs.locale = "fr" then
        m.guidePillLabel.text = "Ouvrir le guide"
        m.guideTitle.text = "Guide TV (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: lire  /  *: favori  /  Back: accueil"
    else if m.prefs.locale = "es" then
        m.guidePillLabel.text = "Abrir guia"
        m.guideTitle.text = "Guia TV (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: ver  /  *: favorito  /  Back: inicio"
    else if m.prefs.locale = "de" then
        m.guidePillLabel.text = "Guide oeffnen"
        m.guideTitle.text = "TV-Guide (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: ansehen  /  *: Favorit  /  Back: Start"
    else
        m.guidePillLabel.text = "Open guide"
        m.guideTitle.text = "TV Guide (" + UCase(m.prefs.region) + ")"
        m.guideHint.text = "OK: watch  /  *: favorite  /  Back: home"
    end if
end sub

sub startFetch()
    m.focusedTitle.text = m.tr.loading
    m.focusedMeta.text = m.tr.syncing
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
        m.focusedMeta.text = err
        return
    end if

    m.allChannels = channels
    rebuildViews()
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

    ' Home single floating dock (favorites first, then featured)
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

    ' Full-screen Guide rows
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
        m.focusedTitle.text = m.homeItems[0].title
        m.focusedMeta.text = m.tr.live + "  /  " + m.homeItems[0].category + "  /  *: " + m.tr.rowFavorites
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
    ch = m.homeItems[c]
    m.focusedChannel = ch
    m.focusedTitle.text = ch.title
    m.focusedMeta.text = m.tr.live + "  /  " + ch.category + "  /  *: " + m.tr.rowFavorites
end sub

sub onHomeSelected()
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
        restorePreviousView()
    end if
end sub

sub restorePreviousView()
    if m.returnToGuide and m.guideView.visible then
        m.guideRows.setFocus(true)
    else
        m.guideView.visible = false
        m.homeView.visible = true
        setTopButtonFocus(false)
        m.homeDock.setFocus(true)
    end if
end sub

sub openGuide()
    setTopButtonFocus(false)
    m.homeView.visible = false
    m.guideView.visible = true
    m.guideRows.setFocus(true)
end sub

sub closeGuide()
    m.guideView.visible = false
    m.homeView.visible = true
    m.homeDock.setFocus(true)
end sub

sub openSettings()
    renderSettingsList()
    m.settingsOverlay.visible = true
    m.settingsList.setFocus(true)
end sub

sub closeSettings()
    m.settingsOverlay.visible = false
    if m.guideView.visible then
        m.guideRows.setFocus(true)
    else
        setTopButtonFocus(true)
    end if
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

    ' Star (*) button toggles Favorite on the focused channel (native Roku convention)
    if key = "options" and m.focusedChannel <> invalid then
        m.prefs.favorites = toggleFavoriteId(m.prefs.favorites, m.focusedChannel.id)
        savePrefs(m.prefs)
        rebuildViews()
        if m.guideView.visible then
            m.guideRows.setFocus(true)
        else
            m.homeDock.setFocus(true)
        end if
        return true
    end if

    ' Home navigation: Up -> Settings button, Down -> full-screen TV Guide
    if m.homeView.visible then
        if m.topBtnFocused then
            if key = "OK" then
                openSettings()
                return true
            else if key = "down" then
                setTopButtonFocus(false)
                m.homeDock.setFocus(true)
                return true
            end if
        else
            if key = "up" then
                setTopButtonFocus(true)
                return true
            else if key = "down" then
                openGuide()
                return true
            end if
        end if
    end if

    return false
end function
