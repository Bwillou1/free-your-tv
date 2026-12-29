'  ============================================================
'  ChannelCard.brs - Unified dock tile (channel + shortcut).
'   - Channel tile: rounded card_bg/card_focus frame with logo,
'     name below, FAV badge, and smooth scale zoom on focus.
'   - Shortcut tile (wordmark): app name on its brandColor.
'  ============================================================

sub init()
    m.cardGroup = m.top.findNode("cardGroup")
    m.bgPoster = m.top.findNode("bgPoster")
    m.brandBg = m.top.findNode("brandBg")
    m.focusBorder = m.top.findNode("focusBorder")
    m.favBadge = m.top.findNode("favBadge")
    m.logo = m.top.findNode("logo")
    m.fallbackTitle = m.top.findNode("fallbackTitle")
    m.wordmark = m.top.findNode("wordmark")
    m.title = m.top.findNode("title")
    m.isShortcut = false
    m.logo.observeField("loadStatus", "onLogoStatus")
end sub

sub onContentChanged()
    item = m.top.itemContent
    if item = invalid then
        return
    end if

    ' Shortcut (web/TV) tile: wordmark on brandColor.
    if item.hasField("brandColor") and item.brandColor <> invalid then
        m.isShortcut = true
        m.bgPoster.visible = false
        m.brandBg.visible = true
        m.logo.visible = false
        m.fallbackTitle.visible = false
        m.title.visible = false
        m.favBadge.visible = false
        m.wordmark.visible = true
        m.wordmark.text = item.title
        m.brandBg.color = item.brandColor
        text = "0xFFFFFFFF"
        if item.hasField("textColor") and item.textColor <> invalid then
            text = item.textColor
        end if
        m.wordmark.color = text
        return
    end if

    ' Channel tile.
    m.isShortcut = false
    m.brandBg.visible = false
    m.bgPoster.visible = true
    m.wordmark.visible = false
    m.title.text = item.title
    m.fallbackTitle.text = item.title
    m.favBadge.visible = (item.releaseDate = "fav")

    if item.hdPosterUrl <> invalid and item.hdPosterUrl <> "" then
        m.logo.uri = item.hdPosterUrl
        m.logo.visible = true
        m.fallbackTitle.visible = false
    else
        m.logo.uri = ""
        m.logo.visible = false
        m.fallbackTitle.visible = true
    end if
    m.title.visible = true
end sub

sub onLogoStatus()
    if m.logo.loadStatus = "failed" then
        m.logo.visible = false
        m.fallbackTitle.visible = true
    else if m.logo.loadStatus = "ready" then
        m.logo.visible = true
        m.fallbackTitle.visible = false
    end if
end sub

sub onFocusChanged()
    p = m.top.focusPercent
    if p < 0 then
        p = 0
    else if p > 1 then
        p = 1
    end if
    m.cardGroup.scale = [1.0, 1.0]
    m.focusBorder.visible = (p > 0.35)

    if m.isShortcut then
        m.wordmark.color = "0xFFFFFFFF"
        return
    end if
    if p > 0.35 then
        m.bgPoster.uri = "pkg:/images/card_focus.png"
        m.title.color = "0xFFFFFFFF"
    else
        m.bgPoster.uri = "pkg:/images/card_bg.png"
        m.title.color = "0xA1A1AAFF"
    end if
end sub
