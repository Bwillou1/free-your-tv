'  ============================================================
'  FetchTask.brs - Async catalog loader + security pipeline.
'  1:1 port of the TV-side loading logic:
'    - src/core/iptvClient.ts (loadCatalogSnapshot)
'    - src/streams/streamGuard.ts (blocklist sync, getStreamRejection)
'    - src/core/iptvApi.ts (getCandidateChannelsByRegion, ranking)
'    - src/config/priorityChannels.ts (priority boost)
'  All network calls use roUrlTransfer with the CA bundle.
'  No stream URL is ever hardcoded: everything is dynamic JSON.
'  The remote config.json is the security-policy base (loaded first).
'  ============================================================

' Remote config URL: the hosted config.json is the live security policy.
' Edits there propagate to every TV without reinstalling the app.
function getConfigUrl() as string
    return "https://bwillou1.github.io/free-your-tv/config.json"
end function

sub init()
    m.top.functionName = "run"
    m.top.status = "loading"
    m.top.channels = []
    m.top.weatherText = ""
    m.top.errorMessage = ""
end sub

function fetchJson(url as string) as dynamic
    if url = "" then
        return invalid
    end if
    xfer = CreateObject("roUrlTransfer")
    xfer.SetUrl(url)
    xfer.AddHeader("Cache-Control", "no-store")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.RetainBodyOnError(true)
    raw = xfer.GetToString()
    if raw = "" or raw = invalid then
        return invalid
    end if
    return ParseJson(raw)
end function

function fetchText(url as string) as string
    if url = "" then
        return ""
    end if
    xfer = CreateObject("roUrlTransfer")
    xfer.SetUrl(url)
    xfer.AddHeader("Cache-Control", "no-store")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.RetainBodyOnError(true)
    raw = xfer.GetToString()
    if raw = invalid then
        return ""
    end if
    return raw
end function

' ---- Weather (src/core/weather.ts / fetchRegionWeather) ----
function fetchWeather(country as string) as string
    coords = {
        CA: { lat: "45.5017", lon: "-73.5673" },
        US: { lat: "40.7128", lon: "-74.0060" },
        MX: { lat: "19.4326", lon: "-99.1332" },
        FR: { lat: "48.8566", lon: "2.3522" },
        BE: { lat: "50.8503", lon: "4.3517" },
        CH: { lat: "46.9480", lon: "7.4474" },
        GB: { lat: "51.5074", lon: "-0.1278" },
        DE: { lat: "52.5200", lon: "13.4050" },
        AT: { lat: "48.2082", lon: "16.3738" },
        ES: { lat: "40.4168", lon: "-3.7037" }
    }
    cc = UCase(country)
    c = coords.Lookup(cc)
    if c = invalid then
        c = coords.CA
    end if
    url = "https://api.open-meteo.com/v1/forecast?latitude=" + c.lat + "&longitude=" + c.lon + "&current=temperature_2m&timezone=auto"
    data = fetchJson(url)
    if data <> invalid and data.current <> invalid and data.current.temperature_2m <> invalid then
        return toStr(Int(data.current.temperature_2m + 0.5)).Trim() + " C"
    end if
    return ""
end function

' ---- Priority boost (src/config/priorityChannels.ts: getPriorityChannelBoost) ----
function normalizeForPriority(value as string) as string
    n = LCase(value)
    n = replaceAll(n, "é", "e")
    n = replaceAll(n, "è", "e")
    n = replaceAll(n, "ê", "e")
    n = replaceAll(n, "à", "a")
    n = replaceAll(n, "â", "a")
    n = replaceAll(n, "ô", "o")
    n = replaceAll(n, "û", "u")
    n = replaceAll(n, "î", "i")
    n = replaceAll(n, "ë", "e")
    n = replaceAll(n, "ç", "c")
    n = replaceAll(n, "  ", " ")
    return trimStr(n)
end function

