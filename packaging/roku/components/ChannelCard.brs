sub init()
    m.border = m.top.findNode("border")
    m.cardBg = m.top.findNode("cardBg")
    m.numBadge = m.top.findNode("numBadge")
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
    if item.shortDescriptionLine1 <> invalid then
        m.numBadge.text = item.shortDescriptionLine1
    end if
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
        m.title.color = "0xFFFFFFFF"
    else
        m.border.color = "0xFFFFFF18"
        m.cardBg.color = "0x111113EE"
        m.title.color = "0xD4D4D8FF"
    end if
end sub
