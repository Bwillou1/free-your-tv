sub init()
    m.status = m.top.findNode("status")
    m.channelList = m.top.findNode("channelList")
    m.videoPlayer = m.top.findNode("videoPlayer")
    m.items = []

    m.channelList.observeField("itemSelected", "onChannelSelected")
    m.videoPlayer.observeField("state", "onVideoStateChanged")
    m.channelList.setFocus(true)

    m.fetchTask = CreateObject("roSGNode", "FetchTask")
    m.fetchTask.observeField("channels", "onChannelsLoaded")
    m.fetchTask.control = "RUN"
end sub

sub onChannelsLoaded()
    channels = m.fetchTask.channels
    if channels = invalid or channels.Count() = 0 then
        err = m.fetchTask.errorMessage
        if err = "" then err = "No active channels found."
        m.status.text = err
        return
    end if

    m.items = channels
    root = CreateObject("roSGNode", "ContentNode")
    for each ch in channels
        node = root.CreateChild("ContentNode")
        node.title = ch.title
        node.url = ch.url
    end for
    m.channelList.content = root
    m.status.text = Str(channels.Count()).Trim() + " live channels ready (OK to play, Back to list)"
    m.channelList.setFocus(true)
end sub

sub onChannelSelected()
    idx = m.channelList.itemSelected
    if idx < 0 or idx >= m.items.Count() then return

    ch = m.items[idx]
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
            m.status.text = "Access restricted or DRM-protected stream stopped."
        else
            m.status.text = "Stream unavailable. Pick another channel."
        end if
        m.channelList.setFocus(true)
    end if
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if key = "back" and m.videoPlayer.visible then
        m.videoPlayer.control = "stop"
        m.videoPlayer.visible = false
        m.channelList.setFocus(true)
        return true
    end if
    return false
end function
