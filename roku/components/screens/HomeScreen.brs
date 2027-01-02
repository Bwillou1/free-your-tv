'  ============================================================
'  HomeScreen.brs - TV home screen.
'  1:1 clone of the deployed app home: wallpaper, header
'  (greeting/clock/date/weather), guide strip, focused title,
'  and the rounded frosted dock of channel + shortcut tiles.
'  ============================================================

sub init()
    m.wallpaper = m.top.findNode("wallpaper")
    m.wallpaperCaption = m.top.findNode("wallpaperCaption")
    m.greeting = m.top.findNode("greeting")
    m.clock = m.top.findNode("clock")
    m.date = m.top.findNode("date")
    m.weather = m.top.findNode("weather")
    m.weatherDivider = m.top.findNode("weatherDivider")
    m.gear = m.top.findNode("gear")
    m.guideStrip = m.top.findNode("guideStrip")
    m.focusedTitle = m.top.findNode("focusedTitle")
    m.dock = m.top.findNode("dock")
    m.statePanel = m.top.findNode("statePanel")
    m.stateText = m.top.findNode("stateText")
    m.nonAffiliation = m.top.findNode("nonAffiliation")
    m.guideOverlay = m.top.findNode("guideOverlay")
    m.guideOverlayTitle = m.top.findNode("guideOverlayTitle")
    m.guideList = m.top.findNode("guideList")
    m.guideOverlayHint = m.top.findNode("guideOverlayHint")
    m.guideList.observeField("itemSelected", "onGuideChannelSelected")

    m.wallpapers = getWallpaperList()
    m.regions = getRegionList()
    m.allChannels = []
    m.homeItems = []
    m.shortcuts = []
    m.focusedIndex = 0
    m.dockWindowStart = 0
    m.dockWindowSize = 24
    m.dockWindowStep = 12
    m.dockWindowChanging = false
    m.homeFocusZone = "dock"
    m.fetchTask = invalid
    m.epgTask = invalid
    m.epgChannelId = ""
    m.timersPaused = false

    ' If prefs were already set before init (rare), apply now.
    if m.top.prefs <> invalid then
        onPrefsReady()
    end if

    ' Clock timer (30s) - mirrors main.ts clock interval.
    m.clockTimer = CreateObject("roSGNode", "Timer")
    m.clockTimer.duration = 30
    m.clockTimer.repeat = true
    m.clockTimer.observeField("fire", "updateClock")
    m.clockTimer.control = "start"

    ' Automatic wallpaper rotation timer (controlled by wallpaperIntervalMin).
    m.wallpaperTimer = CreateObject("roSGNode", "Timer")
    m.wallpaperTimer.duration = 300
    m.wallpaperTimer.repeat = true
    m.wallpaperTimer.observeField("fire", "onWallpaperRotateTick")

    ' Automatic remote security/blocklist sync timer (default: 3 min = 180s).
    m.securitySyncTimer = CreateObject("roSGNode", "Timer")
    m.securitySyncTimer.duration = 180
    m.securitySyncTimer.repeat = true
    m.securitySyncTimer.observeField("fire", "onSecuritySyncTick")
    m.securitySyncTimer.control = "start"

    m.gear.observeField("loadStatus", "onGearStatus")
    m.dock.observeField("rowItemFocused", "onDockFocused")
    m.dock.observeField("rowItemSelected", "onDockSelected")
    m.guideStrip.observeField("focused", "onGuideFocused")

    setHomeFocusZone("dock")
end sub

' D3: suspend home timers while PlayerScene is active; resync once on return.
sub setTimersPaused(paused as Boolean)
    m.timersPaused = paused
    if paused then
        m.clockTimer.control = "stop"
        m.securitySyncTimer.control = "stop"
        m.wallpaperTimer.control = "stop"
        if m.syncFetchTask <> invalid then
            m.syncFetchTask.control = "stop"
            m.syncFetchTask = invalid
        end if
        if m.epgTask <> invalid then
            m.epgTask.control = "stop"
            m.epgTask = invalid
        end if
    else
        m.clockTimer.control = "start"
        m.securitySyncTimer.control = "start"
        applyWallpaper()
        ' Only resync once after returning from the player.
        onSecuritySyncTick()
        updateFocusedTitle()
    end if
