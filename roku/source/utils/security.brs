'  ============================================================
'  security.brs - Declarative security policy engine.
'  The RULES live in config.json (the "security" section). This
'  module loads that policy and applies it generically. Editing
'  config.json on the remote repo updates security for every TV
'  without reinstalling the app; the code only executes the rules.
'
'  Sources: src/streams/streamGuard.ts, src/streams/customBlocklist.ts,
'           src/core/remoteGate.ts, src/core/streamChecker.ts.
'  No stream URLs are ever hardcoded.
'  ============================================================

sub ensureSecurityState()
    if m.gateEnabled = invalid then
        m.gateEnabled = true
    end if
    if m.killSwitchActive = invalid then
        m.killSwitchActive = false
    end if
    if m.killSwitchMessage = invalid then
        m.killSwitchMessage = ""
    end if
    if m.lastError = invalid then
        m.lastError = ""
    end if
    if m.blockedDomains = invalid then
        m.blockedDomains = []
    end if
    if m.policy = invalid then
        m.policy = {}
    end if
    if m.policyLoaded = invalid then
        m.policyLoaded = false
    end if
end sub

' ---- Policy loader: read the "security" section from config ----
sub setSecurityPolicy(cfg as object)
    ensureSecurityState()
    m.policy = {}
    m.policyLoaded = false
    if cfg = invalid or Type(cfg) <> "roAssociativeArray" then
        return
    end if
    sec = invalid
    if cfg.security <> invalid and Type(cfg.security) = "roAssociativeArray" then
        sec = cfg.security
    end if
    if sec = invalid then
        return
    end if
    m.policy = sec
    m.policyLoaded = true

    ' Gate: in the remote schema, the presence of the "security" section
    ' means the security gate is active. A local "gate" object is still
    ' honored for backward compatibility (kill-switch / explicit disable).
    m.gateEnabled = true
    if sec.gate <> invalid and Type(sec.gate) = "roAssociativeArray" then
        if sec.gate.enabled <> invalid then
            m.gateEnabled = sec.gate.enabled = true
        end if
        if sec.gate.killSwitchMessage <> invalid and sec.gate.killSwitchMessage <> "" then
            m.killSwitchMessage = toStr(sec.gate.killSwitchMessage)
        end if
    end if
end sub

' Convenience: read a boolean rule from the policy, with a safe default.
function ruleBool(name as string, defaultVal as boolean) as boolean
    ensureSecurityState()
    if not m.policyLoaded then
        return defaultVal
    end if
    parts = name.Split(".")
    cur = m.policy
    for each p in parts
        if Type(cur) = "roAssociativeArray" then
            if cur.DoesExist(p) then
                cur = cur[p]
            else
                return defaultVal
            end if
        else
            return defaultVal
        end if
    end for
    if Type(cur) = "roBoolean" or Type(cur) = "Boolean" then
        return cur = true
    end if
    return defaultVal
end function

' Read an integer rule from the policy, with a safe default.
function ruleInt(name as string, defaultVal as integer) as integer
    ensureSecurityState()
    if not m.policyLoaded then
        return defaultVal
    end if
    parts = name.Split(".")
    cur = m.policy
    for each p in parts
        if Type(cur) = "roAssociativeArray" then
            if cur.DoesExist(p) then
                cur = cur[p]
            else
                return defaultVal
            end if
        else
            return defaultVal
        end if
    end for
    if Type(cur) = "roInteger" or Type(cur) = "Integer" then
        return cur
    end if
    if Type(cur) = "roString" or Type(cur) = "String" then
        v = Val(toStr(cur))
        if v <> 0 then
            return v
        end if
    end if
    return defaultVal
end function

' ---- Gate state ----
function isGateEnabled() as boolean
    ensureSecurityState()
    return m.gateEnabled
end function

sub setGateEnabled(enabled as boolean)
    ensureSecurityState()
    m.gateEnabled = enabled
end sub

