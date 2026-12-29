'  ============================================================
'  OsdBar.brs - Minimal OSD badge (numeric zap + player status).
'  Mirrors tv.css .player-zap-osd: a frosted rounded badge that
'  briefly shows a channel number or status text.
'  ============================================================

sub init()
    m.bg = m.top.findNode("bg")
    m.label = m.top.findNode("label")
    m.top.observeField("visible", "onVisibleChanged")
end sub

sub onVisibleChanged()
    if m.top.visible then
        m.bg.visible = true
        m.label.visible = true
        m.label.text = m.top.text
    else
        m.bg.visible = false
        m.label.visible = false
    end if
end sub

sub onTextChanged()
    if m.top.visible then
        m.label.text = m.top.text
    end if
end sub
