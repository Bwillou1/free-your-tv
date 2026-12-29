'  ============================================================
'  storage.brs - Persistent TV preferences (locale, region,
'  wallpaper index, favorites). Mirrors src/core/storage.ts +
'  src/core/preferences.ts using roRegistrySection.
'  ============================================================

function loadPrefs() as object
    sec = CreateObject("roRegistrySection", "freeYourTv")

    ' Defaults from the device itself (ifDeviceInfo), not hardcoded.
    dev = detectDeviceRegion()
    locale = dev.locale
    region = dev.country
    wallpaperIdx = 0
    wallpaperIntervalMin = 0
    favs = []

    if sec.Exists("locale") then
        locale = sec.Read("locale")
    end if
    if sec.Exists("region") then
        region = sec.Read("region")
    end if
    if sec.Exists("wallpaperIdx") then
        wallpaperIdx = Val(sec.Read("wallpaperIdx"))
    end if
    if sec.Exists("wallpaperIntervalMin") then
        wallpaperIntervalMin = Int(Val(sec.Read("wallpaperIntervalMin")))
    end if
    if sec.Exists("favorites") then
        parsed = ParseJson(sec.Read("favorites"))
        if parsed <> invalid and Type(parsed) = "roArray" then
            favs = parsed
        end if
    end if

    return {
        locale: locale,
        region: region,
        wallpaperIdx: wallpaperIdx,
        wallpaperIntervalMin: wallpaperIntervalMin,
        favorites: favs
    }
end function

sub savePrefs(prefs as object)
    sec = CreateObject("roRegistrySection", "freeYourTv")
    sec.Write("locale", prefs.locale)
    sec.Write("region", prefs.region)
    sec.Write("wallpaperIdx", toStr(prefs.wallpaperIdx).Trim())
    intervalVal = 0
    if prefs.wallpaperIntervalMin <> invalid then
        intervalVal = prefs.wallpaperIntervalMin
    end if
    sec.Write("wallpaperIntervalMin", toStr(intervalVal).Trim())
    sec.Write("favorites", FormatJson(prefs.favorites))
    sec.Flush()
end sub

function isFavoriteId(favs as object, chId as string) as boolean
    target = LCase(chId)
    for each f in favs
        if LCase(f) = target then
            return true
        end if
    end for
    return false
end function

function toggleFavoriteId(favs as object, chId as string) as object
    target = LCase(chId)
    nextList = []
    found = false
    for each f in favs
        if LCase(f) = target then
            found = true
        else
            nextList.Push(f)
        end if
    end for
    if not found then
        nextList.Push(chId)
    end if
    return nextList
end function

' ---- Clear all local data (web: clearAllLocalData in storage.ts) ----
' Resets every persisted preference (locale, region, wallpaper,
' favorites) to factory defaults. Roku's roRegistrySection is the
' equivalent of the web localStorage/IndexedDB/Cache stores here.
sub clearAllLocalData()
    sec = CreateObject("roRegistrySection", "freeYourTv")
    sec.Write("locale", "fr")
    sec.Write("region", "CA")
    sec.Write("wallpaperIdx", "0")
    sec.Write("wallpaperIntervalMin", "0")
    sec.Write("favorites", "[]")
    sec.Flush()
end sub

' ---- Detect region/locale from the device itself (ifDeviceInfo) ----
' Native, no-network, no-privacy-stake: reads the Roku device's own
' locale + country. This is the primary default source; the ipwho.is
' IP check below remains an opt-in manual refinement only.
' Returns { locale: "fr", country: "CA" }.
function detectDeviceRegion() as object
    locale = ""
    country = ""
    dev = CreateObject("roDeviceInfo")
    if dev <> invalid then
        curLoc = dev.GetCurrentLocale()
        if curLoc <> invalid and curLoc <> "" then
            ' e.g. "fr_CA" -> language "fr", country "CA"
            loc = toStr(curLoc)
            underscore = InStr(1, loc, "_")
            if underscore > 0 then
                locale = trimStr(Left(loc, underscore - 1))
                country = trimStr(Right(loc, Len(loc) - underscore))
            else
                locale = loc
            end if
        end if
        if country = "" then
            cc = dev.GetCountryCode()
            if cc <> invalid and cc <> "" then
                country = UCase(toStr(cc))
            end if
        end if
        if country = "" then
            ucc = dev.GetUserCountryCode()
            if ucc <> invalid and ucc <> "" then
                country = UCase(toStr(ucc))
            end if
        end if
    end if
    ' Normalize to supported locales.
    if locale = "sp" then
        locale = "es"
    end if
    if locale = "" then
        locale = "fr"
    end if
    if country = "" then
        country = "CA"
    end if
    return { locale: locale, country: country }
end function

' ---- Detect region by IP (web: detectSmartRegion in geolocation.ts) ----
' STRICTLY OP-IN: never called automatically. Only triggered by the
' user pressing "Detect region by IP" in settings. Sends the device's
' public IP to ipwho.is to resolve a country code.
' Returns { ok: bool, region: "CA", vpnDetected: bool, city: "" }.
function detectRegionByIp() as object
    port = CreateObject("roMessagePort")
    xfer = CreateObject("roUrlTransfer")
    xfer.SetMessagePort(port)
    xfer.SetUrl("https://ipwho.is/")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.RetainBodyOnError(true)
    body = ""
    status = 0
    if xfer.AsyncGetToString() then
        msg = Wait(7000, port)
        if Type(msg) = "roUrlEvent" then
            status = msg.GetResponseCode()
            body = msg.GetString()
        else
            xfer.AsyncCancel()
        end if
    end if
    if status <> 200 or body = invalid or body = "" then
        return { ok: false, region: "", vpnDetected: false, city: "" }
    end if
    parsed = ParseJson(body)
    if parsed = invalid or Type(parsed) <> "roAssociativeArray" then
        return { ok: false, region: "", vpnDetected: false, city: "" }
    end if
    region = ""
    if parsed.country_code <> invalid then
        region = UCase(trimStr(toStr(parsed.country_code)))
    end if
    vpn = false
    if parsed.is_proxy <> invalid then
        vpn = parsed.is_proxy = true
    end if
    city = ""
    if parsed.city <> invalid then
        city = toStr(parsed.city)
    end if
    if region = "" then
        return { ok: false, region: "", vpnDetected: vpn, city: city }
    end if
    return { ok: true, region: region, vpnDetected: vpn, city: city }
end function
