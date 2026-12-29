sub init()
    m.border = m.top.findNode("border")
    m.cardBg = m.top.findNode("cardBg")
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
    fp = m.top.focusPercent
    if fp > 0.4 then
        m.border.color = "0xFFFFFFFF"
        m.cardBg.color = "0x18181BFF"
        m.title.color = "0xF4F4F5FF"
    else
        m.border.color = "0xFFFFFF14"
        m.cardBg.color = "0x111113FF"
        m.title.color = "0x8E8E93FF"
    end if
end sub