end sub

' Called by MainScene once prefs are available.
sub onPrefsReady()
    m.prefs = m.top.prefs
    if m.prefs = invalid then
        m.prefs = { locale: "fr", region: "CA", wallpaperIdx: 0, favorites: [] }
    end if
    if m.prefs.locale <> invalid and m.prefs.locale <> "" then
        setLocale(m.prefs.locale)
    end if
    applyWallpaper()
    updateHeader()
    startFetch()
end sub

sub applyWallpaper()
    if m.top.prefs <> invalid then
        m.prefs = m.top.prefs
    end if
    idx = m.prefs.wallpaperIdx
    if idx < 0 or idx >= m.wallpapers.Count() then
        idx = 0
    end if
    m.prefs.wallpaperIdx = idx
    ' Release the previous wallpaper texture before loading the next one.
    m.wallpaper.uri = ""
    m.wallpaper.uri = m.wallpapers[idx].url
    m.wallpaperCaption.text = m.wallpapers[idx].caption

    ' Update auto-rotation timer based on persisted wallpaperIntervalMin.
    intervalMin = 0
    if m.prefs.wallpaperIntervalMin <> invalid then
        intervalMin = m.prefs.wallpaperIntervalMin
    end if
    m.wallpaperTimer.control = "stop"
    if intervalMin > 0 then
        m.wallpaperTimer.duration = intervalMin * 60
        m.wallpaperTimer.control = "start"
    end if
end sub

sub onWallpaperRotateTick()
    if m.timersPaused then return
    if m.prefs = invalid or m.wallpapers = invalid or m.wallpapers.Count() = 0 then
        return
    end if
    m.prefs.wallpaperIdx = (m.prefs.wallpaperIdx + 1) mod m.wallpapers.Count()
    savePrefs(m.prefs)
    m.wallpaper.uri = ""
    m.wallpaper.uri = m.wallpapers[m.prefs.wallpaperIdx].url
    m.wallpaperCaption.text = m.wallpapers[m.prefs.wallpaperIdx].caption
end sub

sub updateHeader()
    loc = getLocale()
    ' Greeting
    dt = CreateObject("roDateTime")
    dt.ToLocalTime()
    h = dt.GetHours()
    if h < 12 then
        m.greeting.text = t("greeting.morning")
    else if h < 18 then
        m.greeting.text = t("greeting.afternoon")
    else
        m.greeting.text = t("greeting.evening")
    end if
    updateClock()
    m.guideStrip.callFunc("setGuideLocale", loc)
    m.nonAffiliation.text = ""
end sub

sub updateClock()
    dt = CreateObject("roDateTime")
    dt.ToLocalTime()
    h = dt.GetHours()
    mi = dt.GetMinutes()
    hs = toStr(h).Trim()
    if Len(hs) < 2 then
        hs = "0" + hs
    end if
    ms = toStr(mi).Trim()
    if Len(ms) < 2 then
        ms = "0" + ms
    end if
    m.clock.text = hs + ":" + ms

    ' Weekday / date per locale (mirrors Header.ts formatDate).
    loc = getLocale()
    wd = dt.GetWeekday()
    wdStr = ""
    wdMapFr = { Monday: "LUN.", Tuesday: "MAR.", Wednesday: "MER.", Thursday: "JEU.", Friday: "VEN.", Saturday: "SAM.", Sunday: "DIM." }
    wdMapEs = { Monday: "LUN.", Tuesday: "MAR.", Wednesday: "MIE.", Thursday: "JUE.", Friday: "VIE.", Saturday: "SAB.", Sunday: "DOM." }
    wdMapDe = { Monday: "MO.", Tuesday: "DI.", Wednesday: "MI.", Thursday: "DO.", Friday: "FR.", Saturday: "SA.", Sunday: "SO." }
    if loc = "fr" and wdMapFr.DoesExist(wd) then
        wdStr = wdMapFr[wd]
    else if loc = "es" and wdMapEs.DoesExist(wd) then
        wdStr = wdMapEs[wd]
    else if loc = "de" and wdMapDe.DoesExist(wd) then
        wdStr = wdMapDe[wd]
    else
        wdStr = UCase(Left(wd, 3)) + "."
    end if
    monthStr = dt.AsDateString("short-month-no-weekday")
    monthAbbr = UCase(Left(monthStr, 3)) + "."
    m.date.text = wdStr + " " + toStr(dt.GetDayOfMonth()).Trim() + " " + monthAbbr
