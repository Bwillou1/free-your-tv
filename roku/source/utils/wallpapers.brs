'  ============================================================
'  wallpapers.brs - Wallpaper list clone of src/config/wallpapers.ts.
'  URLs point to the deployed app wallpapers (CC0). No video streams.
'  ============================================================

function getWallpaperList() as object
    base = "https://bwillou1.github.io/free-your-tv/app/wallpapers/"
    return [
        { url: base + "01-tateyama-kurobe-alpine-route.jpg", caption: "Tateyama Kurobe Alpine Route" },
        { url: base + "02-lake-pukaki.jpg", caption: "Lake Pukaki and Aoraki / Mount Cook" },
        { url: base + "03-lake-tekapo-lupins.png", caption: "Lupins at Lake Tekapo" },
        { url: base + "04-tongariro-alpine-crossing.jpg", caption: "Tongariro Alpine Crossing" },
        { url: base + "05-aurora-borealis.jpg", caption: "Aurora Borealis over a Lake" },
        { url: base + "06-osorezan-lake-usoriyama.jpg", caption: "Lake Usoriyama at Osorezan" },
        { url: base + "07-lake-tahoe-autumn-island.jpg", caption: "Autumn Island on Lake Tahoe" },
        { url: base + "08-ecola-shoreline-sunset.jpg", caption: "Ecola State Park at Sunset" },
        { url: base + "09-california-desert-dunes.jpg", caption: "California Desert Dunes" },
        { url: base + "10-deep-winter-fog.jpg", caption: "Deep Winter Fog" },
        { url: base + "11-cherry-spring-blossoms.jpg", caption: "Cherry Spring Blossoms" },
        { url: base + "12-korean-new-year-fireworks.jpg", caption: "Korean New Year Fireworks" },
        { url: base + "13-abstract-music-notes.jpg", caption: "Abstract Music Notes" }
    ]
end function

function getRegionList() as object
    return [
        { code: "CA", label: "Canada" },
        { code: "US", label: "United States" },
        { code: "MX", label: "Mexico" },
        { code: "FR", label: "France" },
        { code: "BE", label: "Belgium" },
        { code: "CH", label: "Switzerland" },
        { code: "GB", label: "United Kingdom" },
        { code: "DE", label: "Germany" },
        { code: "AT", label: "Austria" },
        { code: "ES", label: "Spain" }
    ]
end function
