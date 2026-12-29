'  ============================================================
'  WallpaperPickerScene.brs - Visual gallery of all 13 CC0
'  wallpapers with a persisted auto-change interval toggle
'  (Off / 5 min / 15 min / 30 min).
'  ============================================================

sub init()
    m.title = m.top.findNode("title")
    m.autoBtnBg = m.top.findNode("autoBtnBg")
    m.autoBtnLabel = m.top.findNode("autoBtnLabel")
    m.closeBtnBg = m.top.findNode("closeBtnBg")
    m.closeBtnLabel = m.top.findNode("closeBtnLabel")
    m.captionLabel = m.top.findNode("captionLabel")
    m.gridGroup = m.top.findNode("gridGroup")
    m.hintLabel = m.top.findNode("hintLabel")

    m.wallpapers = getWallpaperList()
    m.cols = 5
    m.focusZone = "grid" ' "grid" | "auto" | "close"
    m.focusedIdx = 0
    m.selectedIdx = 0
    m.intervalMin = 0
    m.intervals = [0, 5, 15, 30]
    m.tileBorders = []
    m.tileBadges = []
end sub

sub open(currentIdx as integer, currentIntervalMin as integer, localeCode = "fr" as string)
    setLocale(localeCode)
    m.selectedIdx = currentIdx
    if m.selectedIdx < 0 or m.selectedIdx >= m.wallpapers.Count() then
        m.selectedIdx = 0
    end if
    m.focusedIdx = m.selectedIdx
    m.intervalMin = currentIntervalMin
    m.focusZone = "grid"

    updateLabels()
    buildGrid()
    updateSelectionVisuals()
end sub

sub updateLabels()
    loc = getLocale()
    if loc = "fr" then
        m.title.text = "Fond d'écran"
        m.closeBtnLabel.text = "Fermer"
        m.hintLabel.text = "OK : choisir  /  * : changement auto  /  Flèches : naviguer  /  Retour : fermer"
    else if loc = "es" then
        m.title.text = "Fondo de pantalla"
        m.closeBtnLabel.text = "Cerrar"
        m.hintLabel.text = "OK: elegir  /  *: cambio auto  /  Flechas: navegar  /  Atrás: cerrar"
    else if loc = "de" then
        m.title.text = "Hintergrundbild"
        m.closeBtnLabel.text = "Schließen"
        m.hintLabel.text = "OK: wählen  /  *: Auto-Wechsel  /  Pfeile: navigieren  /  Zurück: schließen"
    else
        m.title.text = "Wallpaper"
        m.closeBtnLabel.text = "Close"
        m.hintLabel.text = "OK: select  /  *: auto-change  /  Arrows: navigate  /  Back: close"
    end if
    updateAutoLabel()
end sub

sub updateAutoLabel()
    loc = getLocale()
    prefix = "Auto: "
    offLabel = "Off"
    if loc = "fr" then
        prefix = "Changement auto : "
        offLabel = "Désactivé"
    else if loc = "es" then
        prefix = "Cambio auto: "
        offLabel = "Desactivado"
    else if loc = "de" then
        prefix = "Auto-Wechsel: "
        offLabel = "Aus"
    end if
    if m.intervalMin <= 0 then
        m.autoBtnLabel.text = prefix + offLabel
    else
        m.autoBtnLabel.text = prefix + toStr(m.intervalMin) + " min"
    end if
end sub

sub buildGrid()
    while m.gridGroup.getChildCount() > 0
        m.gridGroup.removeChildIndex(0)
    end while
    m.tileBorders = []
    m.tileBadges = []

    tileW = 296
    tileH = 166
    gapX = 22
    gapY = 24

    for i = 0 to m.wallpapers.Count() - 1
        col = i mod m.cols
        row = Int(i / m.cols)
        x = col * (tileW + gapX)
        y = row * (tileH + gapY + 34)

        grp = CreateObject("roSGNode", "Group")
        grp.translation = [x, y]

        bg = CreateObject("roSGNode", "Rectangle")
        bg.width = tileW
        bg.height = tileH
        bg.color = "0x141418FF"
        grp.appendChild(bg)

        poster = CreateObject("roSGNode", "Poster")
        poster.width = tileW
        poster.height = tileH
        poster.loadDisplayMode = "scaleToFill"
        poster.uri = m.wallpapers[i].url
        grp.appendChild(poster)

        ' Crisp 4-sided white focus border
        border = CreateObject("roSGNode", "Group")
        border.visible = false
        bTop = CreateObject("roSGNode", "Rectangle")
        bTop.translation = [0, 0]
        bTop.width = tileW
        bTop.height = 5
        bTop.color = "0xFFFFFFFF"
        border.appendChild(bTop)
        bBot = CreateObject("roSGNode", "Rectangle")
        bBot.translation = [0, tileH - 5]
        bBot.width = tileW
        bBot.height = 5
        bBot.color = "0xFFFFFFFF"
        border.appendChild(bBot)
        bLeft = CreateObject("roSGNode", "Rectangle")
        bLeft.translation = [0, 0]
        bLeft.width = 5
        bLeft.height = tileH
        bLeft.color = "0xFFFFFFFF"
        border.appendChild(bLeft)
        bRight = CreateObject("roSGNode", "Rectangle")
        bRight.translation = [tileW - 5, 0]
        bRight.width = 5
        bRight.height = tileH
        bRight.color = "0xFFFFFFFF"
        border.appendChild(bRight)
        grp.appendChild(border)
        m.tileBorders.Push(border)

        ' Green active badge (top-right)
        badge = CreateObject("roSGNode", "Rectangle")
        badge.translation = [tileW - 26, 10]
        badge.width = 16
        badge.height = 16
        badge.color = "0x22C55EFF"
        badge.visible = (i = m.selectedIdx)
        grp.appendChild(badge)
        m.tileBadges.Push(badge)

        lbl = CreateObject("roSGNode", "Label")
        lbl.text = m.wallpapers[i].caption
        lbl.translation = [0, tileH + 6]
        lbl.width = tileW
        lbl.maxLines = 1
        lbl.wrap = false
        lbl.color = "0xA1A1AAFF"
        lbl.font = "font:SmallestSystemFont"
        grp.appendChild(lbl)

        m.gridGroup.appendChild(grp)
    end for
