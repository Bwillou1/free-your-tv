'  ============================================================
'  EpgTask.brs - TV guide strip data (now + next programme).
'  Port of src/core/epg.ts + src/ui/EpgStrip.ts for the home guide
'  strip. Fetches the region XMLTV source from config.json and
'  extracts the current + next programme for the focused channel.
'  No video streams: EPG is metadata only.
'  ============================================================

sub init()
    m.top.functionName = "run"
end sub

sub run()
    m.top.status = "loading"
    m.top.nowTitle = ""
    m.top.nextTitle = ""
    m.top.nextTime = ""

    rawCfg = ReadAsciiFile("pkg:/data/config.json")
    cfg = invalid
    if rawCfg <> invalid and rawCfg <> "" then
        cfg = ParseJson(rawCfg)
    end if
    if cfg = invalid or Type(cfg) <> "roAssociativeArray" then
        m.top.status = "error"
        return
    end if

    country = UCase(m.top.country)
    if country = "" then
        country = "CA"
    end if
    chId = m.top.channelId

    url = ""
    epgUrls = cfg.epgBrowserUrls
    if Type(epgUrls) = "roAssociativeArray" and epgUrls.DoesExist(country) then
        url = toStr(epgUrls[country])
    else if cfg.epgTemplate <> invalid then
        url = replaceAll(toStr(cfg.epgTemplate), "{COUNTRY}", country)
    end if
    if url = "" then
        m.top.status = "error"
        return
    end if

    xfer = CreateObject("roUrlTransfer")
    xfer.SetUrl(url)
    xfer.AddHeader("Cache-Control", "no-store")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.RetainBodyOnError(true)
    raw = xfer.GetToString()
    if raw = invalid or raw = "" then
        m.top.status = "error"
        return
    end if

    programmes = parseXmltvForChannel(raw, chId)
    m.top.status = "ready"
    if programmes.Count() = 0 then
        m.top.nowTitle = ""
        m.top.nextTitle = ""
        m.top.nextTime = ""
        return
    end if

    m.top.nowTitle = programmes[0].title
    if programmes.Count() > 1 then
        m.top.nextTitle = programmes[1].title
        m.top.nextTime = formatXmltvTime(programmes[1].start)
    end if
end sub

' Extract programmes (title + start) for a channel from an XMLTV document.
function parseXmltvForChannel(raw as string, chId as string) as object
    result = []
    if raw = "" or raw = invalid then
        return result
    end if
    ' Normalize channel id matching: XMLTV uses tvg-id / channel attrs.
    target = LCase(trimStr(chId))
    if target = "" then
        return result
    end if

    ' Walk <programme ...> ... </programme> blocks.
    cursor = 1
    done = false
    while not done
        startP = InStr(cursor, raw, "<programme")
        if startP = 0 then
            done = true
        else
            endP = InStr(startP, raw, "</programme>")
            if endP = 0 then
                done = true
            else
                block = Mid(raw, startP, endP - startP)
                cursor = endP + 13

                chAttr = extractXmltvAttr(block, "channel")
                tvgId = extractXmltvAttr(block, "tvg-id")
                if chAttr <> "" or tvgId <> "" then
                    match = false
                    if LCase(trimStr(chAttr)) = target then
                        match = true
                    else if LCase(trimStr(tvgId)) = target then
                        match = true
                    else
                        ' Some XMLTV match by channel id suffix.
                        if InStr(1, LCase(trimStr(chAttr)), target) > 0 then
                            match = true
                        end if
                    end if
                    if match then
                        title = extractXmltvTag(block, "title")
                        if title <> "" then
                            startTime = extractXmltvAttr(block, "start")
                            result.Push({ title: title, start: startTime })
                            if result.Count() >= 2 then
                                done = true
                            end if
                        end if
                    end if
                end if
            end if
        end if
    end while
    return result
end function

function extractXmltvAttr(block as string, name as string) as string
    quote = Chr(34)
    q1 = InStr(1, block, name + "=" + quote)
    if q1 > 0 then
        start = q1 + Len(name) + 2
        endq = InStr(start, block, quote)
        if endq > 0 then
            return trimStr(Mid(block, start, endq - start))
        end if
    end if
    return ""
end function

function extractXmltvTag(block as string, tag as string) as string
    openTag = "<" + tag
    closeTag = "</" + tag + ">"
    o = InStr(1, block, openTag)
    if o = 0 then
        return ""
    end if
    gt = InStr(o, block, ">")
    if gt = 0 then
        return ""
    end if
    c = InStr(gt + 1, block, closeTag)
    if c = 0 then
        return ""
    end if
    return trimStr(Mid(block, gt + 1, c - gt - 1))
end function

' Format an XMLTV "YYYYMMDDHHMMSS +0000" timestamp as "HH:MM".
function formatXmltvTime(stamp as string) as string
    if stamp = "" or Len(stamp) < 12 then
        return ""
    end if
    hh = Mid(stamp, 9, 2)
    mm = Mid(stamp, 11, 2)
    return hh + ":" + mm
end function