end sub

sub onGearStatus()
    ' No-op; gear is a Poster.
end sub

sub setHomeFocusZone(zone as string)
    m.homeFocusZone = zone
    if zone = "settings" then
        m.gear.uri = "pkg:/images/gear_focus.png"
        m.guideStrip.focused = false
        m.dock.setFocus(false)
        m.top.setFocus(true)
    else if zone = "guide" then
        m.gear.uri = "pkg:/images/gear_btn.png"
        m.guideStrip.focused = true
        m.dock.setFocus(false)
        m.top.setFocus(true)
    else
        m.gear.uri = "pkg:/images/gear_btn.png"
        m.guideStrip.focused = false
        m.dock.setFocus(true)
    end if
end sub

sub onSecuritySyncTick()
    if m.timersPaused then return
    if m.prefs = invalid then
        return
    end if
    ' Background silent re-fetch of remote config.json + blocklist.json.
    if m.syncFetchTask <> invalid then
        m.syncFetchTask.control = "stop"
    end if
    m.syncFetchTask = CreateObject("roSGNode", "FetchTask")
    m.syncFetchTask.country = m.prefs.region
    m.syncFetchTask.observeField("channels", "onSyncChannelsLoaded")
    m.syncFetchTask.observeField("status", "onSyncStatusLoaded")
    m.syncFetchTask.observeField("syncIntervalMinutes", "onSyncIntervalUpdated")
    m.syncFetchTask.control = "RUN"
end sub

sub onSyncIntervalUpdated()
    if m.syncFetchTask = invalid then
        return
    end if
    mins = m.syncFetchTask.syncIntervalMinutes
    if mins >= 2 and mins <= 10 then
        newDur = mins * 60
        if m.securitySyncTimer.duration <> newDur then
            m.securitySyncTimer.control = "stop"
            m.securitySyncTimer.duration = newDur
            m.securitySyncTimer.control = "start"
        end if
    end if
end sub

sub onSyncStatusLoaded()
    if m.syncFetchTask = invalid then
        return
    end if
    if m.syncFetchTask.status = "error" and m.syncFetchTask.gateBlocked = true then
        ' Remote kill-switch or blocklist gate closed: clear dock immediately.
        m.allChannels = []
        m.top.allChannels = []
        m.homeItems = []
        m.dockWindowStart = 0
        m.dock.content = invalid
        m.statePanel.visible = true
        msg = m.syncFetchTask.errorMessage
        if msg = "" then
            msg = t("channels.error")
        end if
        m.stateText.text = msg
    end if
end sub

sub onSyncChannelsLoaded()
    if m.syncFetchTask = invalid then
        return
    end if
    if m.syncFetchTask.status <> "ready" then
        return
    end if
    chs = m.syncFetchTask.channels
    if chs <> invalid and chs.Count() > 0 then
        m.allChannels = chs
        m.top.allChannels = chs
        rebuildDock()
    end if
end sub

sub startFetch()
    m.focusedTitle.text = t("channels.loading")
    m.statePanel.visible = true
    m.stateText.text = t("channels.loading")
    m.fetchTask = CreateObject("roSGNode", "FetchTask")
    m.fetchTask.country = m.prefs.region
    m.fetchTask.observeField("channels", "onChannelsLoaded")
    m.fetchTask.observeField("status", "onStatusLoaded")
    m.fetchTask.observeField("weatherText", "onWeatherLoaded")
    m.fetchTask.observeField("syncIntervalMinutes", "onMainSyncIntervalUpdated")
    m.fetchTask.control = "RUN"
