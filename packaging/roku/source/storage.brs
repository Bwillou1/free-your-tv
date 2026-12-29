function loadPrefs() as object
    sec = CreateObject("roRegistrySection", "freeYourTv")
    locale = "fr"
    region = "CA"
    wallpaperIdx = 0
    favs = []

    if sec.Exists("locale") then locale = sec.Read("locale")
    if sec.Exists("region") then region = sec.Read("region")
    if sec.Exists("wallpaperIdx") then wallpaperIdx = Val(sec.Read("wallpaperIdx"))
    if sec.Exists("favorites") then
        parsed = ParseJson(sec.Read("favorites"))
        if parsed <> invalid and Type(parsed) = "roArray" then favs = parsed
    end if

    return {
        locale: locale,
        region: region,
        wallpaperIdx: wallpaperIdx,
        favorites: favs
    }
end function

sub savePrefs(prefs as object)
    sec = CreateObject("roRegistrySection", "freeYourTv")
    sec.Write("locale", prefs.locale)
    sec.Write("region", prefs.region)
    sec.Write("wallpaperIdx", Str(prefs.wallpaperIdx).Trim())
    sec.Write("favorites", FormatJson(prefs.favorites))
    sec.Flush()
end sub

function isFavoriteId(favs as object, chId as string) as boolean
    target = LCase(chId)
    for each f in favs
        if LCase(f) = target then return true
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
    if not found then nextList.Push(chId)
    return nextList
end function