' ---- Channel identity normalization (customBlocklist.ts: normalizeBlocklistChannel) ----
' Lowercase + strip punctuation for exact directory matching.
function normalizeChannelName(value as string) as string
    if value = "" or value = invalid then
        return ""
    end if
    out = LCase(value)
    out = replaceAll(out, "-", "")
    out = replaceAll(out, "_", "")
    out = replaceAll(out, ".", "")
    out = replaceAll(out, "'", "")
    out = replaceAll(out, " ", "")
    out = replaceAll(out, ":", "")
    out = replaceAll(out, "/", "")
    return trimStr(out)
end function

' ---- Parse blocklist.json array format (streamGuard.ts: parseBlocklist) ----
' Preserves channel, domain, and killSwitch entries so DMCA domain blocks
' and remote kill-switches are NEVER silently dropped.
function parseBlocklist(value as dynamic) as object
    result = []
    if value = invalid then
        return result
    end if
    if Type(value) = "roArray" then
        for each candidate in value
            if Type(candidate) = "roAssociativeArray" then
                channel = ""
                if candidate.channel <> invalid then
                    channel = trimStr(toStr(candidate.channel))
                end if
                domain = ""
                if candidate.domain <> invalid then
                    domain = LCase(trimStr(toStr(candidate.domain)))
                end if
                kill = false
                if candidate.killSwitch <> invalid then
                    kill = (candidate.killSwitch = true)
                end if
                if channel <> "" or domain <> "" or kill then
                    reason = "unspecified"
                    if candidate.reason <> invalid then
                        reason = LCase(trimStr(toStr(candidate.reason)))
                        if reason = "" then
                            reason = "unspecified"
                        end if
                    end if
                    ref = ""
                    if candidate.ref <> invalid then
                        ref = trimStr(toStr(candidate.ref))
                    end if
                    if Len(channel) > 200 then
                        channel = Left(channel, 200)
                    end if
                    if Len(domain) > 255 then
                        domain = Left(domain, 255)
                    end if
                    if Len(reason) > 64 then
                        reason = Left(reason, 64)
                    end if
                    if Len(ref) > 2048 then
                        ref = Left(ref, 2048)
                    end if
                    result.Push({ channel: channel, domain: domain, killSwitch: kill, reason: reason, ref: ref })
                end if
            else if Type(candidate) = "roString" or Type(candidate) = "String" then
                s = trimStr(toStr(candidate))
                if s <> "" then
                    result.Push({ channel: s, domain: "", killSwitch: false, reason: "unspecified", ref: "" })
                end if
            end if
        end for
    end if
    return result
end function

' ---- Minimal RFC CSV row parser (streamGuard.ts: parseCsvRows) ----
function parseCsvRows(text as string) as object
    rows = []
    row = []
    field = ""
    quoted = false
    textLen = Len(text)
    quote = Chr(34)
    for i = 0 to textLen - 1
        c = Mid(text, i + 1, 1)
        if quoted then
            if c = quote then
                if i < textLen - 1 and Mid(text, i + 2, 1) = quote then
                    field = field + quote
                    i = i + 1
                else
                    quoted = false
                end if
            else
                field = field + c
            end if
        else
            if c = quote and Len(field) = 0 then
                quoted = true
            else if c = "," then
                row.Push(field)
                field = ""
            else if c = Chr(10) or c = Chr(13) then
                if c = Chr(13) and i < textLen - 1 and Mid(text, i + 2, 1) = Chr(10) then
                    i = i + 1
                end if
                row.Push(field)
                if row.Count() > 0 then
                    rows.Push(row)
                end if
                row = []
                field = ""
            else
                field = field + c
            end if
        end if
    end for
    row.Push(field)
    if row.Count() > 0 then
        rows.Push(row)
    end if
    return rows
end function