end sub

sub onMainSyncIntervalUpdated()
    if m.fetchTask = invalid then
        return
    end if
    mins = m.fetchTask.syncIntervalMinutes
    if mins >= 2 and mins <= 10 then
        newDur = mins * 60
        if m.securitySyncTimer.duration <> newDur then
            m.securitySyncTimer.control = "stop"
            m.securitySyncTimer.duration = newDur
            m.securitySyncTimer.control = "start"
        end if
    end if
end sub

sub onWeatherLoaded()
    w = m.fetchTask.weatherText
    if w <> invalid and w <> "" then
        m.weather.text = w
        m.weatherDivider.visible = true
    else
        m.weather.text = UCase(m.prefs.region)
        m.weatherDivider.visible = true
    end if
end sub

sub onStatusLoaded()
    status = m.fetchTask.status
    if status = "loading" then
        m.statePanel.visible = true
        m.stateText.text = t("channels.loading")
    else if status = "verifying" then
        m.statePanel.visible = true
        m.stateText.text = t("channels.verifying")
    else
        m.statePanel.visible = false
    end if
end sub

sub onChannelsLoaded()
    channels = m.fetchTask.channels
    if channels = invalid or channels.Count() = 0 then
        if m.fetchTask.status = "verifying" then
            return
        end if
        err = m.fetchTask.errorMessage
        if err = "" then
            err = t("channels.empty")
        end if
        m.allChannels = []
        m.homeItems = []
        m.dockWindowStart = 0
        m.dock.content = invalid
        m.focusedTitle.text = "free-your-tv"
        m.statePanel.visible = true
        m.stateText.text = err
        return
    end if

    m.allChannels = channels
    m.top.allChannels = channels
    m.shortcuts = getWebTvShortcuts(m.prefs.region)
    rebuildDock()
end sub

sub rebuildDock()
    ' Build dock items: favorites first, then the rest (mirrors main.ts dock).
    rowFavs = []
    rowRest = []
    idx = 1
    for each ch in m.allChannels
        numStr = toStr(idx).Trim()
        if Len(numStr) < 2 then
            numStr = "0" + numStr
        end if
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
        if isFav then
            rowFavs.Push(entry)
        else
            rowRest.Push(entry)
        end if
        idx = idx + 1
    end for

    m.homeItems = []
    for each item in rowFavs
        m.homeItems.Push({ kind: "channel", data: item })
    end for
    for each item in rowRest
        m.homeItems.Push({ kind: "channel", data: item })
    end for
    for each sc in m.shortcuts
        m.homeItems.Push({ kind: "web", data: sc })
    end for

    m.dockWindowStart = 0
    m.focusedIndex = 0
    buildDockWindow(0)

    if m.homeItems.Count() > 0 then
        updateFocusedTitle()
    end if
end sub

sub buildDockWindow(start as integer)
    count = m.homeItems.Count()
    if count = 0 then
        m.dockWindowStart = 0
        m.dock.content = invalid
        return
    end if

    ' Keep the complete model in m.homeItems, but only create ContentNodes for
    ' a bounded window. RowList creates item components on demand for visible
    ' items; this window additionally bounds the content tree on low-end TVs.
    windowSize = m.dockWindowSize
    if windowSize > count then windowSize = count end if
    maxStart = count - windowSize
    if maxStart < 0 then maxStart = 0 end if
    if start < 0 then start = 0 end if
    if start > maxStart then start = maxStart end if
    m.dockWindowStart = start
    endIndex = start + windowSize
    if endIndex > count then endIndex = count end if

    ' RowList requires a row ContentNode for each row; putting items directly
    ' under root renders empty rows with no visible tiles.
    root = CreateObject("roSGNode", "ContentNode")
    row = root.CreateChild("ContentNode")
    for i = start to endIndex - 1
        item = m.homeItems[i]
        node = row.CreateChild("ContentNode")
        if item.kind = "channel" then
            node.title = item.data.title
            node.url = item.data.url
            node.hdPosterUrl = item.data.logo
            node.shortDescriptionLine1 = item.data.num
            node.shortDescriptionLine2 = item.data.category
            if item.data.fav then
                node.releaseDate = "fav"
            else
                node.releaseDate = ""
            end if
        else
            node.title = item.data.name
            node.addFields({
                brandColor: item.data.brandColor,
                textColor: item.data.textColor,
                webUrl: item.data.webUrl
            })
        end if
    end for
    m.dock.content = root
