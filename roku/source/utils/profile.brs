'  ============================================================
'  profile.brs - Optional external profile.json overlay for Roku.
'  Persists the user's HTTPS profile URL in roRegistrySection so
'  it survives app updates. Enforces HTTPS-only, non-private host,
'  no embedded credentials, and no Xtream paths on every channel.
'  Rejected entries are skipped safely while valid entries work.
'  ============================================================

function loadProfileUrl() as string
    sec = CreateObject("roRegistrySection", "freeYourTv")
    if sec.Exists("profileUrl") then
        return trimStr(toStr(sec.Read("profileUrl")))
    end if
    return ""
end function

sub saveProfileUrl(url as string)
    sec = CreateObject("roRegistrySection", "freeYourTv")
    sec.Write("profileUrl", trimStr(url))
    sec.Flush()
end sub

sub clearProfileUrl()
    sec = CreateObject("roRegistrySection", "freeYourTv")
    if sec.Exists("profileUrl") then
        sec.Delete("profileUrl")
        sec.Flush()
    end if
end sub

function isValidProfileHttpsUrl(rawUrl as string) as boolean
    u = trimStr(rawUrl)
    if u = "" then
        return false
    end if
    lu = LCase(u)
    if Left(lu, 8) <> "https://" then
        return false
    end if
    rest = Mid(u, 9)
    slashPos = InStr(1, rest, "/")
    if slashPos > 0 then
        authority = Left(rest, slashPos - 1)
    else
        authority = rest
    end if
    ' Reject embedded user:pass@ credentials
    if InStr(1, authority, "@") > 0 then
        return false
    end if
    ' Strip optional :port
    colonPos = InStr(1, authority, ":")
    if colonPos > 0 then
        host = LCase(Left(authority, colonPos - 1))
    else
        host = LCase(authority)
    end if
    if host = "" or host = "localhost" or host = "0.0.0.0" or host = "127.0.0.1" then
        return false
    end if
    if Right(host, 6) = ".local" or Right(host, 10) = ".localhost" then
        return false
    end if
    if Left(host, 3) = "10." or Left(host, 4) = "127." or Left(host, 8) = "192.168." or Left(host, 8) = "169.254." then
        return false
    end if
    if Left(host, 4) = "172." then
        parts = host.Split(".")
        if parts.Count() = 4 then
            second = Int(Val(parts[1]))
            if second >= 16 and second <= 31 then
                return false
            end if
        end if
    end if
    return true
end function

function isProfileStreamSafe(rawUrl as string) as boolean
    if not isValidProfileHttpsUrl(rawUrl) then
        return false
    end if
    lu = LCase(trimStr(rawUrl))
    ' Reject credential query params
    if InStr(1, lu, "username=") > 0 or InStr(1, lu, "password=") > 0 or InStr(1, lu, "pass=") > 0 or InStr(1, lu, "pwd=") > 0 then
        return false
    end if
    ' Reject common Xtream paths
    if InStr(1, lu, "/get.php") > 0 or InStr(1, lu, "/player_api.php") > 0 or InStr(1, lu, "/panel_api.php") > 0 then
        return false
    end if
    ' Reject DRM keywords
    if InStr(1, lu, "widevine") > 0 or InStr(1, lu, "playready") > 0 or InStr(1, lu, "fairplay") > 0 or InStr(1, lu, "clearkey") > 0 then
        return false
    end if
    ' Reject static VOD / HTML pages
    pathPart = lu
    qPos = InStr(1, pathPart, "?")
    if qPos > 0 then
        pathPart = Left(pathPart, qPos - 1)
    end if
    if Right(pathPart, 4) = ".mp4" or Right(pathPart, 4) = ".mkv" or Right(pathPart, 5) = ".html" or Right(pathPart, 4) = ".htm" then
        return false
    end if
    return true
end function

function normalizeProfileKey(value as string) as string
    s = LCase(trimStr(value))
    out = ""
    for i = 1 to Len(s)
        ch = Mid(s, i, 1)
        code = Asc(ch)
        if (code >= 97 and code <= 122) or (code >= 48 and code <= 57) or ch = " " then
            out = out + ch
        else
            out = out + " "
        end if
    end for
    return trimStr(out)
end function

function applyProfileToChannels(baseChannels as object, profileData as object, region as string) as object
    if baseChannels = invalid then
        baseChannels = []
    end if
    if profileData = invalid or Type(profileData) <> "roAssociativeArray" then
        return baseChannels
    end if

    blockedDomains = []
    blockedNames = {}
    if profileData.extraBlocklist <> invalid and Type(profileData.extraBlocklist) = "roArray" then
        for each entry in profileData.extraBlocklist
            val = trimStr(toStr(entry))
            if val <> "" then
                if InStr(1, val, ".") > 0 and InStr(1, val, " ") = 0 then
                    blockedDomains.Push(LCase(val))
                else
                    blockedNames[normalizeProfileKey(val)] = true
                end if
            end if
        end for
    end if

    hiddenNames = {}
    if profileData.hiddenChannels <> invalid and Type(profileData.hiddenChannels) = "roArray" then
        for each entry in profileData.hiddenChannels
            val = normalizeProfileKey(toStr(entry))
            if val <> "" then
                hiddenNames[val] = true
            end if
        end for
    end if

    result = []

    ' Prepend valid custom channels (strictly validated; rejected entries are skipped)
    if profileData.customChannels <> invalid and Type(profileData.customChannels) = "roArray" then
        idx = 0
        for each item in profileData.customChannels
            if Type(item) = "roAssociativeArray" then
                cName = trimStr(toStr(item.name))
                cUrl = trimStr(toStr(item.url))
                cCat = trimStr(toStr(item.category))
                if cCat = "" then
                    cCat = "general"
                end if
                cLogo = ""
                if item.logo <> invalid then
                    candLogo = trimStr(toStr(item.logo))
                    if Left(LCase(candLogo), 8) = "https://" and Right(LCase(candLogo), 4) <> ".svg" then
                        cLogo = candLogo
                    end if
                end if
                if cName <> "" and isProfileStreamSafe(cUrl) then
                    nKey = normalizeProfileKey(cName)
                    if not blockedNames.DoesExist(nKey) and not hiddenNames.DoesExist(nKey) then
                        result.Push({
                            id: "custom_" + toStr(idx).Trim() + "_" + nKey,
                            title: cName,
                            url: cUrl,
                            logo: cLogo,
                            category: cCat,
                            country: region
                        })
                        idx = idx + 1
                    end if
                end if
            end if
        end for
    end if

    ' Append base channels that are not blocked or hidden by the profile
    for each ch in baseChannels
        skip = false
        cTitle = normalizeProfileKey(toStr(ch.title))
        cUrl = LCase(toStr(ch.url))
        if blockedNames.DoesExist(cTitle) or hiddenNames.DoesExist(cTitle) then
            skip = true
        end if
        if not skip then
            for each dom in blockedDomains
                if InStr(1, cUrl, dom) > 0 then
                    skip = true
                    exit for
                end if
            end for
        end if
        if not skip then
            result.Push(ch)
        end if
    end for

    return result
end function