function getPriorityBoost(country as string, name as string) as integer
    cc = UCase(country)
    n = normalizeForPriority(name)
    ' Compact country priority lists (zero stream URLs).
    if cc = "CA" then
        list = ["ici radio-canada","ici rdi","lcn","tva","savoir media","tv5 quebec canada","tv5 unis","tele-quebec","noovo","cbc news network","cbc television","ctv","ctv 2","the weather network","cp24","bnn bloomberg","love nature","naturetime","gusto tv","tvokids","kidoodle.tv","knowledge network","homeful","tsn the ocho","fight network","wild tv","haunttv","qello concerts by stingray","stingray classica","stingray iconcerts","stingray hit list","citynews toronto","citynews vancouver","citynews calgary","citynews edmonton","cpac english","global"]
    else if cc = "US" then
        list = ["pbs","cbs news","nbc news","abc news","live now from fox","bloomberg","reuters","c-span","nasa","scripps news","dw news"]
    else if cc = "FR" then
        list = ["franceinfo","france 24","france 2","france 3","france 4","france 5","arte","bfm tv","bfm business","cnews","lci","tf1","m6","tv5 monde","lcp","public senat","gulli","l'equipe"]
    else if cc = "BE" then
        list = ["la une","tipik","la trois","ln24","rtl tvi","bx1","vrt","arte","france 24","tv5 monde"]
    else if cc = "CH" then
        list = ["rts un","rts deux","rts info","srf 1","srf info","rsi la 1","arte","tv5 monde"]
    else if cc = "GB" then
        list = ["bbc news","bbc one","bbc two","sky news","itv","channel 4","gb news","bloomberg","france 24"]
    else if cc = "DE" then
        list = ["tagesschau24","das erste","zdf","zdfinfo","3sat","arte","phoenix","dw","welt","n-tv","kika","br fernsehen","ndr","wdr","swr","mdr"]
    else if cc = "AT" then
        list = ["orf 1","orf 2","orf iii","servustv","oe24","puls 24","3sat","arte"]
    else if cc = "ES" then
        list = ["24h","canal 24 horas","la 1","la 2","rtve","antena 3","la sexta","teledeporte","tv3","canal sur","telemadrid"]
    else if cc = "MX" then
        list = ["canal once","canal 22","tv unam","milenio","adn 40","foro tv","azteca","las estrellas","imagen"]
    else
        list = []
    end if
    for i = 0 to list.Count() - 1
        keyword = list[i]
        if n = keyword or Left(n, Len(keyword) + 1) = keyword + " " or InStr(1, n, keyword) > 0 then
            boost = 500 - i * 10
            if boost < 100 then
                boost = 100
            end if
            return boost
        end if
    end for
    return 0
end function

' ---- Category classification (src/core/catalogBuilder.ts) ----
function classifyCategory(name as string, cats as dynamic) as string
    n = LCase(name)
    if cats <> invalid and Type(cats) = "roArray" then
        for each c in cats
            cl = LCase(c)
            if cl = "news" then
                return "News"
            end if
            if cl = "sports" then
                return "Sports"
            end if
            if cl = "music" then
                return "Music"
            end if
            if cl = "movies" or cl = "classic" or cl = "series" then
                return "Movies"
            end if
            if cl = "kids" or cl = "animation" then
                return "Kids"
            end if
            if cl = "documentary" or cl = "science" or cl = "education" then
                return "Docs"
            end if
        end for
    end if
    if InStr(1, n, "news") > 0 or InStr(1, n, "rdi") > 0 or InStr(1, n, "lcn") > 0 or InStr(1, n, "cp24") > 0 or InStr(1, n, "weather") > 0 then
        return "News"
    end if
    if InStr(1, n, "sport") > 0 or InStr(1, n, "tsn") > 0 or InStr(1, n, "fight") > 0 or InStr(1, n, "game+") > 0 then
        return "Sports"
    end if
    if InStr(1, n, "stingray") > 0 or InStr(1, n, "music") > 0 or InStr(1, n, "qello") > 0 or InStr(1, n, "jazz") > 0 then
        return "Music"
    end if
    if InStr(1, n, "movie") > 0 or InStr(1, n, "cinema") > 0 or InStr(1, n, "film") > 0 then
        return "Movies"
    end if
    if InStr(1, n, "kid") > 0 or InStr(1, n, "tvo") > 0 or InStr(1, n, "pbs kids") > 0 then
        return "Kids"
    end if
    if InStr(1, n, "nature") > 0 or InStr(1, n, "savoir") > 0 or InStr(1, n, "wild") > 0 then
        return "Docs"
    end if
    return "General"
end function