' ---- Parse iptv-org/database data/blocklist.csv (streamGuard.ts: parseBlocklistCsv) ----
function parseBlocklistCsv(text as string) as object
    if Len(text) > 0 and Mid(text, 1, 1) = Chr(65279) then
        text = Mid(text, 2, Len(text) - 1)
    end if
    rows = parseCsvRows(text)
    if rows.Count() = 0 then
        m.lastError = "The blocklist is empty"
        return []
    end if
    header = rows[0]
    lowerHeader = []
    for each h in header
        lowerHeader.Push(LCase(trimStr(h)))
    end for
    chIdx = 0
    for i = 0 to lowerHeader.Count() - 1
        if lowerHeader[i] = "channel" then
            chIdx = i
        end if
    end for
    reasonIdx = 1
    refIdx = 2
    hasHeader = false
    for each h in lowerHeader
        if h = "channel" then
            hasHeader = true
        end if
    end for
    if hasHeader then
        reasonIdx = 1
        refIdx = 2
    else
        for i = 0 to lowerHeader.Count() - 1
            if lowerHeader[i] = "reason" then
                reasonIdx = i
            end if
        end for
        for i = 0 to lowerHeader.Count() - 1
            if lowerHeader[i] = "ref" then
                refIdx = i
            end if
        end for
    end if
    entries = {}
    startRow = 0
    if hasHeader then
        startRow = 1
    end if
    maxEntries = ruleInt("blocklist.maxEntries", 10000)
    if maxEntries < 1 then
        maxEntries = 10000
    end if
    count = 0
    stopLoop = false
    for r = startRow to rows.Count() - 1
        if not stopLoop then
            row = rows[r]
            channel = ""
            if chIdx < row.Count() then
                channel = trimStr(row[chIdx])
            end if
            if channel = "" or Len(channel) > 200 then
            else
                reason = "unspecified"
                if reasonIdx < row.Count() then
                    rval = trimStr(row[reasonIdx])
                    if rval <> "" then
                        reason = LCase(rval)
                    end if
                end if
                if Len(reason) > 64 then
                    reason = Left(reason, 64)
                end if
                ref = ""
                if refIdx < row.Count() then
                    ref = trimStr(row[refIdx])
                end if
                if Len(ref) > 2048 then
                    ref = Left(ref, 2048)
                end if
                key = normalizeChannelName(channel)
                if key <> "" and not entries.DoesExist(key) then
                    entries[key] = { channel: channel, reason: reason, ref: ref }
                    count = count + 1
                    if count >= maxEntries then
                        stopLoop = true
                    end if
                end if
            end if
        end if
    end for
    result = []
    for each k in entries
        result.Push(entries[k])
    end for
    return result
end function

' ---- Inspect an HLS manifest for encryption/DRM key tags ----
' Tag patterns + methods come from the policy. The remote schema drives
' this with blockDrm (master), drmKeywords, and blockLicenseDirectives.
' Returns "encrypted"/"drm" or "".
function inspectHlsManifest(manifest as string) as string
    if manifest = "" or manifest = invalid then
        return ""
    end if
    ' Master DRM switch. If blockDrm is false, skip manifest inspection.
    blockDrm = ruleBool("blockDrm", true)
    if not blockDrm then
        return ""
    end if
    rejectEnc = blockDrm
    rejectDrm = blockDrm
    noneExempt = true
    encMethods = ["AES-128", "AES-256"]

    ' Scan the raw manifest body for DRM keywords and license directives.
    lower = LCase(manifest)
    for each kw in getDrmKeywords()
        if kw <> "" and InStr(1, lower, kw) > 0 then
            return "drm"
        end if
    end for
    if ruleBool("blockLicenseDirectives", true) then
        if InStr(1, lower, "license") > 0 and InStr(1, lower, "uri") > 0 then
            return "drm"
        end if
    end if

    lines = manifest.Split(Chr(10))
    for each rawLine in lines
        line = trimStr(rawLine)
        for each tagRule in getTagRules()
            tag = tagRule.tag
            methodAttr = tagRule.methodAttr
            if Left(line, Len(tag)) = tag then
                colon = InStr(1, line, ":")
                if colon > 0 then
                    attrs = Mid(line, colon + 1)
                    method = extractHlsAttr(attrs, methodAttr)
                    if method <> "" then
                        if noneExempt and method = "NONE" then
                        else
                            isEnc = false
                            for each em in encMethods
                                if method = UCase(toStr(em)) then
                                    isEnc = true
                                end if
                            end for
                            if isEnc and rejectEnc then
                                return "encrypted"
                            end if
                            if not isEnc and rejectDrm then
                                return "drm"
                            end if
                        end if
                    end if
                end if
            end if
        end for
    end for
    return ""
