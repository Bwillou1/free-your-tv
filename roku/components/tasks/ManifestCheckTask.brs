'  ============================================================
'  ManifestCheckTask.brs - Live #EXTM3U verification for a stream.
'  1:1 port of src/core/streamChecker.ts:checkManifest():
'    - fetch the HLS playlist
'    - require it to start with #EXTM3U
'    - reject encrypted/DRM key tags (inspectHlsManifest)
'  Runs off the UI thread inside a <Task> node.
'  ============================================================

sub init()
    m.top.functionName = "run"
end sub

sub run()
    m.top.ok = false
    m.top.reason = ""
    url = m.top.url
    if url = "" or url = invalid then
        m.top.reason = "invalid"
        return
    end if

    if not isGateEnabled() then
        m.top.reason = "blocklist"
        return
    end if

    ' Destination policy (F2): validate before any request is issued.
    if not isAllowedStreamDestinationUrl(url) then
        m.top.reason = "destination"
        return
    end if

    xfer = CreateObject("roUrlTransfer")
    xfer.SetUrl(url)
    xfer.AddHeader("Cache-Control", "no-store")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.RetainBodyOnError(true)
    raw = xfer.GetToString()
    if raw = invalid or raw = "" then
        m.top.reason = "network"
        return
    end if

    statusCode = xfer.GetResponseCode()
    if statusCode < 200 or statusCode > 299 then
        m.top.reason = "http"
        return
    end if

    ' Re-validate if the transfer followed a redirect to a new URL.
    finalUrl = xfer.GetUrl()
    if finalUrl <> invalid and finalUrl <> "" and finalUrl <> url then
        if not isAllowedStreamDestinationUrl(finalUrl) then
            m.top.reason = "destination"
            return
        end if
    end if

    trimmed = LCase(trimStr(raw))
    if Left(trimmed, 7) <> "#extm3u" then
        m.top.reason = "not-m3u"
        return
    end if

    ' Inspect for encryption/DRM key tags.
    enc = inspectHlsManifest(raw)
    if enc <> "" then
        m.top.reason = enc
        return
    end if

    m.top.ok = true
end sub