' ---- Main load routine ----
sub run()
    m.top.status = "loading"
    m.top.channels = []
    m.top.errorMessage = ""
    m.top.weatherText = ""

    ' 1. Load config with REMOTE-FIRST policy: fetch the live config.json
    '    from the hosted repo (the security policy base) so that edits to
    '    the remote config propagate to every TV without a reinstall. Fall
    '    back to the bundled pkg:/data/config.json if the remote is absent.
    cfg = fetchJson(getConfigUrl())
    cfgSource = "remote"
    if cfg = invalid or Type(cfg) <> "roAssociativeArray" then
        rawCfg = ReadAsciiFile("pkg:/data/config.json")
        cfg = invalid
        if rawCfg <> invalid and rawCfg <> "" then
            cfg = ParseJson(rawCfg)
        end if
        cfgSource = "local"
    end if

    ' Fail-closed gatekeeper: if config is missing/invalid/disabled, load zero streams.
    if cfg = invalid or Type(cfg) <> "roAssociativeArray" then
        m.top.errorMessage = t("channels.error")
        m.top.gateBlocked = true
        m.top.status = "error"
        m.top.channels = []
        return
    end if
    if cfg.enabled <> invalid and cfg.enabled = false then
        msg = "Service disabled."
        if cfg.message <> invalid and cfg.message <> "" then
            msg = toStr(cfg.message)
        end if
        m.top.errorMessage = msg
        m.top.gateBlocked = true
        m.top.status = "error"
        m.top.channels = []
        return
    end if

    ' 1b. Apply the declarative security policy from config.json. The rules
    '     (gate, blocklist, domains, manifest inspection) now live in the
    '     remote config and are enforced generically by security.brs.
    setSecurityPolicy(cfg)
    m.configSource = cfgSource
    if cfg.syncIntervalMinutes <> invalid then
        syncMin = Int(Val(toStr(cfg.syncIntervalMinutes)))
        if syncMin < 2 then
            syncMin = 2
        else if syncMin > 10 then
            syncMin = 10
        end if
        m.top.syncIntervalMinutes = syncMin
    end if

    ' 2. Determine API base + blocklist URLs. Prefer the policy
    '    (config.security.blocklist.urls), then the top-level cfg.blocklistUrls,
    '    then built-in defaults. The remote schema places blocklistUrls at the
    '    top level, so this ordering covers both schemas.
    ' Pinned origins (CRIT-03): config values are accepted only when they
    ' normalize to the exact allowlisted origins; anything else is ignored.
    apiBase = "https://iptv-org.github.io/api"
    rawBlocklistUrls = []
    if cfg.apiBase <> invalid and isPinnedApiBaseUrl(cfg.apiBase) then
        apiBase = "https://iptv-org.github.io/api"
    end if
    if cfg.security <> invalid and Type(cfg.security) = "roAssociativeArray" then
        if cfg.security.blocklist <> invalid and Type(cfg.security.blocklist) = "roAssociativeArray" then
            if cfg.security.blocklist.urls <> invalid and Type(cfg.security.blocklist.urls) = "roArray" then
                rawBlocklistUrls = cfg.security.blocklist.urls
            end if
        end if
    end if
    if rawBlocklistUrls.Count() = 0 and cfg.blocklistUrls <> invalid and Type(cfg.blocklistUrls) = "roArray" then
        rawBlocklistUrls = cfg.blocklistUrls
    end if
    blocklistUrls = []
    for each candidateUrl in rawBlocklistUrls
        if isPinnedBlocklistUrl(candidateUrl) then
            blocklistUrls.Push(toStr(candidateUrl))
        end if
    end for
    if blocklistUrls.Count() = 0 then
        blocklistUrls = [
            "https://iptv-org.github.io/api/blocklist.json",
            "https://bwillou1.github.io/free-your-tv/blocklist.json"
        ]
    end if

    country = m.top.country
    if country = "" and cfg.defaultCountry <> invalid then
        country = toStr(cfg.defaultCountry)
    end if
    country = sanitizeCountryCode(country)

    ' 3. Weather (non-blocking for the catalog).
    m.top.weatherText = fetchWeather(country)

    ' 4. Sync the blocklist (security.brs state).
    '    NOTE: gate state comes from the security policy (set in step 1b);
    '    do not force it here, otherwise a policy kill-switch would be overwritten.
    m.blockedDomains = []
    m.killSwitchActive = false
    m.killSwitchMessage = ""
    blockedChannels = {}
    for each bUrl in blocklistUrls
        bData = fetchJson(bUrl)
        if bData = invalid and InStr(1, bUrl, "free-your-tv") > 0 then
            m.top.errorMessage = t("channels.error")
            m.top.status = "error"
            m.top.channels = []
            return
        end if
        if bData <> invalid then
            ' JSON array format.
            entries = parseBlocklist(bData)
            bmap = buildBlockedMap(entries)
            for each k in bmap
                blockedChannels[k] = true
            end for
        end if
    end for
    if m.killSwitchActive then
        msg = "Access suspended."
        if m.killSwitchMessage <> "" then
            msg = m.killSwitchMessage
        end if
        m.top.errorMessage = msg
        m.top.gateBlocked = true
        m.top.status = "error"
        m.top.channels = []
        return
    end if

    ' 5. Load the catalog snapshot (channels, streams, logos).
    m.top.status = "verifying"
    channelsData = fetchJson(apiBase + "/channels.json")
    streamsData = fetchJson(apiBase + "/streams.json")
    logosData = fetchJson(apiBase + "/logos.json")

    if channelsData = invalid or streamsData = invalid then
        m.top.errorMessage = t("channels.error")
        m.top.status = "error"
        m.top.channels = []
        return
    end if

    ' 6. Build logo map (first https logo per channel), then free logosData.
    logoMap = {}
    if logosData <> invalid and Type(logosData) = "roArray" then
        for each lg in logosData
            if Type(lg) = "roAssociativeArray" then
                chKey = ""
                if lg.channel <> invalid then
                    chKey = LCase(trimStr(toStr(lg.channel)))
                end if
                if chKey <> "" and lg.url <> invalid and Left(toStr(lg.url), 8) = "https://" then
                    if not logoMap.DoesExist(chKey) then
                        logoMap[chKey] = toStr(lg.url)
                    end if
                end if
            end if
        end for
    end if
    logosData = invalid

    ' 7. Build stream map (first valid https stream per channel, respecting blocklist), then free streamsData.
    streamMap = {}
    for each st in streamsData
        if Type(st) = "roAssociativeArray" then
            chId = ""
            if st.channel <> invalid then
                chId = LCase(trimStr(toStr(st.channel)))
            end if
            url = ""
            if st.url <> invalid then
                url = toStr(st.url)
            end if
            if chId <> "" and url <> "" and Left(url, 8) = "https://" then
                if not blockedChannels.DoesExist(chId) then
                    if not isUrlDomainBlocked(url, m.blockedDomains) then
                        if not streamMap.DoesExist(chId) then
                            streamMap[chId] = url
                        end if
                    end if
                end if
            end if
        end if
    end for
    streamsData = invalid

    ' 8. Build candidates for the target country (metadata + policy filtering first,
    '    no blocking network checks yet so we can sort by priority first).
    candidates = []
    targetCountry = UCase(country)
    for each ch in channelsData
        if Type(ch) = "roAssociativeArray" then
            chId = ""
            if ch.id <> invalid then
                chId = toStr(ch.id)
            end if
            chName = ""
            if ch.name <> invalid then
                chName = toStr(ch.name)
            end if
            chCountry = ""
            if ch.country <> invalid then
                chCountry = toStr(ch.country)
            end if
            if chId <> "" and chName <> "" and chCountry <> "" then
                if UCase(chCountry) = targetCountry then
                    idKey = LCase(chId)
                    nameKey = LCase(chName)
                    idNorm = normalizeChannelName(chId)
                    nameNorm = normalizeChannelName(chName)
                    isBlockedId = blockedChannels.DoesExist(idKey) or blockedChannels.DoesExist(nameKey) or (idNorm <> "" and blockedChannels.DoesExist(idNorm)) or (nameNorm <> "" and blockedChannels.DoesExist(nameNorm))
                    if not isBlockedId then
                        if streamMap.DoesExist(idKey) then
                            ' Policy-driven category / country filtering.
                            catForFilter = classifyCategory(chName, ch.categories)
                            if not isCategoryBlocked(catForFilter) and not isCountryBlocked(UCase(chCountry)) then
                                logoUrl = ""
                                if logoMap.DoesExist(idKey) then
                                    logoUrl = logoMap[idKey]
                                end if
                                score = getPriorityBoost(chCountry, chName)
                                ' Category bonus (news/general/sports rank higher).
                                cat = classifyCategory(chName, ch.categories)
                                if cat = "News" then
                                    score = score + 25
                                else if cat = "Sports" or cat = "Music" or cat = "Movies" or cat = "Docs" or cat = "Kids" then
                                    score = score + 12
                                end if
                                if logoUrl <> "" then
                                    score = score + 15
                                end if
                                candidates.Push({
                                    id: chId,
                                    title: chName,
                                    country: chCountry,
                                    category: cat,
                                    logo: logoUrl,
                                    url: streamMap[idKey],
                                    score: score
                                })
                            end if
                        end if
                    end if
                end if
            end if
        end if
    end for

    channelsData = invalid
    logoMap = invalid
    streamMap = invalid

    ' 8b. Supplement with unmapped public streams (tvg-id="") from iptv-org's
    '     country playlist, matching src/core/publicPlaylists.ts (zero hardcoded
    '     video URLs). Adds channels such as Noovo Cinema/Comedies/Telerealites.
    extraChannels = fetchPublicM3uCandidates(targetCountry, blockedChannels, m.blockedDomains)
    if extraChannels <> invalid and extraChannels.Count() > 0 then
        seenUrls = {}
        seenNames = {}
        for each existing in candidates
            seenUrls[LCase(existing.url)] = true
            enorm = normalizeChannelName(existing.title)
            if enorm <> "" then
                seenNames[enorm] = true
            end if
        end for
        for each ex in extraChannels
            uKey = LCase(ex.url)
            nKey = normalizeChannelName(ex.title)
            if not seenUrls.DoesExist(uKey) and (nKey = "" or not seenNames.DoesExist(nKey)) then
                candidates.Push(ex)
                seenUrls[uKey] = true
                if nKey <> "" then
                    seenNames[nKey] = true
                end if
            end if
        end for
    end if

    ' 9. Sort by score descending BEFORE live manifest verification so priority
    '    channels (Radio-Canada, RDI, LCN, TVA, CBC, CTV, etc.) appear first.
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

    ' 10. Publish ALL valid non-blocked regional candidates immediately so the
    '     Guide & Catalogue show 100% of available channels right away (e.g. ~100+
    '     in CA instead of 3-35 while live-checking). Then verify top priority
    '     candidates and prune any dead/DRM streams from the top of the list.
    if count > 0 then
        m.top.channels = candidates
        m.top.status = "ready"
    end if

    verifiedTop = []
    maxToCheck = 24
    if count < maxToCheck then
        maxToCheck = count
    end if
    for i = 0 to maxToCheck - 1
        cand = candidates[i]
        idKey = LCase(cand.id)
        if getStreamRejection(cand.url, idKey, cand.title, "", blockedChannels, m.blockedDomains) = invalid then
            verifiedTop.Push(cand)
        end if
    end for

    results = []
    for each vc in verifiedTop
        results.Push(vc)
    end for
    if count > maxToCheck then
        for i = maxToCheck to count - 1
            cand = candidates[i]
            idKey = LCase(cand.id)
            idNorm = normalizeChannelName(cand.id)
            nameNorm = normalizeChannelName(cand.title)
            if not blockedChannels.DoesExist(idKey) and not blockedChannels.DoesExist(idNorm) and not blockedChannels.DoesExist(nameNorm) then
                if not isUrlDomainBlocked(cand.url, m.blockedDomains) then
                    results.Push(cand)
                end if
            end if
        end for
    end if

    m.top.channels = results
    if results.Count() = 0 then
        m.top.errorMessage = t("channels.empty")
        m.top.status = "empty"
    else
        m.top.status = "ready"
    end if