end function

' Read the DRM keywords list from the policy (drmKeywords).
function getDrmKeywords() as object
    list = []
    if m.policyLoaded and m.policy.drmKeywords <> invalid then
        if Type(m.policy.drmKeywords) = "roArray" then
            for each kw in m.policy.drmKeywords
                s = LCase(trimStr(toStr(kw)))
                if s <> "" then
                    list.Push(s)
                end if
            end for
        end if
    end if
    if list.Count() = 0 then
        list.Push("drm")
        list.Push("license")
        list.Push("widevine")
        list.Push("playready")
        list.Push("fairplay")
    end if
    return list
end function

' Build the list of {tag, methodAttr} rules from the policy, with safe defaults.
function getTagRules() as object
    rules = []
    if m.policyLoaded and m.policy.manifest <> invalid then
        if m.policy.manifest.m3u8Tags <> invalid and Type(m.policy.manifest.m3u8Tags) = "roArray" then
            for each tr in m.policy.manifest.m3u8Tags
                if Type(tr) = "roAssociativeArray" then
                    t = "#EXT-X-KEY"
                    mattr = "METHOD"
                    if tr.tag <> invalid then
                        t = toStr(tr.tag)
                    end if
                    if tr.methodAttr <> invalid then
                        mattr = toStr(tr.methodAttr)
                    end if
                    rules.Push({ tag: t, methodAttr: mattr })
                end if
            end for
        end if
    end if
    if rules.Count() = 0 then
        rules.Push({ tag: "#EXT-X-KEY", methodAttr: "METHOD" })
        rules.Push({ tag: "#EXT-X-SESSION-KEY", methodAttr: "METHOD" })
    end if
    return rules
end function

' ---- Extract a quoted or bare attribute value from an HLS attribute list ----
function extractHlsAttr(attrs as string, name as string) as string
    quote = Chr(34)
    q1 = InStr(1, attrs, name + "=" + quote)
    if q1 > 0 then
        start = q1 + Len(name) + 2
        endq = InStr(start, attrs, quote)
        if endq > 0 then
            return UCase(trimStr(Mid(attrs, start, endq - start)))
        end if
    end if
    b1 = InStr(1, attrs, name + "=")
    if b1 > 0 then
        start = b1 + Len(name) + 1
        rest = Mid(attrs, start)
        comma = InStr(1, rest, ",")
        if comma > 0 then
            return UCase(trimStr(Left(rest, comma - 1)))
        else
            return UCase(trimStr(rest))
        end if
    end if
    return ""
end function

' ---- Domain blocklist check ----
' Gated by blocklist.enabled in the policy; falls back to enabled.
function isUrlDomainBlocked(url as string, blockedDomains as object) as boolean
    if not ruleBool("blocklist.enabled", true) then
        return false
    end if
    lower = LCase(url)
    for each dom in blockedDomains
        if dom <> "" then
            if InStr(1, lower, "://" + dom) > 0 or InStr(1, lower, "." + dom) > 0 then
                return true
            end if
        end if
    end for
    return false
end function

' Fetch an HLS manifest and return { ok, body, status }.
' Mirrors the web streamChecker: a live GET with the CA bundle so the
' manifest is inspected before the URL reaches the player. The timeout
' comes from the policy (manifestTimeoutMs).
function fetchManifest(url as string) as object
    port = CreateObject("roMessagePort")
    xfer = CreateObject("roUrlTransfer")
    xfer.SetMessagePort(port)
    xfer.SetUrl(url)
    xfer.AddHeader("Cache-Control", "no-store")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.RetainBodyOnError(true)
    timeout = getManifestTimeoutMs()
    if timeout <= 0 then
        timeout = 7000
    end if
    body = ""
    status = 0
    if xfer.AsyncGetToString() then
        msg = Wait(timeout, port)
        if Type(msg) = "roUrlEvent" then
            status = msg.GetResponseCode()
            body = msg.GetString()
        else
            xfer.AsyncCancel()
        end if
    end if
    ok = false
    if status >= 200 and status < 300 and body <> invalid and body <> "" then
        ok = true
    end if
    return { ok: ok, body: body, status: status }