end sub

sub updateDockWindowForFocus(globalIndex as integer)
    count = m.homeItems.Count()
    if count = 0 then return
    start = m.dockWindowStart
    windowSize = m.dockWindowSize
    if windowSize > count then windowSize = count end if
    maxStart = count - windowSize
    if maxStart < 0 then maxStart = 0 end if
    newStart = start
    edge = 2

    ' Shift by half a window only near an edge. jumpToRowItem restores the
    ' same logical channel after replacing the content tree.
    if globalIndex < start + edge and start > 0 then
        newStart = start - m.dockWindowStep
        if newStart < 0 then newStart = 0 end if
    else if globalIndex >= start + windowSize - edge and start + windowSize < count then
        newStart = start + m.dockWindowStep
        if newStart > maxStart then newStart = maxStart end if
    end if
    if newStart <> start then
        m.dockWindowChanging = true
        buildDockWindow(newStart)
        m.dock.jumpToRowItem = [0, globalIndex - newStart]
        m.dockWindowChanging = false
    end if
end sub

sub updateFocusedTitle()
    if m.focusedIndex < 0 or m.focusedIndex >= m.homeItems.Count() then
        m.focusedTitle.text = "free-your-tv"
        return
    end if
    item = m.homeItems[m.focusedIndex]
    if item.kind = "channel" then
        m.focusedTitle.text = item.data.title
    else
        m.focusedTitle.text = item.data.name
    end if
    requestEpg(item)
end sub

sub onDockFocused()
    if m.dockWindowChanging then return
    sel = m.dock.rowItemFocused
    if sel = invalid or sel.Count() < 2 then
        return
    end if
    c = sel[1]
    globalIndex = m.dockWindowStart + c
    if c < 0 or globalIndex < 0 or globalIndex >= m.homeItems.Count() then
        return
    end if
    m.focusedIndex = globalIndex
    updateDockWindowForFocus(globalIndex)
    updateFocusedTitle()
end sub

sub onDockSelected()
    if m.homeFocusZone <> "dock" or m.dockWindowChanging then
        return
    end if
    sel = m.dock.rowItemSelected
    if sel = invalid or sel.Count() < 2 then
        return
    end if
    c = sel[1]
    globalIndex = m.dockWindowStart + c
    if c < 0 or globalIndex < 0 or globalIndex >= m.homeItems.Count() then
        return
    end if
    item = m.homeItems[globalIndex]
    if item.kind = "channel" then
        ' Request playback via an observed field (reset first so re-selecting same channel always fires).
        m.top.playChannel = invalid
        m.top.playChannel = item.data
    else
        ' Web/TV shortcut: request the parent to open the URL.
        m.top.openShortcut = item.data
    end if
end sub

sub onGuideFocused()
    ' Focus on the guide strip updates the zone but does not launch.
end sub