end sub

' ---- Dynamic public playlist supplement (src/core/publicPlaylists.ts) ----
function extractM3uAttr(line as string, attrName as string) as string
    q = Chr(34)
    needle = attrName + "=" + q
    idx = InStr(1, LCase(line), LCase(needle))
    if idx <= 0 then
        return ""
    end if
    startAt = idx + Len(needle)
    endAt = InStr(startAt, line, q)
    if endAt <= startAt then
        return ""
    end if
    return trimStr(Mid(line, startAt, endAt - startAt))
end function

function cleanM3uTitle(raw as string) as string
    s = trimStr(raw)
    if s = "" then
        return ""
    end if
    ' Strip bracketed tags such as [Geo-blocked] or [Not 24/7]
    while true
        lb = InStr(1, s, "[")
        if lb <= 0 then
            exit while
        end if
        rb = InStr(lb, s, "]")
        if rb <= lb then
            exit while
        end if
        s = Left(s, lb - 1) + Mid(s, rb + 1)
    end while
    ' Strip common parenthetical resolution/status tags
    for each tag in ["(1080p)", "(720p)", "(480p)", "(360p)", "(576p)", "(2160p)", "(4K)", "(HD)", "(SD)", "(UHD)", "(Geo-blocked)", "(Not 24/7)"]
        s = replaceAll(s, tag, "")
    end for
    while InStr(1, s, "  ") > 0
        s = replaceAll(s, "  ", " ")
    end while
    return trimStr(s)
