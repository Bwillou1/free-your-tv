'  ============================================================
'  theme.brs - Exact color & metric clone of the TV web CSS
'  (src/styles/tokens.css :root variables + tv.css surfaces).
'  All colors converted to Roku 0xRRGGBBAA format.
'  Note: BrightScript does not support CONST declarations; values
'  are exposed via getter functions for real Roku OS compatibility.
'  ============================================================

function getTheme() as object
    return {
        BG_CANVAS: "0x09090BFF",
        BG_SURFACE: "0x111113FF",
        BG_ELEVATED: "0x18181BFF",
        GLASS_BG: "0x09090BBB",
        GLASS_BG_HOVER: "0x18181BDD",
        HAIRLINE: "0xFFFFFF14",
        HAIRLINE_STRONG: "0xFFFFFF29",
        GLASS_BORDER: "0xFFFFFF14",
        GLASS_BORDER_FOCUS: "0xFFFFFFFF",
        TEXT_PRIMARY: "0xF4F4F5FF",
        TEXT_SECONDARY: "0x8E8E93FF",
        ACCENT_FOCUS: "0xFFFFFFFF",
        ACCENT_LIVE: "0x22C55EFF",
        TILE_BG_FOCUS_RING: "0xFFFFFFFF",
        PLAYER_BACK_BG: "0x0C10188C",
        PLAYER_STATUS_BG: "0x00000073",
        LIBRARY_BG: "0x09090BEC",
        MODAL_OVERLAY_BG: "0x05070CA0",
        SCREEN_W: 1920,
        SCREEN_H: 1080,
        DOCK_X: 132,
        DOCK_Y: 816,
        DOCK_W: 1656,
        DOCK_H: 212,
        DOCK_RADIUS: 20,
        TILE_W: 308,
        TILE_H: 173,
        TILE_RADIUS: 10,
        TILE_GAP: 20,
        GUIDE_X: 132,
        GUIDE_Y: 628,
        GUIDE_W: 1656,
        GUIDE_H: 82,
        GUIDE_RADIUS: 22,
        HEADER_X: 88,
        HEADER_Y: 52,
        PILL_W: 232,
        PILL_H: 46
    }
end function

function getTilePalette() as object
    return [
        "0x111113FF",
        "0x141416FF",
        "0x161618FF",
        "0x121214FF",
        "0x151517FF"
    ]
end function

function getTileColor(seed as string) as string
    ' Faithful port of getUniformTileColor() in core/tileTheme.ts:
    ' hash = (hash * 31 + charCode) >>> 0 ; palette[hash % 5]
    palette = getTilePalette()
    hash = 0
    length = Len(seed)
    for i = 0 to length - 1
        ch = Mid(seed, i + 1, 1)
        code = Asc(ch)
        hash = (hash * 31 + code)
    end for
    idx = hash mod palette.Count()
    if idx < 0 then
        idx = idx + palette.Count()
    end if
    return palette[idx]
end function
