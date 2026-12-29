'  ============================================================
'  PairingScene.brs - QR code & pairing code modal.
'  Displays a scannable QR code for phone-to-TV pairing plus
'  the short pairing code and localized instructions.
'  ============================================================

sub init()
    m.overlay = m.top.findNode("overlay")
    m.panel = m.top.findNode("panel")
    m.title = m.top.findNode("title")
    m.subtitle = m.top.findNode("subtitle")
    m.qrFrame = m.top.findNode("qrFrame")
    m.qrPoster = m.top.findNode("qrPoster")
    m.codeBox = m.top.findNode("codeBox")
    m.codeLabel = m.top.findNode("codeLabel")
    m.codeValue = m.top.findNode("codeValue")
    m.status = m.top.findNode("status")
    m.urlHint = m.top.findNode("urlHint")
    m.closeList = m.top.findNode("closeList")

    m.closeList.observeField("itemSelected", "onCloseSelected")
end sub

sub open(pairToken as string, remoteUrl as string, localeCode = "fr" as string)
    setLocale(localeCode)
    m.title.text = t("pairing.title")
    m.subtitle.text = t("pairing.subtitle")
    m.codeLabel.text = t("pairing.session")

    ' Normalize short pairing code (uppercase, dashed).
    clean = replaceAll(pairToken, "-", "")
    clean = replaceAll(clean, "_", "")
    clean = replaceAll(clean, " ", "")
    clean = UCase(clean)
    if Len(clean) > 6 then
        clean = Left(clean, 6)
    end if
    if Len(clean) = 6 then
        m.codeValue.text = Left(clean, 3) + "-" + Mid(clean, 4, 3)
    else
        m.codeValue.text = clean
    end if

    pairLink = remoteUrl + "?pair=" + clean
    m.urlHint.text = pairLink
    m.status.text = t("pairing.status.waiting")

    ' Pure BrightScript URL encoding (roUrlTransfer cannot be created on the render thread).
    encoded = replaceAll(pairLink, "%", "%25")
    encoded = replaceAll(encoded, ":", "%3A")
    encoded = replaceAll(encoded, "/", "%2F")
    encoded = replaceAll(encoded, "?", "%3F")
    encoded = replaceAll(encoded, "=", "%3D")
    encoded = replaceAll(encoded, "&", "%26")
    m.qrPoster.uri = "https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=0&data=" + encoded

    root = CreateObject("roSGNode", "ContentNode")
    node = root.CreateChild("ContentNode")
    node.title = t("pairing.close")
    m.closeList.content = root

    m.overlay.visible = true
    m.panel.visible = true
    m.title.visible = true
    m.subtitle.visible = true
    m.qrFrame.visible = true
    m.qrPoster.visible = true
    m.codeBox.visible = true
    m.codeLabel.visible = true
    m.codeValue.visible = true
    m.status.visible = true
    m.urlHint.visible = true
    m.closeList.visible = true
    m.closeList.setFocus(true)

    m.remoteUrl = pairLink
end sub

sub openUrlQr(titleText as string, subtitleText as string, targetUrl as string, badgeLabel as string, badgeValue as string, localeCode = "fr" as string)
    setLocale(localeCode)
    m.title.text = titleText
    m.subtitle.text = subtitleText
    m.codeLabel.text = badgeLabel
    m.codeValue.text = badgeValue
    m.urlHint.text = targetUrl
    m.status.text = "MIT License  ·  Zero ads  ·  Zero trackers"

    encoded = replaceAll(targetUrl, "%", "%25")
    encoded = replaceAll(encoded, ":", "%3A")
    encoded = replaceAll(encoded, "/", "%2F")
    encoded = replaceAll(encoded, "?", "%3F")
    encoded = replaceAll(encoded, "=", "%3D")
    encoded = replaceAll(encoded, "&", "%26")
    m.qrPoster.uri = "https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=0&data=" + encoded

    root = CreateObject("roSGNode", "ContentNode")
    node = root.CreateChild("ContentNode")
    node.title = t("pairing.close")
    m.closeList.content = root

    m.overlay.visible = true
    m.panel.visible = true
    m.title.visible = true
    m.subtitle.visible = true
    m.qrFrame.visible = true
    m.qrPoster.visible = true
    m.codeBox.visible = true
    m.codeLabel.visible = true
    m.codeValue.visible = true
    m.status.visible = true
    m.urlHint.visible = true
    m.closeList.visible = true
    m.closeList.setFocus(true)
end sub

sub close()
    m.overlay.visible = false
    m.panel.visible = false
    m.title.visible = false
    m.subtitle.visible = false
    m.qrFrame.visible = false
    m.qrPoster.visible = false
    m.codeBox.visible = false
    m.codeLabel.visible = false
    m.codeValue.visible = false
    m.status.visible = false
    m.urlHint.visible = false
    m.closeList.visible = false
    m.top.requestClose = true
end sub

sub onCloseSelected()
    close()
end sub

function handleKey(key as string, press as boolean) as boolean
    return onKeyEvent(key, press)
end function

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then
        return false
    end if
    if key = "back" then
        close()
        return true
    end if
    return false
end function