end function

' ---- Stream rejection ----
' reason: "blocklist" | "drm" | "encrypted" | "http" | "geo" | "vod" | "token"
' Applies the loaded policy generically: gate, HTTPS requirement,
' private-token params, domain blocklist, category/country blocks,
' rejected HTTP statuses, and live HLS manifest inspection.
' Returns { reason, channel } or invalid.
function getStreamRejection(url as string, chId as string, chName as string, chFeed as string, blockedChannels as object, blockedDomains as object) as object
    if not isGateEnabled() then
        return { reason: "blocklist", channel: chName }
    end if
    if url = "" then
        return invalid
    end if

    ' Require HTTPS when the policy asks for it (requireHttpsStreams).
    if ruleBool("requireHttpsStreams", true) then
        if Left(url, 8) <> "https://" then
            return { reason: "http", channel: chName }
        end if
    end if

    ' Token-authenticated URLs (private token params in the query string).
    if ruleBool("blockTokenAuth", true) then
        lower = LCase(url)
        for each p in getPrivateTokenParams()
            if InStr(1, lower, p + "=") > 0 then
                return { reason: "token", channel: chName }
            end if
        end for
    end if

    ' VOD file URLs (blocked when blockVodFiles is on).
    if ruleBool("blockVodFiles", true) then
        lowerUrl = LCase(url)
        for each ext in [".mp4", ".mkv", ".avi", ".mov", ".webm"]
            if InStr(1, lowerUrl, ext) > 0 then
                return { reason: "vod", channel: chName }
            end if
        end for
    end if

    ' Domain blocklist check.
    if isUrlDomainBlocked(url, blockedDomains) then
        return { reason: "blocklist", channel: chName }
    end if

    ' Channel identity blocklist (id / name / feed, raw + normalized).
    if chId <> "" then
        if blockedChannels.DoesExist(LCase(chId)) then
            return { reason: "blocklist", channel: chName }
        end if
        idNorm = normalizeChannelName(chId)
        if idNorm <> "" and blockedChannels.DoesExist(idNorm) then
            return { reason: "blocklist", channel: chName }
        end if
    end if
    if chName <> "" then
        if blockedChannels.DoesExist(LCase(chName)) then
            return { reason: "blocklist", channel: chName }
        end if
        nameNorm = normalizeChannelName(chName)
        if nameNorm <> "" and blockedChannels.DoesExist(nameNorm) then
            return { reason: "blocklist", channel: chName }
        end if
    end if
    if chFeed <> "" then
        if blockedChannels.DoesExist(LCase(chFeed)) then
            return { reason: "blocklist", channel: chName }
        end if
        feedNorm = normalizeChannelName(chFeed)
        if feedNorm <> "" and blockedChannels.DoesExist(feedNorm) then
            return { reason: "blocklist", channel: chName }
        end if
    end if

    ' Live manifest inspection (fail closed). HTTP status list comes
    ' from the policy (hardBlockStatuses).
    mft = fetchManifest(url)
    blockedStatuses = getRejectedHttpStatuses()
    if mft.status <> 200 then
        if isStatusInList(mft.status, blockedStatuses) then
            return { reason: "drm", channel: chName }
        end if
    end if
    if mft.ok then
        flag = inspectHlsManifest(mft.body)
        if flag <> "" then
            return { reason: flag, channel: chName }
        end if
    else
        return { reason: "drm", channel: chName }
    end if
    return invalid
end function

' Read the list of rejected HTTP statuses from the policy (hardBlockStatuses).
function getRejectedHttpStatuses() as object
    list = []
    if m.policyLoaded and m.policy.hardBlockStatuses <> invalid then
        if Type(m.policy.hardBlockStatuses) = "roArray" then
            for each s in m.policy.hardBlockStatuses
                v = Val(toStr(s))
                if v > 0 then
                    list.Push(v)
                end if
            end for
        end if
    end if
    if list.Count() = 0 then
        list.Push(401)
        list.Push(403)
        list.Push(451)
    end if
    return list
