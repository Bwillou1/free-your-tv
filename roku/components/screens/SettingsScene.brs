'  ============================================================
'  SettingsScene.brs - Frosted settings modal.
'  1:1 clone of the web .glass-modal settings panel: language,
'  region, wallpaper, pairing, and close. Uses a LabelList for
'  D-Pad navigation. Changes persist via storage.brs.
'  Parent requests use the observeField pattern (requestClose,
'  regionChanged, wallpaperChanged, openPairing, headerRefresh).
'  Privacy & local data (legal remediation): opt-in IP region
'  detection (ipwho.is) and a 2-click "clear all local data".
'  ============================================================

sub init()
    m.overlay = m.top.findNode("overlay")
    m.panel = m.top.findNode("panel")
    m.title = m.top.findNode("title")
    m.list = m.top.findNode("list")
    m.footer = m.top.findNode("footer")
    m.statusLabel = m.top.findNode("statusLabel")
    m.legalLabel = m.top.findNode("legalLabel")

    m.wallpapers = getWallpaperList()
    m.regions = getRegionList()
    m.locales = getLocaleList()

    m.clearArmed = false
    m.list.observeField("itemSelected", "onSettingSelected")
end sub

sub open()
    m.prefs = m.top.prefs
    if m.prefs = invalid then
        m.prefs = loadPrefs()
    end if
    setLocale(m.prefs.locale)
    m.title.text = t("settings.title")
    m.footer.text = "OK: change  /  " + t("settings.close")
    m.legalLabel.text = t("app.nonAffiliation")
    setStatus("")
    renderList()
    m.overlay.visible = true
    m.panel.visible = true
    m.title.visible = true
    m.list.visible = true
    m.statusLabel.visible = true
    m.footer.visible = true
    m.legalLabel.visible = true
    m.list.setFocus(true)
end sub

sub close()
    m.top.prefs = m.prefs
    m.overlay.visible = false
    m.panel.visible = false
    m.title.visible = false
    m.list.visible = false
    m.statusLabel.visible = false
    m.footer.visible = false
    m.legalLabel.visible = false
    m.top.requestClose = true
end sub

' ---- Status message helper ----
sub setStatus(msg as string)
    if msg = "" or msg = invalid then
        m.statusLabel.text = ""
        m.statusLabel.visible = false
    else
        m.statusLabel.text = msg
        m.statusLabel.visible = true
    end if
end sub

sub renderList(keepFocusIdx = -1 as integer)
    regionLabel = m.prefs.region
    for each rg in m.regions
        if rg.code = m.prefs.region then
            regionLabel = rg.label + " (" + rg.code + ")"
        end if
    end for
    wpName = ""
    if m.prefs.wallpaperIdx >= 0 and m.prefs.wallpaperIdx < m.wallpapers.Count() then
        wpName = m.wallpapers[m.prefs.wallpaperIdx].caption
    end if

    root = CreateObject("roSGNode", "ContentNode")
    addRow(root, t("settings.language") + ":  " + UCase(m.prefs.locale))
    addRow(root, t("settings.region") + ":  " + regionLabel)
    addRow(root, t("settings.wallpaper") + ":  " + wpName)
    addRow(root, t("nav.pair") + " (QR)")
    addRow(root, "GitHub: Bwillou1/free-your-tv (QR)")
    profUrl = loadProfileUrl()
    profLbl = "Local profile"
    if m.prefs.locale = "fr" then
        profLbl = "Profil local"
    else if m.prefs.locale = "es" then
        profLbl = "Perfil local"
    else if m.prefs.locale = "de" then
        profLbl = "Lokales Profil"
    end if
    if profUrl <> "" then
        profLbl = profLbl + ":  " + Left(profUrl, 34)
    else
        if m.prefs.locale = "fr" then
            profLbl = profLbl + ":  Aucun"
        else if m.prefs.locale = "es" then
            profLbl = profLbl + ":  Ninguno"
        else if m.prefs.locale = "de" then
            profLbl = profLbl + ":  Keines"
        else
            profLbl = profLbl + ":  None"
        end if
    end if
    addRow(root, profLbl)
    addRow(root, t("settings.clearData"))
    addRow(root, t("settings.close"))
    m.list.content = root
    if keepFocusIdx >= 0 then
        m.list.jumpToItem = keepFocusIdx
    end if
    m.title.text = t("settings.title")
    m.footer.text = "OK: change  /  " + t("settings.close")
    m.legalLabel.text = t("app.nonAffiliation")
end sub

sub addRow(root as object, title as string)
    node = root.CreateChild("ContentNode")
    node.title = title
end sub

