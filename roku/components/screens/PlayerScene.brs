'  ============================================================
'  PlayerScene.brs - Full-screen HLS video player matching the
'  minimalist web player UI:
'   - Auto-hiding top & bottom bars (4s after activity)
'   - OK / Play      : Pause / Resume
'   - Left / <<      : Rewind 10s
'   - Right / >>     : Fast-forward 10s
'   - Up / Down      : Next / Previous channel
'   - 0-9            : Numeric zap
'   - Back           : Exit player
'  ============================================================

sub init()
    m.video = m.top.findNode("video")
    m.topBar = m.top.findNode("topBar")
    m.bottomBar = m.top.findNode("bottomBar")
    m.backLabel = m.top.findNode("backLabel")
    m.chNum = m.top.findNode("chNum")
    m.liveBadge = m.top.findNode("liveBadge")
    m.chTitle = m.top.findNode("chTitle")
    m.rewBtnBg = m.top.findNode("rewBtnBg")
    m.rewBtnLbl = m.top.findNode("rewBtnLbl")
    m.playBtnBg = m.top.findNode("playBtnBg")
    m.playBtnLbl = m.top.findNode("playBtnLbl")
    m.fwdBtnBg = m.top.findNode("fwdBtnBg")
    m.fwdBtnLbl = m.top.findNode("fwdBtnLbl")
    m.playbackStateLbl = m.top.findNode("playbackStateLbl")
    m.controlsHint = m.top.findNode("controlsHint")
    m.statusOverlay = m.top.findNode("statusOverlay")
    m.statusText = m.top.findNode("statusText")
    m.zapOsd = m.top.findNode("zapOsd")

    m.channel = invalid
    m.pendingChannel = invalid
    m.manifestCheckTask = invalid
    m.channelList = []
    m.currentIndex = 0
    m.zapBuffer = ""
    m.zapTimer = invalid
    m.isPaused = false
    m.activeBtn = "play" ' "rew" | "play" | "fwd"

    m.hideBarTimer = CreateObject("roSGNode", "Timer")
    m.hideBarTimer.duration = 4
    m.hideBarTimer.repeat = false
    m.hideBarTimer.observeField("fire", "hideBars")

    m.flashTimer = CreateObject("roSGNode", "Timer")
    m.flashTimer.duration = 0.5
    m.flashTimer.repeat = false
    m.flashTimer.observeField("fire", "resetBtnHighlight")

    ' D6: single reusable zap timer instead of a new node per digit.
    m.zapTimer = CreateObject("roSGNode", "Timer")
    m.zapTimer.duration = 0.95
    m.zapTimer.repeat = false
    m.zapTimer.observeField("fire", "commitZap")

    m.video.observeField("state", "onVideoStateChanged")
    m.video.observeField("errorMsg", "onVideoError")
end sub

sub updateLocaleTexts()
    loc = getLocale()
    m.liveBadge.text = t("hero.live")
    m.backLabel.text = "< " + t("player.back")
    if loc = "fr" then
        m.controlsHint.text = "OK : pause  |  Gauche/Droite : -10s / +10s  |  Haut/Bas : chaîne  |  Retour : quitter"
    else if loc = "es" then
        m.controlsHint.text = "OK: pausa  |  Izq/Der: -10s / +10s  |  Arriba/Abajo: canal  |  Atrás: salir"
    else if loc = "de" then
        m.controlsHint.text = "OK: Pause  |  Links/Rechts: -10s / +10s  |  Hoch/Runter: Sender  |  Zurück: schließen"
    else
        m.controlsHint.text = "OK: pause  |  Left/Right: -10s / +10s  |  Up/Down: channel  |  Back: exit"
    end if
    updatePlayButtonText()
end sub

sub updatePlayButtonText()
    loc = getLocale()
    if m.isPaused then
        if loc = "fr" or loc = "de" then
            m.playBtnLbl.text = "LIRE"
        else if loc = "es" then
            m.playBtnLbl.text = "REPR."
        else
            m.playBtnLbl.text = "PLAY"
        end if
    else
        if loc = "fr" or loc = "de" then
            m.playBtnLbl.text = "PAUSE"
        else if loc = "es" then
            m.playBtnLbl.text = "PAUSA"
        else
            m.playBtnLbl.text = "PAUSE"
        end if
    end if
end sub

sub highlightBtn(which as string)
    m.activeBtn = which
    m.rewBtnBg.uri = "pkg:/images/pill_btn.png"
    m.rewBtnLbl.color = "0xFFFFFFFF"
    m.playBtnBg.uri = "pkg:/images/pill_btn.png"
    m.playBtnLbl.color = "0xFFFFFFFF"
    m.fwdBtnBg.uri = "pkg:/images/pill_btn.png"
    m.fwdBtnLbl.color = "0xFFFFFFFF"

    if which = "rew" then
        m.rewBtnBg.uri = "pkg:/images/pill_btn_focus.png"
        m.rewBtnLbl.color = "0x09090BFF"
    else if which = "fwd" then
        m.fwdBtnBg.uri = "pkg:/images/pill_btn_focus.png"
        m.fwdBtnLbl.color = "0x09090BFF"
    else
        m.playBtnBg.uri = "pkg:/images/pill_btn_focus.png"
        m.playBtnLbl.color = "0x09090BFF"
    end if