end function

' Read the private token parameters that mark a URL as token-authenticated.
function getPrivateTokenParams() as object
    list = []
    if m.policyLoaded and m.policy.privateTokenParams <> invalid then
        if Type(m.policy.privateTokenParams) = "roArray" then
            for each p in m.policy.privateTokenParams
                s = LCase(trimStr(toStr(p)))
                if s <> "" then
                    list.Push(s)
                end if
            end for
        end if
    end if
    if list.Count() = 0 then
        list.Push("hdnea")
        list.Push("hdnts")
        list.Push("edgeauth")
        list.Push("k_sig")
        list.Push("signature")
    end if
    return list
end function

' Read the blocked categories list (e.g. "xxx").
function getBlockedCategories() as object
    list = []
    if m.policyLoaded and m.policy.blockedCategories <> invalid then
        if Type(m.policy.blockedCategories) = "roArray" then
            for each c in m.policy.blockedCategories
                s = LCase(trimStr(toStr(c)))
                if s <> "" then
                    list.Push(s)
                end if
            end for
        end if
    end if
    return list
end function

' Read the blocked countries list.
function getBlockedCountries() as object
    list = []
    if m.policyLoaded and m.policy.blockedCountries <> invalid then
        if Type(m.policy.blockedCountries) = "roArray" then
            for each c in m.policy.blockedCountries
                s = UCase(trimStr(toStr(c)))
                if s <> "" then
                    list.Push(s)
                end if
            end for
        end if
    end if
    return list
end function

' True if a channel category is in the blocked-categories list.
function isCategoryBlocked(category as string) as boolean
    if category = "" or category = invalid then
        return false
    end if
    cat = LCase(trimStr(category))
    for each blocked in getBlockedCategories()
        if cat = blocked then
            return true
        end if
    end for
    return false
end function

' True if a country code is in the blocked-countries list.
function isCountryBlocked(countryCode as string) as boolean
    if countryCode = "" or countryCode = invalid then
        return false
    end if
    cur = UCase(trimStr(countryCode))
    for each blocked in getBlockedCountries()
        if cur = blocked then
            return true
        end if
    end for
    return false
end function

' Read the manifest fetch timeout (capped at 2000ms for snappy catalog scans).
function getManifestTimeoutMs() as integer
    t = ruleInt("manifestTimeoutMs", 2000)
    if t > 2000 then
        return 2000
    end if
    return t
end function

' True if a status is in the list.
function isStatusInList(status as integer, list as object) as boolean
    for each s in list
        if status = s then
            return true
        end if
    end for
    return false
end function

' ---- Build the blocked-channels map from parsed blocklist entries ----
function buildBlockedMap(entries as object) as object
    ensureSecurityState()
    map = {}
    if entries = invalid then
        return map
    end if
    for each entry in entries
        if Type(entry) = "roAssociativeArray" then
            kill = false
            if entry.killSwitch <> invalid then
                kill = (entry.killSwitch = true)
            end if
            if kill then
                m.killSwitchMessage = ""
                if entry.reason <> invalid and entry.reason <> "" then
                    m.killSwitchMessage = toStr(entry.reason)
                end if
                if m.killSwitchMessage = "" and m.policy.gate <> invalid and m.policy.gate.killSwitchMessage <> invalid then
                    m.killSwitchMessage = toStr(m.policy.gate.killSwitchMessage)
                end if
                m.killSwitchActive = true
            end if
            domain = ""
            if entry.domain <> invalid then
                domain = LCase(trimStr(toStr(entry.domain)))
            end if
            if domain <> "" then
                m.blockedDomains.Push(domain)
            end if
            channel = ""
            if entry.channel <> invalid then
                channel = trimStr(toStr(entry.channel))
            end if
            if channel <> "" then
                map[LCase(channel)] = true
                norm = normalizeChannelName(channel)
                if norm <> "" then
                    map[norm] = true
                end if
            end if
        else if Type(entry) = "roString" or Type(entry) = "String" then
            s = trimStr(toStr(entry))
            if s <> "" then
                map[LCase(s)] = true
                norm = normalizeChannelName(s)
                if norm <> "" then
                    map[norm] = true
                end if
            end if
        end if
    end for
    return map