end function

' Country codes are interpolated into a pinned GitHub URL, so only a
' strict two-letter A-Z code is ever accepted.
function sanitizeCountryCode(value as string) as string
    code = UCase(trimStr(toStr(value)))
    if Len(code) <> 2 then
        return "CA"
    end if
    for i = 1 to 2
        ch = Mid(code, i, 1)
        if ch < "A" or ch > "Z" then
            return "CA"
        end if
    end for
    return code
end function

function fetchPublicM3uCandidates(country as string, blockedChannels as object, blockedDomains as object) as object
    out = []
    country = sanitizeCountryCode(country)
    if isCountryBlocked(country) then
        return out
    end if
    streamFile = LCase(country)
    if streamFile = "gb" then
        streamFile = "uk"
    end if
    url = "https://raw.githubusercontent.com/iptv-org/iptv/master/streams/" + streamFile + ".m3u"
    text = fetchText(url)
    if text = "" or InStr(1, text, "#EXTM3U") <= 0 then
        return out
    end if
    lines = text.Split(Chr(10))
    pendingInfo = ""
    pendingSkip = false
    for each rawLine in lines
        line = trimStr(replaceAll(rawLine, Chr(13), ""))
        if line = "" then
            ' skip blank lines
        else if Left(line, 7) = "#EXTINF" then
            pendingInfo = line
            lowerInfo = LCase(line)
            pendingSkip = (InStr(1, lowerInfo, "license_type") > 0 or InStr(1, lowerInfo, "license_key") > 0)
        else if Left(line, 9) = "#KODIPROP" or Left(line, 10) = "#EXTVLCOPT" then
            pendingSkip = true
        else if Left(line, 1) = "#" then
            ' ignore other comments
        else if pendingInfo <> "" and not pendingSkip then
            streamUrl = line
            infoLine = pendingInfo
            pendingInfo = ""
            pendingSkip = false
            if Left(streamUrl, 8) = "https://" then
                tvgId = extractM3uAttr(infoLine, "tvg-id")
                ' Only supplement unmapped entries (tvg-id=""); mapped ones come from iptv-org/api.
                if tvgId = "" then
                    rawTitle = ""
                    commaIdx = 0
                    searchFrom = 1
                    while true
                        found = InStr(searchFrom, infoLine, ",")
                        if found <= 0 then
                            exit while
                        end if
                        commaIdx = found
                        searchFrom = found + 1
                    end while
                    if commaIdx > 0 then
                        rawTitle = Mid(infoLine, commaIdx + 1)
                    else
                        rawTitle = extractM3uAttr(infoLine, "tvg-name")
                    end if
                    cleanTitle = cleanM3uTitle(rawTitle)
                    if cleanTitle <> "" then
                        nKey = normalizeChannelName(cleanTitle)
                        idStr = "iptv-org:" + nKey + "." + LCase(country)
                        idLower = LCase(idStr)
                        if not blockedChannels.DoesExist(idLower) and not blockedChannels.DoesExist(LCase(cleanTitle)) and (nKey = "" or not blockedChannels.DoesExist(nKey)) then
                            if not isUrlDomainBlocked(streamUrl, blockedDomains) then
                                cat = classifyCategory(cleanTitle, invalid)
                                if not isCategoryBlocked(cat) then
                                    logoUrl = extractM3uAttr(infoLine, "tvg-logo")
                                    if Left(logoUrl, 8) <> "https://" then
                                        logoUrl = ""
                                    end if
                                    score = getPriorityBoost(country, cleanTitle)
                                    if cat = "News" then
                                        score = score + 25
                                    else if cat = "Sports" or cat = "Music" or cat = "Movies" or cat = "Docs" or cat = "Kids" then
                                        score = score + 12
                                    end if
                                    if logoUrl <> "" then
                                        score = score + 15
                                    end if
                                    out.Push({
                                        id: idStr,
                                        title: cleanTitle,
                                        country: UCase(country),
                                        category: cat,
                                        logo: logoUrl,
                                        url: streamUrl,
                                        score: score
                                    })
                                end if
                            end if
                        end if
                    end if
                end if
            end if
        else
            pendingInfo = ""
            pendingSkip = false
        end if
    end for
    return out
end function