sub onSettingSelected()
    idx = m.list.itemSelected
    if idx = 0 then
        ' Language: cycle through locales.
        cur = 0
        for i = 0 to m.locales.Count() - 1
            if m.locales[i].code = m.prefs.locale then
                cur = i
            end if
        end for
        m.prefs.locale = m.locales[(cur + 1) mod m.locales.Count()].code
        setLocale(m.prefs.locale)
        savePrefs(m.prefs)
        renderList(0)
        m.top.headerRefresh = true
    else if idx = 1 then
        ' Region: cycle through regions, then reload the catalog.
        cur = 0
        for i = 0 to m.regions.Count() - 1
            if m.regions[i].code = m.prefs.region then
                cur = i
            end if
        end for
        m.prefs.region = m.regions[(cur + 1) mod m.regions.Count()].code
        savePrefs(m.prefs)
        renderList(1)
        m.top.headerRefresh = true
        m.top.regionChanged = true
    else if idx = 2 then
        ' Open visual wallpaper gallery picker (with auto-change toggle).
        m.top.openWallpaperPicker = false
        m.top.openWallpaperPicker = true
    else if idx = 3 then
        ' Pairing (QR code).
        m.top.openPairing = true
    else if idx = 4 then
        ' GitHub repository QR code modal.
        m.top.openGithubQr = true
    else if idx = 5 then
        ' Local profile.json HTTPS URL dialog (survives app updates).
        openProfileDialog()
    else if idx = 6 then
        ' Clear all local data - two-click confirmation.
        runClearData()
    else if idx = 7 then
        close()
    end if
end sub

sub openProfileDialog()
    dlg = CreateObject("roSGNode", "StandardKeyboardDialog")
    loc = m.prefs.locale
    if loc = "fr" then
        dlg.title = "Profil local (profile.json)"
        dlg.message = ["Entrez l'URL HTTPS de votre profile.json (ex. depuis profile-builder.html). Vous etes seul responsable des flux ajoutes et de la securite."]
        dlg.buttons = ["Enregistrer", "Effacer", "Annuler"]
    else if loc = "es" then
        dlg.title = "Perfil local (profile.json)"
        dlg.message = ["Introduce la URL HTTPS de tu profile.json. Eres el unico responsable de los flujos agregados y de la seguridad."]
        dlg.buttons = ["Guardar", "Borrar", "Cancelar"]
    else if loc = "de" then
        dlg.title = "Lokales Profil (profile.json)"
        dlg.message = ["Gib die HTTPS-URL deiner profile.json ein. Du bist allein verantwortlich fuer Rechtmaessigkeit und Sicherheit."]
        dlg.buttons = ["Speichern", "Loeschen", "Abbrechen"]
    else
        dlg.title = "Local profile (profile.json)"
        dlg.message = ["Enter the HTTPS URL of your profile.json (from profile-builder.html). You are solely responsible for added streams and security risks."]
        dlg.buttons = ["Save", "Clear", "Cancel"]
    end if
    dlg.text = loadProfileUrl()
    dlg.observeField("buttonSelected", "onProfileDialogButton")
    m.profileDialog = dlg
    m.top.getScene().dialog = dlg
end sub

sub onProfileDialogButton()
    dlg = m.profileDialog
    if dlg = invalid then
        return
    end if
    btn = dlg.buttonSelected
    entered = trimStr(toStr(dlg.text))
    m.top.getScene().dialog = invalid
    m.profileDialog = invalid

    if btn = 0 then
        if entered = "" then
            clearProfileUrl()
            setStatus("Profile cleared")
            renderList(5)
            m.top.profileChanged = false
            m.top.profileChanged = true
        else if isValidProfileHttpsUrl(entered) then
            saveProfileUrl(entered)
            setStatus("Profile saved")
            renderList(5)
            m.top.profileChanged = false
            m.top.profileChanged = true
        else
            setStatus("Invalid HTTPS URL")
        end if
    else if btn = 1 then
        clearProfileUrl()
        setStatus("Profile cleared")
        renderList(5)
        m.top.profileChanged = false
        m.top.profileChanged = true
    end if
    m.list.setFocus(true)
end sub

' ---- Clear all local data (two-click confirm) ----
sub runClearData()
    if not m.clearArmed then
        m.clearArmed = true
        setStatus(t("settings.clearDataConfirm"))
    else
        m.clearArmed = false
        clearAllLocalData()
        clearProfileUrl()
        m.prefs = loadPrefs()
        setLocale(m.prefs.locale)
        savePrefs(m.prefs)
        renderList(6)
        setStatus(t("settings.clearDataDone"))
        m.top.headerRefresh = true
        m.top.regionChanged = true
        m.top.wallpaperChanged = true
        m.top.profileChanged = false
        m.top.profileChanged = true
    end if
end sub

function handleKey(key as string, press as boolean) as boolean
    return onKeyEvent(key, press)
end function

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then
        return false
    end if
    if key = "back" then
        close()
        return true
    end if
    return false
end function
