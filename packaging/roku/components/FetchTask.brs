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

function priorityScore(name as string, chId as string) as integer
    n = LCase(name + " " + chId)
    if Instr(1, n, "ici radio-canada") > 0 or Instr(1, n, "cbft") > 0 or Instr(1, n, "cbvt") > 0 then return 100
    if Instr(1, n, "ici rdi") > 0 then return 98
    if Instr(1, n, "lcn") > 0 then return 96
    if Instr(1, n, "tva") > 0 then return 95
    if Instr(1, n, "savoir media") > 0 or Instr(1, n, "savoir") > 0 then return 93
    if Instr(1, n, "tv5") > 0 then return 92
    if Instr(1, n, "cbc news") > 0 or Instr(1, n, "cbc television") > 0 then return 88
    if Instr(1, n, "ctv") > 0 then return 86
    if Instr(1, n, "cp24") > 0 then return 84
    if Instr(1, n, "bnn bloomberg") > 0 then return 82
    if Instr(1, n, "weather network") > 0 then return 80
    if Instr(1, n, "tsn") > 0 or Instr(1, n, "sports") > 0 or Instr(1, n, "fight network") > 0 then return 76
    if Instr(1, n, "love nature") > 0 or Instr(1, n, "naturetime") > 0 or Instr(1, n, "wild tv") > 0 then return 72
    if Instr(1, n, "stingray") > 0 or Instr(1, n, "qello") > 0 then return 68
    if Instr(1, n, "knowledge") > 0 or Instr(1, n, "tvokids") > 0 or Instr(1, n, "kidoodle") > 0 then return 66
    return 10
end function

function classifyCategory(name as string, cats as dynamic) as string
    n = LCase(name)
    if cats <> invalid and Type(cats) = "roArray" then
        for each c in cats
            cl = LCase(c)
            if cl = "news" then return "Infos"
            if cl = "sports" then return "Sport"
            if cl = "music" then return "Musique"
            if cl = "movies" or cl = "classic" then return "Cinema"
            if cl = "kids" or cl = "animation" then return "Jeunesse"
            if cl = "documentary" or cl = "science" or cl = "education" then return "Docs"
        end for
    end if
    if Instr(1, n, "news") > 0 or Instr(1, n, "rdi") > 0 or Instr(1, n, "lcn") > 0 or Instr(1, n, "cp24") > 0 or Instr(1, n, "weather") > 0 then return "Infos"
    if Instr(1, n, "sport") > 0 or Instr(1, n, "tsn") > 0 or Instr(1, n, "fight") > 0 or Instr(1, n, "game+") > 0 then return "Sport"
    if Instr(1, n, "stingray") > 0 or Instr(1, n, "music") > 0 or Instr(1, n, "qello") > 0 or Instr(1, n, "jazz") > 0 then return "Musique"
    if Instr(1, n, "kid") > 0 or Instr(1, n, "tvo") > 0 then return "Jeunesse"
    if Instr(1, n, "nature") > 0 or Instr(1, n, "savoir") > 0 or Instr(1, n, "wild") > 0 then return "Docs"
    return "Generaliste"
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
    logosData = fetchJson(apiBase + "/logos.json")

    if channelsData = invalid or streamsData = invalid then
        m.top.errorMessage = "Unable to reach public channel directory."
        m.top.channels = []
        return
    end if

    logoMap = {}
    if logosData <> invalid and Type(logosData) = "roArray" then
        for each lg in logosData
            if lg.channel <> invalid and lg.url <> invalid then
                lKey = LCase(lg.channel)
                if not logoMap.DoesExist(lKey) and Left(lg.url, 8) = "https://" then
                    logoMap[lKey] = lg.url
                end if
            end if
        end for
    end if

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

    candidates = []
    targetCountry = UCase(country)
    for each ch in channelsData
        if ch.id <> invalid and ch.name <> invalid and ch.country <> invalid then
            if UCase(ch.country) = targetCountry then
                chKey = LCase(ch.id)
                nameKey = LCase(ch.name)
                if not blockedChannels.DoesExist(chKey) and not blockedChannels.DoesExist(nameKey) and streamMap.DoesExist(chKey) then
                    logoUrl = ""
                    if logoMap.DoesExist(chKey) then logoUrl = logoMap[chKey]
                    candidates.Push({
                        id: ch.id,
                        title: ch.name,
                        url: streamMap[chKey],
                        logo: logoUrl,
                        category: classifyCategory(ch.name, ch.categories),
                        score: priorityScore(ch.name, ch.id)
                    })
                end if
            end if
        end if
    end for

    ' Simple selection sort by priorityScore descending (keep top 60 for Roku RAM)
    count = candidates.Count()
    for i = 0 to count - 2
        bestIdx = i
        for j = i + 1 to count - 1
            if candidates[j].score > candidates[bestIdx].score then
                bestIdx = j
            end if
        end for
        if bestIdx <> i then
            tmp = candidates[i]
            candidates[i] = candidates[bestIdx]
            candidates[bestIdx] = tmp
        end if
    end for

    results = []
    limit = 60
    if count < limit then limit = count
    for i = 0 to limit - 1
        results.Push(candidates[i])
    end for

    m.top.channels = results
end sub
