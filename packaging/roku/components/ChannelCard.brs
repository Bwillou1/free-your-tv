sub init()
    m.bgImg = m.top.findNode("bgImg")
    m.favBadge = m.top.findNode("favBadge")
    m.logo = m.top.findNode("logo")
    m.fallbackTitle = m.top.findNode("fallbackTitle")
    m.title = m.top.findNode("title")
    m.logo.observeField("loadStatus", "onLogoStatus")
end sub

sub onContentChanged()
    item = m.top.itemContent
    if item = invalid then return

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
    if m.top.focusPercent > 0.4 then
        m.bgImg.uri = "pkg:/images/card_focus.png"
        m.title.color = "0xFFFFFFFF"
    else
        m.bgImg.uri = "pkg:/images/card_bg.png"
        m.title.color = "0xA1A1AAFF"
    end if
end sub