end sub

sub resetBtnHighlight()
    highlightBtn("play")
end sub

sub showBars(autoHide = true as boolean)
    m.topBar.visible = true
    m.bottomBar.visible = true
    m.hideBarTimer.control = "stop"
    if autoHide and not m.isPaused then
        m.hideBarTimer.control = "start"
    end if
end sub

sub hideBars()
    if m.isPaused then
        return
    end if
    m.topBar.visible = false
    m.bottomBar.visible = false
end sub

sub play(channel as object, channelList as object, index as integer, localeCode = "fr" as string)
    setLocale(localeCode)
    m.isPaused = false
    updateLocaleTexts()
    highlightBtn("play")

    ' Pre-play destination validation (HIGH-05): never hand the Video node
    ' a URL that fails the shared HTTPS/public-destination policy.
    if channel = invalid or channel.url = invalid or not isAllowedStreamDestinationUrl(toStr(channel.url)) then
        blockPlayback("destination")
        return
    end if

    m.channel = channel
    m.channelList = channelList
    m.currentIndex = index
    m.chTitle.text = channel.title
    m.chNum.text = toStr(channel.num)
    m.playbackStateLbl.text = ""
    m.statusOverlay.visible = true
    m.statusText.text = t("player.loading")
    m.video.visible = false
    showBars(true)

    ' Defer playback until ManifestCheckTask has fetched the playlist,
    ' re-validated the final URL after any redirect, and inspected the
    ' manifest for encryption/DRM directives.
    cancelManifestCheck()
    m.pendingChannel = channel
    checkTask = CreateObject("roSGNode", "ManifestCheckTask")
    m.manifestCheckTask = checkTask
    checkTask.observeField("ok", "onManifestCheckFinished")
    checkTask.observeField("reason", "onManifestCheckFinished")
    checkTask.url = toStr(channel.url)
    checkTask.channelName = toStr(channel.title)
    checkTask.control = "RUN"
    ' Keep focus on PlayerScene so D-Pad OK / Left / Right / Up / Down
    ' always drive our custom controls cleanly.
    m.top.setFocus(true)
end sub

sub onManifestCheckFinished()
    if m.pendingChannel = invalid then
        return
    end if
    checkTask = m.manifestCheckTask
    if checkTask = invalid then
        return
    end if
    if checkTask.ok = true then
        channel = m.pendingChannel
        cancelManifestCheck()
        beginPlayback(channel)
    else if checkTask.reason <> invalid and checkTask.reason <> "" then
        blockPlayback(toStr(checkTask.reason))
    end if
end sub

sub cancelManifestCheck()
    if m.manifestCheckTask <> invalid then
        m.manifestCheckTask.control = "stop"
        m.manifestCheckTask = invalid
    end if
    m.pendingChannel = invalid
end sub

sub beginPlayback(channel as object)
    if channel = invalid then
        return
    end if
    m.video.visible = true
    content = CreateObject("roSGNode", "ContentNode")
    content.url = toStr(channel.url)
    content.title = channel.title
    content.streamFormat = "hls"
    content.live = true
    m.video.content = content
    m.video.control = "play"
    m.top.setFocus(true)
end sub

sub blockPlayback(reason as string)
    cancelManifestCheck()
    m.hideBarTimer.control = "stop"
    m.flashTimer.control = "stop"
    m.zapTimer.control = "stop"
    m.zapBuffer = ""
    m.zapOsd.visible = false
    m.video.control = "stop"
    m.video.content = invalid
    m.video.visible = false
    m.top.visible = false
    m.topBar.visible = false
    m.bottomBar.visible = false
    m.statusOverlay.visible = true
    if reason = "destination" then
        m.statusText.text = t("player.blockedDestination")
    else if reason = "drm" then
        m.statusText.text = t("player.blockedDrm")
    else if reason = "encrypted" then
        m.statusText.text = t("player.blockedEncrypted")
    else
        m.statusText.text = t("player.error")
    end if
    m.top.requestClose = true
end sub

sub togglePause()
    if m.pendingChannel <> invalid then
        return
    end if
    if m.isPaused then
        m.isPaused = false
        m.video.control = "resume"
        m.playbackStateLbl.text = t("hero.live")
        m.playbackStateLbl.color = "0x22C55EFF"
        updatePlayButtonText()
        highlightBtn("play")
        showBars(true)
    else
        m.isPaused = true
        m.video.control = "pause"
        loc = getLocale()
        if loc = "fr" or loc = "de" then
            m.playbackStateLbl.text = "PAUSE"
        else if loc = "es" then
            m.playbackStateLbl.text = "PAUSA"
        else
            m.playbackStateLbl.text = "PAUSED"
        end if
        m.playbackStateLbl.color = "0xFBBF24FF"
        updatePlayButtonText()
        highlightBtn("play")
        showBars(false)
    end if
end sub

