'  ============================================================
'  i18n.brs - Loader for the 4 TV UI languages (en, fr, es, de).
'  Reads the exact JSON copies from roku/locale/*.json (copied 1:1
'  from src/i18n/*.json of the web TV app) and exposes a t(key)
'  helper with dotted-path lookup, mirroring src/i18n/index.ts.
'  ============================================================

sub ensureI18nState()
    if m.i18nLocales = invalid then
        m.i18nLocales = ["en", "fr", "es", "de"]
    end if
    if m.i18nCurrent = invalid or m.i18nCurrent = "" then
        m.i18nCurrent = "en"
    end if
    if m.i18nCache = invalid then
        m.i18nCache = {}
    end if
end sub

sub setLocale(code as string)
    ensureI18nState()
    if code = "" or code = invalid then
        code = "en"
    end if
    found = false
    for each c in m.i18nLocales
        if c = code then
            found = true
        end if
    end for
    if not found then
        code = "en"
    end if
    m.i18nCurrent = code
end sub

function getLocale() as string
    ensureI18nState()
    return m.i18nCurrent
end function

' Load (and cache) a locale JSON from the package filesystem.
sub loadLocale(code as string)
    ensureI18nState()
    if m.i18nCache.DoesExist(code) then
        return
    end if
    path = "pkg:/locale/" + code + ".json"
    raw = ReadAsciiFile(path)
    if raw = invalid or raw = "" then
        m.i18nCache[code] = {}
        return
    end if
    parsed = ParseJson(raw)
    if parsed = invalid then
        m.i18nCache[code] = {}
    else
        m.i18nCache[code] = parsed
    end if
end sub

' Resolve a dotted key like "settings.title" against the current locale.
function t(key as string) as string
    ensureI18nState()
    loadLocale(m.i18nCurrent)
    obj = m.i18nCache[m.i18nCurrent]
    if obj = invalid then
        return key
    end if
    parts = key.Split(".")
    cur = obj
    for each p in parts
        if Type(cur) = "roAssociativeArray" then
            if cur.DoesExist(p) then
                cur = cur[p]
            else
                return key
            end if
        else
            return key
        end if
    end for
    if Type(cur) = "roString" or Type(cur) = "String" then
        return toStr(cur)
    end if
    return key
end function

' Region display label for a country code (regions.* keys).
function regionLabel(code as string) as string
    return t("regions." + UCase(code))
end function

' Localized list of supported locales with display labels.
function getLocaleList() as object
    return [
        { code: "en", label: "English" },
        { code: "fr", label: "Français" },
        { code: "es", label: "Español" },
        { code: "de", label: "Deutsch" }
    ]
end function
