'  ============================================================
'  apps.brs - Web/TV shortcut tiles for the dock.
'  Loads roku/data/appsRegistry.json (copied 1:1 from
'  src/data/appsRegistry.json) and returns ONLY the web/TV
'  shortcut entries (wordmark tiles). Native Android app
'  launch blocks are intentionally NOT created on Roku.
'  ============================================================

sub loadRegistry()
    if m.registry <> invalid then
        return
    end if
    raw = ReadAsciiFile("pkg:/data/appsRegistry.json")
    if raw = invalid or raw = "" then
        m.registry = []
        return
    end if
    parsed = ParseJson(raw)
    if parsed = invalid or Type(parsed) <> "roArray" then
        m.registry = []
    else
        m.registry = parsed
    end if
end sub

' Return shortcut tiles for a region. Each tile: { id, name, brandColor, textColor, webUrl }.
' Tiles render as wordmark tiles (name on brandColor), matching the web dock.
function getWebTvShortcuts(regionCode as string) as object
    loadRegistry()
    result = []
    cc = UCase(regionCode)
    for each app in m.registry
        if Type(app) = "roAssociativeArray" then
            regions = app.regions
            ' "all" or an array containing the region.
            include = false
            if Type(regions) = "roString" or Type(regions) = "String" then
                if LCase(regions) = "all" then
                    include = true
                end if
            else if Type(regions) = "roArray" then
                for each r in regions
                    if UCase(r) = cc then
                        include = true
                    end if
                end for
            end if
            if include then
                name = ""
                if app.name <> invalid then
                    name = toStr(app.name)
                end if
                if name <> "" then
                    brand = "0x111113FF"
                    if app.brandColor <> invalid then
                        brand = hexColor(toStr(app.brandColor))
                    end if
                    text = "0xFFFFFFFF"
                    if app.textColor <> invalid then
                        text = hexColor(toStr(app.textColor))
                    end if
                    url = ""
                    if app.webUrl <> invalid then
                        url = toStr(app.webUrl)
                    end if
                    result.Push({ id: app.id, name: name, brandColor: brand, textColor: text, webUrl: url })
                end if
            end if
        end if
    end for
    return result
end function