end sub

sub updateSelectionVisuals()
    m.autoBtnBg.uri = "pkg:/images/pill_btn.png"
    m.autoBtnLabel.color = "0xFFFFFFFF"
    m.closeBtnBg.uri = "pkg:/images/pill_btn.png"
    m.closeBtnLabel.color = "0xFFFFFFFF"

    if m.focusZone = "auto" then
        m.autoBtnBg.uri = "pkg:/images/pill_btn_focus.png"
        m.autoBtnLabel.color = "0x09090BFF"
    else if m.focusZone = "close" then
        m.closeBtnBg.uri = "pkg:/images/pill_btn_focus.png"
        m.closeBtnLabel.color = "0x09090BFF"
    end if

    for i = 0 to m.tileBorders.Count() - 1
        m.tileBorders[i].visible = (m.focusZone = "grid" and i = m.focusedIdx)
    end for
    for i = 0 to m.tileBadges.Count() - 1
        m.tileBadges[i].visible = (i = m.selectedIdx)
    end for
    if m.focusedIdx >= 0 and m.focusedIdx < m.wallpapers.Count() then
        m.captionLabel.text = m.wallpapers[m.focusedIdx].caption
    end if
end sub

sub cycleAutoInterval()
    cur = 0
    for i = 0 to m.intervals.Count() - 1
        if m.intervals[i] = m.intervalMin then
            cur = i
        end if
    end for
    m.intervalMin = m.intervals[(cur + 1) mod m.intervals.Count()]
    m.top.intervalMin = m.intervalMin
    m.top.selectedIdx = m.selectedIdx
    m.top.changed = false
    m.top.changed = true
    updateAutoLabel()
end sub

function handleKey(key as string, press as boolean) as boolean
    return onKeyEvent(key, press)
end function

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then
        return false
    end if

    if key = "back" then
        m.top.requestClose = true
        return true
    end if

    if key = "options" then
        cycleAutoInterval()
        return true
    end if

    total = m.wallpapers.Count()

    if m.focusZone = "auto" then
        if key = "OK" then
            cycleAutoInterval()
            return true
        else if key = "right" then
            m.focusZone = "close"
            updateSelectionVisuals()
            return true
        else if key = "down" then
            m.focusZone = "grid"
            updateSelectionVisuals()
            return true
        end if
        return true
    else if m.focusZone = "close" then
        if key = "OK" then
            m.top.requestClose = true
            return true
        else if key = "left" then
            m.focusZone = "auto"
            updateSelectionVisuals()
            return true
        else if key = "down" then
            m.focusZone = "grid"
            updateSelectionVisuals()
            return true
        end if
        return true
    end if

    ' Focus is in "grid"
    if key = "right" then
        if m.focusedIdx < total - 1 then
            m.focusedIdx = m.focusedIdx + 1
            updateSelectionVisuals()
        end if
        return true
    else if key = "left" then
        if m.focusedIdx > 0 then
            m.focusedIdx = m.focusedIdx - 1
            updateSelectionVisuals()
        end if
        return true
    else if key = "down" then
        if m.focusedIdx + m.cols < total then
            m.focusedIdx = m.focusedIdx + m.cols
            updateSelectionVisuals()
        end if
        return true
    else if key = "up" then
        if m.focusedIdx - m.cols >= 0 then
            m.focusedIdx = m.focusedIdx - m.cols
            updateSelectionVisuals()
        else
            m.focusZone = "auto"
            updateSelectionVisuals()
        end if
        return true
    else if key = "OK" then
        m.selectedIdx = m.focusedIdx
        m.top.selectedIdx = m.selectedIdx
        m.top.intervalMin = m.intervalMin
        m.top.changed = false
        m.top.changed = true
        updateSelectionVisuals()
        return true
    end if

    return false
end function
