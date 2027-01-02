'  ============================================================
'  PairingScene.brs - Pairing / info modal.
'
'  SECURITY (F4): phone pairing is DISABLED on Roku until a local
'  QR-code generator and the full web pairing protocol (complete
'  token, NIP-44, strict TTL, on-TV consent) are available here.
'  No pairing secret, session identifier, or any other URL is ever
'  sent to a third-party QR service, and no secret is truncated
'  into a short code. The modal only shows an explanation plus the
'  public remote URL (which contains no credential).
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
    ' pairToken/remoteUrl are accepted for call-site compatibility but the
    ' token is intentionally never displayed, truncated, encoded into a QR
    ' code, or sent anywhere while Roku pairing is disabled.
    setLocale(localeCode)
    m.title.text = t("pairing.title")
    m.subtitle.text = t("pairing.unavailableHint")
    m.codeLabel.text = t("pairing.session")
    m.codeValue.text = t("pairing.unavailable")
    m.status.text = t("pairing.unavailable")
    m.urlHint.text = remoteUrl
    m.qrPoster.uri = ""
    m.qrPoster.visible = false
    m.qrFrame.visible = false

    root = CreateObject("roSGNode", "ContentNode")
    node = root.CreateChild("ContentNode")
    node.title = t("pairing.close")
    m.closeList.content = root

    m.overlay.visible = true
    m.panel.visible = true
    m.title.visible = true
    m.subtitle.visible = true
    m.codeBox.visible = true
    m.codeLabel.visible = true
    m.codeValue.visible = true
    m.status.visible = true
    m.urlHint.visible = true
    m.closeList.visible = true
    m.closeList.setFocus(true)
end sub

sub openUrlQr(titleText as string, subtitleText as string, targetUrl as string, badgeLabel as string, badgeValue as string, localeCode = "fr" as string)
    setLocale(localeCode)
    m.title.text = titleText
    m.subtitle.text = subtitleText
    m.codeLabel.text = badgeLabel
    m.codeValue.text = badgeValue
    m.urlHint.text = targetUrl
    m.status.text = "MIT License  ·  Zero ads  ·  Zero trackers"

    ' No third-party QR generation (F4): show the public URL as text only.
    m.qrPoster.uri = ""
    m.qrPoster.visible = false
    m.qrFrame.visible = false

    root = CreateObject("roSGNode", "ContentNode")
    node = root.CreateChild("ContentNode")
    node.title = t("pairing.close")
    m.closeList.content = root

    m.overlay.visible = true
    m.panel.visible = true
    m.title.visible = true
    m.subtitle.visible = true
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
