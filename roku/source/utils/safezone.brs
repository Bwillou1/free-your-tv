'  ============================================================
'  safezone.brs - Safe-zone overlay for FHD (1920x1080).
'  Mirrors the Roku tv-safe-zone-overlay sample (graphics doc).
'  Draws transparent Title Safe Zone (80%) and Action Safe Zone
'  (90%) outlines over the running scene so you can verify that
'  text and key UI elements fall within the safe areas before
'  publishing. DEV/TEST tool: keep disabled in production.
'  ============================================================

' FHD safe-zone geometry (from the Streaming Store graphics doc).
' Title Safe Zone: 1534x866, offset (192, 106)  -> 80% scale
' Action Safe Zone: 1726x970, offset (96, 53)   -> 90% scale

function SafeZone(scene as object, enabled as boolean) as void
    if scene = invalid then
        return
    end if

    ' Remove the overlay if disabled.
    if not enabled then
        root = scene.findNode("safeZoneOverlay")
        if root <> invalid then
            scene.removeChild(root)
        end if
        return
    end if

    ' Clear any previous overlay before drawing a fresh one.
    existing = scene.findNode("safeZoneOverlay")
    if existing <> invalid then
        scene.removeChild(existing)
    end if

    root = CreateObject("roSGNode", "Group")
    root.id = "safeZoneOverlay"
    root.translation = [0, 0]

    ' Title Safe Zone outline (green).
    title = CreateObject("roSGNode", "Rectangle")
    title.translation = [192, 106]
    title.width = 1534
    title.height = 866
    title.color = "0x00FF0033"
    root.appendChild(title)

    ' Action Safe Zone outline (red).
    action = CreateObject("roSGNode", "Rectangle")
    action.translation = [96, 53]
    action.width = 1726
    action.height = 970
    action.color = "0xFF000022"
    root.appendChild(action)

    ' Labels for clarity.
    lbl = CreateObject("roSGNode", "Label")
    lbl.text = "Title Safe"
    lbl.translation = [192, 106]
    lbl.width = 1534
    lbl.horizAlign = "left"
    lbl.color = "0x00FF00FF"
    lbl.font = "font:SmallestSystemFont"
    root.appendChild(lbl)

    lbl2 = CreateObject("roSGNode", "Label")
    lbl2.text = "Action Safe"
    lbl2.translation = [96, 53]
    lbl2.width = 1726
    lbl2.horizAlign = "left"
    lbl2.color = "0xFF0000FF"
    lbl2.font = "font:SmallestSystemFont"
    root.appendChild(lbl2)

    ' Place on top.
    scene.appendChild(root)
end function
