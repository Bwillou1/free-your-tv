sub init()
    m.clockLabel = m.top.findNode("clock")
    m.greetingLabel = m.top.findNode("greeting")
    m.metaLabel = m.top.findNode("meta")
    m.focusedTitle = m.top.findNode("focusedTitle")
    m.focusedMeta = m.top.findNode("focusedMeta")
    m.channelRows = m.top.findNode("channelRows")
    m.videoPlayer = m.top.findNode("videoPlayer")
    m.rowsData = []

    updateClock()
    m.clockTimer = CreateObject("roSGNode", "Timer")
    m.clockTimer.duration = 30
    m.clockTimer.repeat = true
    m.clockTimer.observeField("fire", "updateClock")
    m.clockTimer.control = "start"

    m.channelRows.observeField("rowItemFocused", "onItemFocused")
    m.channelRows.observeField("rowItemSelected", "onItemSelected")
    m.videoPlayer.observeField("state", "onVideoStateChanged")
    m.channelRows.setFocus(true)

    m.fetchTask = CreateObject("roSGNode", "FetchTask")
    m.fetchTask.observeField("channels", "onChannelsLoaded")
    m.fetchTask.control = "RUN"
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
        m.greetingLabel.text = "BONJOUR  /  FREE-YOUR-TV"
    else if h < 18 then
        m.greetingLabel.text = "BON APRES-MIDI  /  FREE-YOUR-TV"
    else
        m.greetingLabel.text = "BONSOIR  /  FREE-YOUR-TV"
    end if
end sub

sub onChannelsLoaded()
    channels = m.fetchTask.channels
    if channels = invalid or channels.Count() = 0 then
        err = m.fetchTask.errorMessage
        if err = "" then err = "Aucune chaine active disponible."
        m.focusedTitle.text = "free-your-tv"
        m.focusedMeta.text = err
        return
    end if

    rowFeatured = []
    rowNews = []
    rowSports = []
    rowMusic = []
    rowDocs = []
    rowAll = []

    idx = 1
    for each ch in channels
        numStr = Str(idx).Trim()
        if Len(numStr) < 2 then numStr = "0" + numStr
        entry = {
            id: ch.id,
            title: ch.title,
            url: ch.url,
            logo: ch.logo,
            category: ch.category,
            num: numStr
        }
        rowAll.Push(entry)
        if rowFeatured.Count() < 12 then rowFeatured.Push(entry)
        if ch.category = "Infos" then rowNews.Push(entry)
        if ch.category = "Sport" then rowSports.Push(entry)
        if ch.category = "Musique" then rowMusic.Push(entry)
        if ch.category = "Docs" then rowDocs.Push(entry)
        idx = idx + 1
    end for

    m.rowsData = []
    root = CreateObject("roSGNode", "ContentNode")
    addRow(root, "En vedette (Canada / Quebec)", rowFeatured)
    if rowNews.Count() > 0 then addRow(root, "Infos et actualites", rowNews)
    if rowSports.Count() > 0 then addRow(root, "Sport", rowSports)
    if rowDocs.Count() > 0 then addRow(root, "Documentaires et nature", rowDocs)
    if rowMusic.Count() > 0 then addRow(root, "Musique", rowMusic)
    addRow(root, "Toutes les chaines", rowAll)

    m.channelRows.content = root
    m.metaLabel.text = "CA  /  " + Str(channels.Count()).Trim() + " chaines  /  v1.0.1"
    m.channelRows.setFocus(true)
    if rowFeatured.Count() > 0 then
        m.focusedTitle.text = rowFeatured[0].title
        m.focusedMeta.text = "EN DIRECT  /  " + rowFeatured[0].category + "  /  OK pour regarder"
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
    m.focusedTitle.text = ch.title
    m.focusedMeta.text = "EN DIRECT  /  " + ch.category + "  /  OK pour regarder"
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
            m.focusedMeta.text = "Acces restreint ou flux protege DRM arrete."
        else
            m.focusedMeta.text = "Flux indisponible. Choisissez une autre chaine."
        end if
        m.channelRows.setFocus(true)
    end if
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if key = "back" and m.videoPlayer.visible then
        m.videoPlayer.control = "stop"
        m.videoPlayer.visible = false
        m.channelRows.setFocus(true)
        return true
    end if
    return false
end function