sub seekBy(deltaSec as float)
    if m.pendingChannel <> invalid then
        return
    end if
    curPos = m.video.position
    if curPos = invalid then
        curPos = 0
    end if
    target = curPos + deltaSec
    if target < 0 then
        target = 0
    end if
    m.video.seek = target
    if deltaSec < 0 then
        m.playbackStateLbl.text = "-10s"
        highlightBtn("rew")
    else
        m.playbackStateLbl.text = "+10s"
        highlightBtn("fwd")
    end if
    m.playbackStateLbl.color = "0xF4F4F5FF"
    m.flashTimer.control = "stop"
    m.flashTimer.control = "start"
    showBars(true)
end sub

sub onVideoStateChanged()
    state = m.video.state
    if state = "playing" then
        m.statusOverlay.visible = false
        if not m.isPaused then
            m.playbackStateLbl.text = ""
            showBars(true)
        end if
    else if state = "buffering" then
        m.statusOverlay.visible = true
        m.statusText.text = t("player.loading")
        showBars(false)
    else if state = "error" then
        onVideoError()
    end if
end sub

sub onVideoError()
    errCode = 0
    if m.video.errorCode <> invalid then
        errCode = m.video.errorCode
    end if
    category = ""
    if m.video.errorStr <> invalid and Type(m.video.errorStr) = "roAssociativeArray" then
        if m.video.errorStr.category_name <> invalid then
            category = LCase(toStr(m.video.errorStr.category_name))
        end if
    end if
    errMsg = ""
    if m.video.errorMsg <> invalid then
        errMsg = LCase(toStr(m.video.errorMsg))
    end if
    m.hideBarTimer.control = "stop"
    m.flashTimer.control = "stop"
    m.zapTimer.control = "stop"
    m.zapBuffer = ""
    m.zapOsd.visible = false
    m.video.control = "stop"
    m.video.content = invalid
    m.video.visible = false
    m.topBar.visible = false
    m.bottomBar.visible = false
    m.statusOverlay.visible = true
    isBlocked = false
    if errCode = -6 or category = "drm" then
        isBlocked = true
    else if errCode = -1 or category = "http" then
        if InStr(1, errMsg, "403") > 0 or InStr(1, errMsg, "401") > 0 or InStr(1, errMsg, "451") > 0 or InStr(1, errMsg, "forbidden") > 0 or InStr(1, errMsg, "denied") > 0 then
            isBlocked = true
        end if
    end if
    if isBlocked then
        m.statusText.text = t("player.blockedDrm")
    else
        m.statusText.text = t("player.error")
    end if
    m.top.requestClose = true
end sub

sub onZapDigit(d as string)
    if m.zapBuffer.Len() >= 4 then
        m.zapBuffer = ""
    end if
    m.zapBuffer = m.zapBuffer + d
    m.zapOsd.text = m.zapBuffer
    m.zapOsd.visible = true
    m.zapTimer.control = "stop"
    m.zapTimer.control = "start"
end sub

sub commitZap()
    if m.zapBuffer = "" then
        return
    end if
    zapVal = Val(m.zapBuffer)
    m.zapBuffer = ""
    m.zapOsd.visible = false
    if zapVal > 0 and zapVal <= m.channelList.Count() then
        target = m.channelList[zapVal - 1]
        if target <> invalid then
            play(target, m.channelList, zapVal - 1, getLocale())
        end if
    end if
end sub

function handleKey(key as string, press as boolean) as boolean
    return onKeyEvent(key, press)
end function

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then
        return false
    end if

    if key = "back" then
        cancelManifestCheck()
        m.hideBarTimer.control = "stop"
        m.flashTimer.control = "stop"
        m.zapTimer.control = "stop"
        m.zapBuffer = ""
        m.zapOsd.visible = false
        m.isPaused = false
        ' D6: guarantee full audio/video teardown when closing the player.
        m.video.control = "stop"
        m.video.content = invalid
        m.video.visible = false
        m.topBar.visible = false
        m.bottomBar.visible = false
        m.statusOverlay.visible = false
        m.top.visible = false
        m.top.requestClose = true
        return true
    end if

    ' Center OK button or Play/Pause button toggles Pause / Resume
    if key = "OK" or key = "play" then
        togglePause()
        return true
    end if

    ' Normal D-Pad Left/Right (or <</>>) seeks -10s / +10s
    if key = "left" or key = "rev" then
        seekBy(-10.0)
        return true
    else if key = "right" or key = "fwd" then
        seekBy(10.0)
        return true
    end if

    ' Up / Down switches channel (next / previous)
    if key = "up" then
        if m.currentIndex < m.channelList.Count() - 1 then
            play(m.channelList[m.currentIndex + 1], m.channelList, m.currentIndex + 1, getLocale())
            return true
        end if
    else if key = "down" then
        if m.currentIndex > 0 then
            play(m.channelList[m.currentIndex - 1], m.channelList, m.currentIndex - 1, getLocale())
            return true
        end if
    end if

    ' Numeric zap digits
    if key >= "0" and key <= "9" then
        onZapDigit(key)
        return true
    end if

    showBars(true)
    return false
end function