sub requestEpg(item as object)
    if item.kind <> "channel" then
        m.guideStrip.nowTitle = ""
        m.guideStrip.nextTitle = ""
        m.guideStrip.nextTime = ""
        m.guideStrip.callFunc("applyData")
        return
    end if
    chId = item.data.id
    if chId = m.epgChannelId then
        return
    end if
    m.epgChannelId = chId
    m.guideStrip.nowTitle = item.data.title
    m.guideStrip.nextTitle = ""
    m.guideStrip.nextTime = ""
    m.guideStrip.callFunc("applyData")
    ' Fetch live XMLTV programme info for the focused channel once channels are ready.
    if m.homeItems = invalid or m.homeItems.Count() = 0 then
        return
    end if
    if m.epgTask <> invalid then
        m.epgTask.control = "stop"
    end if
    m.epgTask = CreateObject("roSGNode", "EpgTask")
    m.epgTask.country = m.prefs.region
    m.epgTask.channelId = chId
    m.epgTask.observeField("nowTitle", "onEpgNow")
    m.epgTask.observeField("nextTitle", "onEpgNext")
    m.epgTask.observeField("nextTime", "onEpgNextTime")
    m.epgTask.observeField("status", "onEpgStatus")
    m.epgTask.control = "RUN"
end sub

sub onEpgStatus()
    if m.epgTask = invalid then return
    if m.epgTask.status = "error" then
        ' Keep the channel's fallback title, but never display a partial next
        ' programme from an oversized or invalid XMLTV response.
        m.guideStrip.nextTitle = ""
        m.guideStrip.nextTime = ""
        m.guideStrip.callFunc("applyData")
    end if
end sub

sub onEpgNow()
    if m.epgTask.nowTitle <> "" then
        m.guideStrip.nowTitle = m.epgTask.nowTitle
    end if
    m.guideStrip.callFunc("applyData")
end sub

sub onEpgNext()
    m.guideStrip.nextTitle = m.epgTask.nextTitle
    m.guideStrip.callFunc("applyData")
end sub

sub onEpgNextTime()
    m.guideStrip.nextTime = m.epgTask.nextTime
    m.guideStrip.callFunc("applyData")
end sub

sub openGuideOverlay()
    if m.allChannels = invalid or m.allChannels.Count() = 0 then
        return
    end if
    m.guideOverlayTitle.text = t("epg.title")
    loc = getLocale()
    if loc = "fr" then
        m.guideOverlayHint.text = "OK : regarder  /  Retour : fermer"
    else if loc = "es" then
        m.guideOverlayHint.text = "OK: ver  /  Atrás: cerrar"
    else if loc = "de" then
        m.guideOverlayHint.text = "OK: ansehen  /  Zurück: schließen"
    else
        m.guideOverlayHint.text = "OK: watch  /  Back: close"
    end if
    root = CreateObject("roSGNode", "ContentNode")
    for each ch in m.allChannels
        node = root.CreateChild("ContentNode")
        cat = ""
        if ch.category <> invalid and ch.category <> "" then
            cat = "  (" + ch.category + ")"
        end if
        node.title = ch.title + cat
    end for
    m.guideList.content = root
    m.guideOverlay.visible = true
    m.guideList.setFocus(true)
end sub

sub closeGuideOverlay()
    m.guideOverlay.visible = false
    setHomeFocusZone("guide")
end sub

sub onGuideChannelSelected()
    idx = m.guideList.itemSelected
    if idx >= 0 and idx < m.allChannels.Count() then
        ch = m.allChannels[idx]
        m.guideOverlay.visible = false
        setHomeFocusZone("dock")
        m.top.playChannel = ch
    end if
end sub

function handleKey(key as string, press as boolean) as boolean
    return onKeyEvent(key, press)
end function

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then
        return false
    end if

    if m.guideOverlay.visible then
        if key = "back" then
            closeGuideOverlay()
            return true
        end if
        return false
    end if

    ' Star (*) button on the Roku remote opens Settings directly.
    if key = "options" then
        m.top.openSettings = false
        m.top.openSettings = true
        return true
    end if

    if m.homeFocusZone = "dock" then
        if key = "up" then
            setHomeFocusZone("guide")
            return true
        end if
    else if m.homeFocusZone = "guide" then
        if key = "OK" then
            m.top.openGuide = false
            m.top.openGuide = true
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
            m.top.openSettings = false
            m.top.openSettings = true
            return true
        else if key = "down" then
            setHomeFocusZone("guide")
            return true
        end if
    end if
    return false
end function