end function

' ---- Stream destination policy (F2, mirrors src/streams/streamDestination.ts) ----
function rokuEndsWith(value as string, suffix as string) as boolean
    if Len(suffix) > Len(value) then
        return false
    end if
    return Right(value, Len(suffix)) = suffix
end function

function rokuIsAllDigits(value as string) as boolean
    if value = "" then
        return false
    end if
    for i = 1 to Len(value)
        ch = Mid(value, i, 1)
        if ch < "0" or ch > "9" then
            return false
        end if
    end for
    return true
end function

function rokuIsPrivateIpv4(a as integer, b as integer, c as integer) as boolean
    if a = 0 or a = 10 or a = 127 then
        return true
    end if
    if a = 100 and b >= 64 and b <= 127 then
        return true
    end if
    if a = 169 and b = 254 then
        return true
    end if
    if a = 172 and b >= 16 and b <= 31 then
        return true
    end if
    if a = 192 and b = 168 then
        return true
    end if
    if a = 192 and b = 0 and (c = 0 or c = 2) then
        return true
    end if
    if a = 198 and (b = 18 or b = 19 or (b = 51 and c = 100)) then
        return true
    end if
    if a = 203 and b = 0 and c = 113 then
        return true
    end if
    if a >= 224 then
        return true
    end if
    return false
end function

' Validate an IPv6 literal body (without brackets). Only global unicast
' forms outside the blocked translation/documentation ranges are allowed.
function rokuIsAllowedIpv6Literal(bodyLower as string) as boolean
    if bodyLower = "" or bodyLower = "::" or bodyLower = "::1" then
        return false
    end if
    if Left(bodyLower, 7) = "::ffff:" then
        return false
    end if
    if Left(bodyLower, 4) = "fe8" or Left(bodyLower, 3) = "fc" or Left(bodyLower, 3) = "fd" or Left(bodyLower, 3) = "ff" then
        return false
    end if
    if Left(bodyLower, 8) = "2001:db8" or Left(bodyLower, 7) = "2001:0:" or Left(bodyLower, 5) = "2002:" then
        return false
    end if
    first = Left(bodyLower, 1)
    if first <> "2" and first <> "3" then
        return false
    end if
    return true
end function

function isAllowedStreamDestinationUrl(url as string) as boolean
    if url = invalid or url = "" or Len(url) > 2048 then
        return false
    end if
    if Left(LCase(url), 8) <> "https://" then
        return false
    end if
    rest = Mid(url, 9)
    authorityEnd = Len(rest) + 1
    for i = 1 to Len(rest)
        ch = Mid(rest, i, 1)
        if ch = "/" or ch = "?" or ch = "#" then
            authorityEnd = i
            exit for
        end if
    end for
    authority = Left(rest, authorityEnd - 1)
    if authority = "" or Instr(1, authority, "@") > 0 then
        return false
    end if

    if Left(authority, 1) = "[" then
        closePos = Instr(1, authority, "]")
        if closePos < 2 then
            return false
        end if
        body = LCase(Mid(authority, 2, closePos - 2))
        remainder = Mid(authority, closePos + 1)
        if remainder <> "" then
            if Left(remainder, 1) <> ":" then
                return false
            end if
            portStr = Mid(remainder, 2)
            if not rokuIsAllDigits(portStr) or portStr <> "443" then
                return false
            end if
        end if
        return rokuIsAllowedIpv6Literal(body)
    end if

    host = authority
    colonPos = Instr(1, authority, ":")
    if colonPos > 0 then
        host = Left(authority, colonPos - 1)
        portStr = Mid(authority, colonPos + 1)
        if portStr <> "" and (not rokuIsAllDigits(portStr) or portStr <> "443") then
            return false
        end if
    end if

    hostLower = LCase(host)
    while Len(hostLower) > 0 and Right(hostLower, 1) = "."
        hostLower = Left(hostLower, Len(hostLower) - 1)
    end while
    if hostLower = "" or hostLower = "localhost" then
        return false
    end if
    suffixes = [".localhost", ".local", ".localdomain", ".internal", ".intranet", ".home", ".lan", ".corp", ".private"]
    for each suffix in suffixes
        if rokuEndsWith(hostLower, suffix) then
            return false
        end if
    end for
    if Instr(1, hostLower, ".") = 0 then
        return false
    end if

    ' Numeric dotted hosts must be strict canonical IPv4 literals.
    numericHost = true
    for i = 1 to Len(hostLower)
        ch = Mid(hostLower, i, 1)
        if (ch < "0" or ch > "9") and ch <> "." then
            numericHost = false
            exit for
        end if
    end for
    if numericHost then
        parts = hostLower.Split(".")
        if parts.Count() <> 4 then
            return false
        end if
        octets = []
        for each part in parts
            if part = "" or Len(part) > 3 then
                return false
            end if
            if Len(part) > 1 and Left(part, 1) = "0" then
                return false
            end if
            value = Val(part)
            if value < 0 or value > 255 then
                return false
            end if
            octets.Push(value)
        end for
        return not rokuIsPrivateIpv4(octets[0], octets[1], octets[2])
    end if

    return true
