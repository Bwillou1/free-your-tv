sub init()
    m.top.functionName = "loadChannels"
end sub

function fetchJson(url as string) as dynamic
    if url = "" then return invalid
    xfer = CreateObject("roUrlTransfer")
    xfer.SetUrl(url)
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.InitClientCertificates()
    xfer.RetainBodyOnError(true)
    raw = xfer.GetToString()
    if raw = "" or raw = invalid then return invalid
    return ParseJson(raw)
end function

sub loadChannels()
    cfg = fetchJson(m.top.configUrl)
    apiBase = "https://iptv-org.github.io/api"
    blocklistUrls = [
        "https://iptv-org.github.io/api/blocklist.json",
        "https://bwillou1.github.io/free-your-tv/blocklist.json"
    ]
    country = m.top.country

    if cfg <> invalid then
        if cfg.apiBase <> invalid and cfg.apiBase <> "" then apiBase = cfg.apiBase
        if cfg.blocklistUrls <> invalid and Type(cfg.blocklistUrls) = "roArray" then
            blocklistUrls = cfg.blocklistUrls
        end if
        if country = "" and cfg.defaultCountry <> invalid then country = cfg.defaultCountry
    end if

    blocked = {}
    for each bUrl in blocklistUrls
        bData = fetchJson(bUrl)
        if bData <> invalid and Type(bData) = "roArray" then
            for each entry in bData
                if Type(entry) = "roAssociativeArray" and entry.channel <> invalid then
                    blocked[LCase(entry.channel)] = true
                else if Type(entry) = "roString" or Type(entry) = "String" then
                    blocked[LCase(entry)] = true
                end if
            end for
        end if
    end for

    channelsData = fetchJson(apiBase + "/channels.json")
    streamsData = fetchJson(apiBase + "/streams.json")

    if channelsData = invalid or streamsData = invalid then
        m.top.errorMessage = "Unable to reach public channel directory."
        m.top.channels = []
        return
    end if

    ' Build HTTPS stream map for non-blocklisted channels
    streamMap = {}
    for each st in streamsData
        if st.channel <> invalid and st.url <> invalid then
            chId = LCase(st.channel)
            if not blocked.DoesExist(chId) and Left(st.url, 8) = "https://" then
                if not streamMap.DoesExist(chId) then
                    streamMap[chId] = st.url
                end if
            end if
        end if
    end for

    ' Collect up to 60 active channels for the selected country (RAM-safe for Roku)
    results = []
    targetCountry = UCase(country)
    for each ch in channelsData
        if results.Count() >= 60 then exit for
        if ch.id <> invalid and ch.name <> invalid and ch.country <> invalid then
            if UCase(ch.country) = targetCountry then
                chKey = LCase(ch.id)
                if not blocked.DoesExist(chKey) and streamMap.DoesExist(chKey) then
                    results.Push({
                        id: ch.id,
                        title: ch.name,
                        url: streamMap[chKey]
                    })
                end if
            end if
        end if
    end for

    m.top.channels = results
end sub
