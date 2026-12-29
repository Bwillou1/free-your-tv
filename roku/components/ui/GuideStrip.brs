'  ============================================================
'  GuideStrip.brs - Floating TV guide strip above the dock.
'  Mirrors the web .player-mini-guide / EpgStrip: GUIDE TV badge,
'  LIVE now-programme, next programme + time, and the "Open guide"
'  pill button. Focus swaps the frosted background.
'  ============================================================

sub init()
    m.bg = m.top.findNode("bg")
    m.badge = m.top.findNode("badge")
    m.nowTag = m.top.findNode("nowTag")
    m.nowTitleLbl = m.top.findNode("nowTitle")
    m.nextTime = m.top.findNode("nextTime")
    m.nextTitleLbl = m.top.findNode("nextTitle")
    m.pill = m.top.findNode("pill")
    m.pillLabel = m.top.findNode("pillLabel")
    m.badge.text = t("epg.title")
    m.nowTag.text = t("hero.live")
    m.pillLabel.text = guidePillLabel()
end sub

sub setGuideLocale(code as string)
    setLocale(code)
    m.badge.text = t("epg.title")
    m.nowTag.text = t("hero.live")
    m.pillLabel.text = guidePillLabel()
end sub

function guidePillLabel() as string
    loc = getLocale()
    if loc = "fr" then
        return "Ouvrir le guide"
    else if loc = "es" then
        return "Abrir guía"
    else if loc = "de" then
        return "Guide öffnen"
    else
        return "Open guide"
    end if
end function

sub onFocusedChanged()
    if m.top.focused then
        m.bg.uri = "pkg:/images/guide_strip_focus.png"
        m.pill.uri = "pkg:/images/pill_btn_focus.png"
        m.pillLabel.color = "0x09090BFF"
    else
        m.bg.uri = "pkg:/images/guide_strip.png"
        m.pill.uri = "pkg:/images/pill_btn.png"
        m.pillLabel.color = "0xFFFFFFFF"
    end if
end sub

sub applyData()
    m.nowTitleLbl.text = m.top.nowTitle
    if m.top.nextTitle <> "" then
        m.nextTitleLbl.text = m.top.nextTitle
        m.nextTime.text = m.top.nextTime
    else
        m.nextTitleLbl.text = ""
        m.nextTime.text = ""
    end if
end sub