end function

' ---- Pinned config-origin validation (CRIT-03) ----
' Remote/bundled config may nominate origins, but Roku only fetches from the
' exact pinned HTTPS origins below. Normalization lowercases scheme/host,
' strips a default :443 port and trailing host dots, and rejects embedded
' credentials, queries, fragments, and non-443 ports.
function rokuNormalizedPinnedHttpsUrl(value as dynamic) as string
    clean = trimStr(toStr(value))
    if clean = "" or InStr(1, clean, "?") > 0 or InStr(1, clean, "#") > 0 then
        return ""
    end if
    if Left(LCase(clean), 8) <> "https://" then
        return ""
    end if
    rest = Mid(clean, 9)
    authorityEnd = Len(rest) + 1
    for i = 1 to Len(rest)
        ch = Mid(rest, i, 1)
        if ch = "/" then
            authorityEnd = i
            exit for
        end if
    end for
    authority = Left(rest, authorityEnd - 1)
    if authority = "" or InStr(1, authority, "@") > 0 or Left(authority, 1) = "[" then
        return ""
    end if
    host = authority
    colonPos = InStr(1, authority, ":")
    if colonPos > 0 then
        host = Left(authority, colonPos - 1)
        portStr = Mid(authority, colonPos + 1)
        if portStr <> "" and (not rokuIsAllDigits(portStr) or portStr <> "443") then
            return ""
        end if
    end if
    hostLower = LCase(host)
    while Len(hostLower) > 0 and Right(hostLower, 1) = "."
        hostLower = Left(hostLower, Len(hostLower) - 1)
    end while
    if hostLower = "" or InStr(1, hostLower, ".") = 0 then
        return ""
    end if
    path = "/"
    if authorityEnd <= Len(rest) then
        path = Mid(rest, authorityEnd)
    end if
    return "https://" + hostLower + path
end function

function isPinnedApiBaseUrl(value as dynamic) as boolean
    normalized = rokuNormalizedPinnedHttpsUrl(value)
    return normalized = "https://iptv-org.github.io/api" or normalized = "https://iptv-org.github.io/api/"
end function

function isPinnedBlocklistUrl(value as dynamic) as boolean
    normalized = rokuNormalizedPinnedHttpsUrl(value)
    return normalized = "https://iptv-org.github.io/api/blocklist.json" or normalized = "https://bwillou1.github.io/free-your-tv/blocklist.json"
end function

function isPinnedEpgUrl(value as dynamic) as boolean
    normalized = rokuNormalizedPinnedHttpsUrl(value)
    lower = LCase(normalized)
    if InStr(1, lower, "..") > 0 or InStr(1, lower, "%2e") > 0 or InStr(1, lower, "%2f") > 0 or InStr(1, lower, "%5c") > 0 then
        return false
    end if
    return Left(normalized, 21) = "https://epg.pw/xmltv/"
end function
