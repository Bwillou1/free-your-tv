sub init()
    m.top.functionName = "loadChannels"
end sub

function fetchJson(url as string) as dynamic
    if url = "" then return invalid
    xfer = CreateObject("roUrlTransfer")
    xfer.SetUrl(url)
    xfer.AddHeader("Cache-Control", "no-store")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.InitClientCertificates()
    xfer.RetainBodyOnError(true)
    raw = xfer.GetToString()
    if raw = "" or raw = invalid then return invalid
    return ParseJson(raw)
end function

function isUrlDomainBlocked(url as string, blockedDomains as object) as boolean
    lower = LCase(url)
    for each dom in blockedDomains
        if dom <> "" then
            if Instr(1, lower, "://" + dom) > 0 or Instr(1, lower, "." + dom) > 0 then
                return true
            end if
        end if
    end for
    return false
end function

sub loadChannels()
    cfg = fetchJson(m.top.configUrl)

    ' Fail-closed gatekeeper: if config.json is missing, invalid, or disabled, load zero streams.
    if cfg = invalid or Type(cfg) <> "roAssociativeArray" then
        m.top.errorMessage = "Service unavailable (remote config unreachable)."
        m.top.channels = []
        return
    end if
    if cfg.enabled <> invalid and cfg.enabled = false then
        msg = "Service disabled."
        if cfg.message <> invalid and cfg.message <> "" then msg = cfg.message
        m.top.errorMessage = msg
        m.top.channels = []
        return
    end if

    apiBase = "https://iptv-org.github.io/api"
    blocklistUrls = [
        "https://iptv-org.github.io/api/blocklist.json",
        "https://bwillou1.github.io/free-your-tv/blocklist.json"
    ]
    country = m.top.country

    if cfg.apiBase <> invalid and cfg.apiBase <> "" then apiBase = cfg.apiBase
    if cfg.blocklistUrls <> invalid and Type(cfg.blocklistUrls) = "roArray" then
        blocklistUrls = cfg.blocklistUrls
    end if
    if country = "" and cfg.defaultCountry <> invalid then country = cfg.defaultCountry

    blockedChannels = {}
    blockedDomains = []
    for each bUrl in blocklistUrls
        bData = fetchJson(bUrl)
        if bData = invalid and Instr(1, bUrl, "free-your-tv") > 0 then
            ' Fail-closed if the repository's own blocklist was removed.
            m.top.errorMessage = "Service unavailable (remote blocklist removed)."
            m.top.channels = []
            return
        end if
        if bData <> invalid and Type(bData) = "roArray" then
            for each entry in bData
                if Type(entry) = "roAssociativeArray" then
                    if entry.killSwitch <> invalid and entry.killSwitch = true then
                        msg = "Access suspended."
                        if entry.reason <> invalid and entry.reason <> "" then msg = entry.reason
                        m.top.errorMessage = msg
                        m.top.channels = []
                        return
                    else if entry.channel <> invalid then
                        blockedChannels[LCase(entry.channel)] = true
                    else if entry.domain <> invalid then
                        blockedDomains.Push(LCase(entry.domain))
                    end if
                else if Type(entry) = "roString" or Type(entry) = "String" then
                    blockedChannels[LCase(entry)] = true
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

    ' Build HTTPS stream map excluding blocklisted channels and domains
    streamMap = {}
    for each st in streamsData
        if st.channel <> invalid and st.url <> invalid then
            chId = LCase(st.channel)
            if not blockedChannels.DoesExist(chId) and Left(st.url, 8) = "https://" then
                if not isUrlDomainBlocked(st.url, blockedDomains) then
                    if not streamMap.DoesExist(chId) then
                        streamMap[chId] = st.url
                    end if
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
                nameKey = LCase(ch.name)
                if not blockedChannels.DoesExist(chKey) and not blockedChannels.DoesExist(nameKey) and streamMap.DoesExist(chKey) then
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
