'  ============================================================
'  TvGuideScene.brs - Native TV Guide & Catalogue overlay.
'  Mirrors the web app's full-screen TV Guide (timeline grid +
'  category sidebar + preview hero) and Catalogue (multi-row
'  channel grid grouped by category).
'  ============================================================

sub init()
    m.previewLogo = m.top.findNode("previewLogo")
    m.heroTitle = m.top.findNode("heroTitle")
    m.liveBadge = m.top.findNode("liveBadge")
    m.heroMeta = m.top.findNode("heroMeta")
    m.heroDesc = m.top.findNode("heroDesc")
    m.modeBtnBg = m.top.findNode("modeBtnBg")
    m.modeBtnLabel = m.top.findNode("modeBtnLabel")
    m.closeBtnBg = m.top.findNode("closeBtnBg")
    m.closeBtnLabel = m.top.findNode("closeBtnLabel")
    m.clockLabel = m.top.findNode("clockLabel")
    m.categoryList = m.top.findNode("categoryList")
    m.guideView = m.top.findNode("guideView")
    m.catalogueView = m.top.findNode("catalogueView")
    m.catalogueRows = m.top.findNode("catalogueRows")
    m.gridRows = m.top.findNode("gridRows")
    m.timelineDate = m.top.findNode("timelineDate")
    m.tSlot0 = m.top.findNode("tSlot0")
    m.tSlot1 = m.top.findNode("tSlot1")
    m.tSlot2 = m.top.findNode("tSlot2")
    m.hintLabel = m.top.findNode("hintLabel")

    m.allChannels = []
    m.filteredChannels = []
    m.favorites = []
    m.region = "CA"
    m.mode = "guide" ' "guide" | "catalogue"
    m.focusZone = "grid" ' "sidebar" | "grid" | "mode" | "close"
    m.selectedCategoryKey = "all"
    m.selectedRow = 0
    m.scrollOffset = 0
    m.visibleRows = 6
    m.rowNodes = []
    m.catalogueData = []
    m.catalogueLabels = []
    m.catalogueStarts = []
    m.catalogueWindowSize = 24
    m.catalogueWindowStep = 12
    m.catalogueWindowChanging = false

    m.categoryList.observeField("itemFocused", "onCategoryFocused")
    m.categoryList.observeField("itemSelected", "onCategorySelected")
    m.catalogueRows.observeField("rowItemFocused", "onCatalogueFocused")
    m.catalogueRows.observeField("rowItemSelected", "onCatalogueSelected")
end sub

sub open(channels as object, favorites as object, region as string, localeCode = "fr" as string)
    setLocale(localeCode)
    m.allChannels = []
    if channels <> invalid then
        for each ch in channels
            m.allChannels.Push(ch)
        end for
    end if
    m.favorites = []
    if favorites <> invalid then
        for each f in favorites
            m.favorites.Push(LCase(toStr(f)))
        end for
    end if
    m.region = UCase(toStr(region))
    if m.region = "" then
        m.region = "CA"
    end if

    m.mode = "guide"
    m.selectedCategoryKey = "all"
    m.selectedRow = 0
    m.scrollOffset = 0

    updateLabels()
    updateClockAndTimeline()
    buildCategories()
    applyFilter()
    buildCatalogueContent()
    updateModeView()
    setFocusZone("grid")
end sub

sub updateLabels()
    loc = getLocale()
    m.liveBadge.text = t("hero.live")
    if loc = "fr" then
        m.closeBtnLabel.text = "Fermer"
        m.hintLabel.text = "OK : regarder  /  * : Catalogue  /  Flèches : naviguer  /  Retour : fermer"
    else if loc = "es" then
        m.closeBtnLabel.text = "Cerrar"
        m.hintLabel.text = "OK: ver  /  *: Catálogo  /  Flechas: navegar  /  Atrás: cerrar"
    else if loc = "de" then
        m.closeBtnLabel.text = "Schließen"
        m.hintLabel.text = "OK: ansehen  /  *: Katalog  /  Pfeile: navigieren  /  Zurück: schließen"
    else
        m.closeBtnLabel.text = "Close"
        m.hintLabel.text = "OK: watch  /  *: Catalogue  /  Arrows: navigate  /  Back: close"
    end if
    updateModeButtonText()
end sub

sub updateModeButtonText()
    loc = getLocale()
    if m.mode = "guide" then
        if loc = "fr" then
            m.modeBtnLabel.text = "Catalogue"
        else if loc = "es" then
            m.modeBtnLabel.text = "Catálogo"
        else if loc = "de" then
            m.modeBtnLabel.text = "Katalog"
        else
            m.modeBtnLabel.text = "Catalogue"
        end if
    else
        m.modeBtnLabel.text = t("epg.title")
    end if
end sub

sub updateClockAndTimeline()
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
    m.clockLabel.text = hs + ":" + ms
    m.timelineDate.text = dt.AsDateString("short-month-no-weekday")

    ' Build 3 half-hour timeline slots starting from the current half-hour.
    baseMin = 0
    if mi >= 30 then
        baseMin = 30
    end if
    m.tSlot0.text = formatHourMin(h, baseMin)
    h1 = h
    m1 = baseMin + 30
    if m1 >= 60 then
        m1 = m1 - 60
        h1 = (h1 + 1) mod 24
    end if
    m.tSlot1.text = formatHourMin(h1, m1)
    h2 = h1
    m2 = m1 + 30
    if m2 >= 60 then
        m2 = m2 - 60
        h2 = (h2 + 1) mod 24
    end if
    m.tSlot2.text = formatHourMin(h2, m2)
end sub

function formatHourMin(h as integer, mi as integer) as string
    hs = toStr(h).Trim()
    if Len(hs) < 2 then
        hs = "0" + hs
    end if
    ms = toStr(mi).Trim()
    if Len(ms) < 2 then
        ms = "0" + ms
    end if
    return hs + ":" + ms
end function

function getCategoryDefs() as object
    loc = getLocale()
    if loc = "fr" then
        return [
            { key: "all", label: "Tout" },
            { key: "fav", label: "Favoris" },
            { key: "News", label: "Infos" },
            { key: "General", label: "Généraliste" },
            { key: "Movies", label: "Cinéma" },
            { key: "Docs", label: "Docs" },
            { key: "Sports", label: "Sport" },
            { key: "Music", label: "Musique" },
            { key: "Kids", label: "Jeunesse" }
        ]
    else if loc = "es" then
        return [
            { key: "all", label: "Todos los canales" },
            { key: "fav", label: "Favoritos" },
            { key: "News", label: "Noticias" },
            { key: "General", label: "General" },
            { key: "Movies", label: "Cine" },
            { key: "Docs", label: "Docs" },
            { key: "Sports", label: "Deportes" },
            { key: "Music", label: "Música" },
            { key: "Kids", label: "Infantil" }
        ]
    else if loc = "de" then
        return [
            { key: "all", label: "Alle Sender" },
            { key: "fav", label: "Favoriten" },
            { key: "News", label: "Nachrichten" },
            { key: "General", label: "Allgemein" },
            { key: "Movies", label: "Filme" },
            { key: "Docs", label: "Dokus" },
            { key: "Sports", label: "Sport" },
            { key: "Music", label: "Musik" },
            { key: "Kids", label: "Kinder" }
        ]
    else
        return [
            { key: "all", label: "All channels" },
            { key: "fav", label: "Favorites" },
            { key: "News", label: "News" },
            { key: "General", label: "General" },
            { key: "Movies", label: "Movies" },
            { key: "Docs", label: "Docs" },
            { key: "Sports", label: "Sports" },
            { key: "Music", label: "Music" },
            { key: "Kids", label: "Kids" }
        ]
    end if
end function

sub buildCategories()
    m.catDefs = getCategoryDefs()
    root = CreateObject("roSGNode", "ContentNode")
    for each cat in m.catDefs
        node = root.CreateChild("ContentNode")
        node.title = cat.label
    end for
    m.categoryList.content = root
end sub

function isFav(chId as string) as boolean
    target = LCase(chId)
    for each f in m.favorites
        if f = target then
            return true
        end if
    end for
    return false
end function

sub applyFilter()
    m.filteredChannels = []
    for each ch in m.allChannels
        include = false
        if m.selectedCategoryKey = "all" then
            include = true
        else if m.selectedCategoryKey = "fav" then
            include = isFav(ch.id)
        else
            if LCase(toStr(ch.category)) = LCase(m.selectedCategoryKey) then
                include = true
            end if
        end if
        if include then
            m.filteredChannels.Push(ch)
        end if
    end for
    m.selectedRow = 0
    m.scrollOffset = 0
    renderGuideGrid()
    updateHeroFromSelection()
end sub

sub renderGuideGrid()
    ' Clear old row nodes
    while m.gridRows.getChildCount() > 0
        m.gridRows.removeChildIndex(0)
    end while
    m.rowNodes = []

    rowH = 104
    total = m.filteredChannels.Count()
    if total = 0 then
        emptyLbl = CreateObject("roSGNode", "Label")
        emptyLbl.text = t("channels.empty")
        emptyLbl.translation = [40, 120]
        emptyLbl.width = 1400
        emptyLbl.color = "0x8E8E93FF"
        emptyLbl.font = "font:SmallSystemFont"
        m.gridRows.appendChild(emptyLbl)
        return
    end if

    for v = 0 to m.visibleRows - 1
        idx = m.scrollOffset + v
        if idx >= total then
            exit for
        end if
        ch = m.filteredChannels[idx]
        y = v * rowH

        rowGrp = CreateObject("roSGNode", "Group")
        rowGrp.translation = [0, y]

        ' Channel logo cell (left)
        logoBg = CreateObject("roSGNode", "Rectangle")
        logoBg.translation = [0, 6]
        logoBg.width = 240
        logoBg.height = 92
        logoBg.color = "0x0F0F12FF"
        rowGrp.appendChild(logoBg)

        if ch.logo <> invalid and ch.logo <> "" then
            logo = CreateObject("roSGNode", "Poster")
            logo.translation = [26, 16]
            logo.width = 188
            logo.height = 72
            logo.loadDisplayMode = "scaleToFit"
            logo.uri = ch.logo
            rowGrp.appendChild(logo)
        else
            fallback = CreateObject("roSGNode", "Label")
            fallback.text = ch.title
            fallback.translation = [14, 16]
            fallback.width = 212
            fallback.height = 72
            fallback.horizAlign = "center"
            fallback.vertAlign = "center"
            fallback.wrap = true
            fallback.color = "0xF4F4F5FF"
            fallback.font = "font:SmallestSystemFont"
            rowGrp.appendChild(fallback)
        end if

        isSelected = (m.focusZone = "grid" and idx = m.selectedRow)

        ' Primary live programme block (stays within x=1824 safe margin)
        blk = CreateObject("roSGNode", "Rectangle")
        blk.translation = [252, 6]
        blk.width = 796
        blk.height = 92
        if isSelected then
            blk.color = "0xFFFFFFFF"
        else
            blk.color = "0x141418FF"
        end if
        rowGrp.appendChild(blk)

        blkTitle = CreateObject("roSGNode", "Label")
        blkTitle.text = ch.title
        blkTitle.translation = [278, 22]
        blkTitle.width = 744
        blkTitle.maxLines = 1
        blkTitle.wrap = false
        if isSelected then
            blkTitle.color = "0x09090BFF"
        else
            blkTitle.color = "0xF4F4F5FF"
        end if
        blkTitle.font = "font:SmallBoldSystemFont"
        rowGrp.appendChild(blkTitle)

        blkSub = CreateObject("roSGNode", "Label")
        catText = toStr(ch.category)
        if catText = "" then
            catText = "General"
        end if
        blkSub.text = t("hero.live") + "  ·  " + catText + "  ·  " + m.region
        blkSub.translation = [278, 60]
        blkSub.width = 744
        blkSub.maxLines = 1
        blkSub.wrap = false
        if isSelected then
            blkSub.color = "0x27272AFF"
        else
            blkSub.color = "0x8E8E93FF"
        end if
        blkSub.font = "font:SmallestSystemFont"
        rowGrp.appendChild(blkSub)

        ' Secondary upcoming block (clean visual timeline card, right edge <= 1824)
        blk2 = CreateObject("roSGNode", "Rectangle")
        blk2.translation = [1062, 6]
        blk2.width = 410
        blk2.height = 92
        blk2.color = "0x111115FF"
        rowGrp.appendChild(blk2)

        blk2Lbl = CreateObject("roSGNode", "Label")
        blk2Lbl.text = m.tSlot1.text + "  " + ch.title
        blk2Lbl.translation = [1084, 36]
        blk2Lbl.width = 366
        blk2Lbl.maxLines = 1
        blk2Lbl.wrap = false
        blk2Lbl.color = "0x71717AFF"
        blk2Lbl.font = "font:SmallestSystemFont"
        rowGrp.appendChild(blk2Lbl)

        ' Hairline row divider
        div = CreateObject("roSGNode", "Rectangle")
        div.translation = [0, 102]
        div.width = 1472
        div.height = 1
        div.color = "0x27272AFF"
        rowGrp.appendChild(div)

        m.gridRows.appendChild(rowGrp)
    end for
end sub

sub updateHeroFromSelection()
    if m.filteredChannels.Count() = 0 then
        m.heroTitle.text = t("epg.title")
        m.heroMeta.text = ""
        m.heroDesc.text = t("channels.empty")
        m.previewLogo.uri = ""
        return
    end if
    idx = m.selectedRow
    if idx < 0 or idx >= m.filteredChannels.Count() then
        idx = 0
    end if
    ch = m.filteredChannels[idx]
    m.heroTitle.text = ch.title
    catText = toStr(ch.category)
    if catText = "" then
        catText = "General"
    end if
    m.heroMeta.text = m.tSlot0.text + " - " + m.tSlot2.text + "  ·  " + catText + "  ·  " + m.region
    m.heroDesc.text = t("hero.live") + " : " + ch.title
    if ch.logo <> invalid and ch.logo <> "" then
        m.previewLogo.uri = ch.logo
    else
        m.previewLogo.uri = ""
    end if
end sub

sub buildCatalogueContent()
    cats = getCategoryDefs()
    m.catalogueData = []
    m.catalogueLabels = []
    m.catalogueStarts = []
    for each cat in cats
        if cat.key <> "all" and cat.key <> "fav" then
            items = []
            for each ch in m.allChannels
                if LCase(toStr(ch.category)) = LCase(cat.key) then
                    items.Push(ch)
                end if
            end for
            if items.Count() > 0 then
                ' Keep the complete row model for selection and navigation;
                ' renderCatalogueContent exposes only a bounded window.
                m.catalogueData.Push(items)
                m.catalogueLabels.Push(cat.label)
                m.catalogueStarts.Push(0)
            end if
        end if
    end for
    renderCatalogueContent()
end sub

sub renderCatalogueContent()
    root = CreateObject("roSGNode", "ContentNode")
    if m.catalogueData.Count() > 0 then
        for r = 0 to m.catalogueData.Count() - 1
            items = m.catalogueData[r]
            start = m.catalogueStarts[r]
            windowSize = m.catalogueWindowSize
            if windowSize > items.Count() then windowSize = items.Count() end if
            maxStart = items.Count() - windowSize
            if maxStart < 0 then maxStart = 0 end if
            if start < 0 then start = 0 end if
            if start > maxStart then start = maxStart end if
            m.catalogueStarts[r] = start
            endIndex = start + windowSize
            if endIndex > items.Count() then endIndex = items.Count() end if

            row = root.CreateChild("ContentNode")
            row.title = m.catalogueLabels[r]
            for i = start to endIndex - 1
                ch = items[i]
                node = row.CreateChild("ContentNode")
                node.title = ch.title
                node.url = ch.url
                node.hdPosterUrl = ch.logo
                node.shortDescriptionLine2 = ch.category
                if isFav(ch.id) then
                    node.releaseDate = "fav"
                else
                    node.releaseDate = ""
                end if
            end for
        end for
    end if
    m.catalogueRows.content = root
end sub

sub updateCatalogueWindow(r as integer, globalIndex as integer)
    if r < 0 or r >= m.catalogueData.Count() then return
    items = m.catalogueData[r]
    start = m.catalogueStarts[r]
    windowSize = m.catalogueWindowSize
    if windowSize > items.Count() then windowSize = items.Count() end if
    maxStart = items.Count() - windowSize
    if maxStart < 0 then maxStart = 0 end if
    newStart = start
    edge = 2

    ' Use hysteresis so ordinary D-pad movement does not rebuild every row.
    if globalIndex < start + edge and start > 0 then
        newStart = start - m.catalogueWindowStep
        if newStart < 0 then newStart = 0 end if
    else if globalIndex >= start + windowSize - edge and start + windowSize < items.Count() then
        newStart = start + m.catalogueWindowStep
        if newStart > maxStart then newStart = maxStart end if
    end if
    if newStart <> start then
        m.catalogueWindowChanging = true
        m.catalogueStarts[r] = newStart
        renderCatalogueContent()
        ' Restore both the row and the logical channel after the content swap.
        m.catalogueRows.jumpToRowItem = [r, globalIndex - newStart]
        m.catalogueWindowChanging = false
    end if
end sub

sub updateModeView()
    if m.mode = "guide" then
        m.guideView.visible = true
        m.catalogueView.visible = false
    else
        m.guideView.visible = false
        m.catalogueView.visible = true
    end if
    updateModeButtonText()
end sub

sub setFocusZone(zone as string)
    m.focusZone = zone
    m.modeBtnBg.uri = "pkg:/images/pill_btn.png"
    m.modeBtnLabel.color = "0xFFFFFFFF"
    m.closeBtnBg.uri = "pkg:/images/pill_btn.png"
    m.closeBtnLabel.color = "0xFFFFFFFF"

    if zone = "sidebar" then
        m.catalogueRows.setFocus(false)
        m.categoryList.setFocus(true)
    else if zone = "mode" then
        m.categoryList.setFocus(false)
        m.catalogueRows.setFocus(false)
        m.modeBtnBg.uri = "pkg:/images/pill_btn_focus.png"
        m.modeBtnLabel.color = "0x09090BFF"
        m.top.setFocus(true)
    else if zone = "close" then
        m.categoryList.setFocus(false)
        m.catalogueRows.setFocus(false)
        m.closeBtnBg.uri = "pkg:/images/pill_btn_focus.png"
        m.closeBtnLabel.color = "0x09090BFF"
        m.top.setFocus(true)
    else
        m.categoryList.setFocus(false)
        if m.mode = "catalogue" then
            m.catalogueRows.setFocus(true)
        else
            m.catalogueRows.setFocus(false)
            m.top.setFocus(true)
        end if
    end if
    if m.mode = "guide" then
        renderGuideGrid()
    end if
end sub

sub onCategoryFocused()
    if m.focusZone <> "sidebar" then
        return
    end if
    idx = m.categoryList.itemFocused
    if idx >= 0 and idx < m.catDefs.Count() then
        m.selectedCategoryKey = m.catDefs[idx].key
        applyFilter()
    end if
end sub

sub onCategorySelected()
    idx = m.categoryList.itemSelected
    if idx >= 0 and idx < m.catDefs.Count() then
        m.selectedCategoryKey = m.catDefs[idx].key
        applyFilter()
    end if
    setFocusZone("grid")
end sub

sub onCatalogueFocused()
    if m.catalogueWindowChanging then return
    sel = m.catalogueRows.rowItemFocused
    if sel = invalid or sel.Count() < 2 then
        return
    end if
    r = sel[0]
    c = sel[1]
    if r >= 0 and r < m.catalogueData.Count() and r < m.catalogueStarts.Count() then
        items = m.catalogueData[r]
        globalIndex = m.catalogueStarts[r] + c
        if c < 0 or globalIndex < 0 or globalIndex >= items.Count() then return end if
        updateCatalogueWindow(r, globalIndex)
        ch = items[globalIndex]
        m.heroTitle.text = ch.title
        m.heroMeta.text = toStr(ch.category) + "  ·  " + m.region
        m.heroDesc.text = t("hero.live") + " : " + ch.title
        if ch.logo <> invalid and ch.logo <> "" then
            m.previewLogo.uri = ch.logo
        else
            m.previewLogo.uri = ""
        end if
    end if
end sub

sub onCatalogueSelected()
    if m.catalogueWindowChanging then return
    sel = m.catalogueRows.rowItemSelected
    if sel = invalid or sel.Count() < 2 then
        return
    end if
    r = sel[0]
    c = sel[1]
    if r >= 0 and r < m.catalogueData.Count() and r < m.catalogueStarts.Count() then
        items = m.catalogueData[r]
        globalIndex = m.catalogueStarts[r] + c
        if c >= 0 and globalIndex >= 0 and globalIndex < items.Count() then
            m.top.playChannel = invalid
            m.top.playChannel = items[globalIndex]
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
        m.top.requestClose = true
        return true
    end if

    ' Star (*) toggles between Guide TV and Catalogue instantly!
    if key = "options" then
        if m.mode = "guide" then
            m.mode = "catalogue"
        else
            m.mode = "guide"
        end if
        updateModeView()
        setFocusZone("grid")
        return true
    end if

    if m.focusZone = "mode" then
        if key = "OK" then
            if m.mode = "guide" then
                m.mode = "catalogue"
            else
                m.mode = "guide"
            end if
            updateModeView()
            setFocusZone("grid")
            return true
        else if key = "right" then
            setFocusZone("close")
            return true
        else if key = "down" then
            setFocusZone("grid")
            return true
        else if key = "left" then
            setFocusZone("sidebar")
            return true
        end if
        return true
    else if m.focusZone = "close" then
        if key = "OK" then
            m.top.requestClose = true
            return true
        else if key = "left" then
            setFocusZone("mode")
            return true
        else if key = "down" then
            setFocusZone("grid")
            return true
        end if
        return true
    else if m.focusZone = "sidebar" then
        if key = "right" or key = "OK" then
            setFocusZone("grid")
            return true
        else if key = "up" and m.categoryList.itemFocused = 0 then
            setFocusZone("mode")
            return true
        end if
        return false
    end if

    ' Focus is in "grid"
    if m.mode = "guide" then
        total = m.filteredChannels.Count()
        if key = "left" then
            setFocusZone("sidebar")
            return true
        else if key = "up" then
            if m.selectedRow > 0 then
                m.selectedRow = m.selectedRow - 1
                if m.selectedRow < m.scrollOffset then
                    m.scrollOffset = m.selectedRow
                end if
                renderGuideGrid()
                updateHeroFromSelection()
            else
                setFocusZone("mode")
            end if
            return true
        else if key = "down" then
            if m.selectedRow < total - 1 then
                m.selectedRow = m.selectedRow + 1
                if m.selectedRow >= m.scrollOffset + m.visibleRows then
                    m.scrollOffset = m.selectedRow - m.visibleRows + 1
                end if
                renderGuideGrid()
                updateHeroFromSelection()
            end if
            return true
        else if key = "OK" then
            if total > 0 and m.selectedRow >= 0 and m.selectedRow < total then
                m.top.playChannel = invalid
                m.top.playChannel = m.filteredChannels[m.selectedRow]
            end if
            return true
        end if
    else
        ' Catalogue mode
        if key = "left" then
            sel = m.catalogueRows.rowItemFocused
            if sel <> invalid and sel.Count() >= 2 and sel[1] = 0 then
                setFocusZone("sidebar")
                return true
            end if
        else if key = "up" then
            sel = m.catalogueRows.rowItemFocused
            if sel <> invalid and sel.Count() >= 2 and sel[0] = 0 then
                setFocusZone("mode")
                return true
            end if
        end if
    end if
    return false
end function
