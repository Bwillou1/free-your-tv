# LEGAL — free-your-tv (Roku port)

This Roku SceneGraph port of **free-your-tv** does not host, transmit, or
index any video content. It is a neutral directory browser for public
community-directory streams.

## Stream sources

The port loads its catalog exclusively from the **iptv-org** community
directory API snapshot (`https://iptv-org.github.io/api/`). It does **not**
use the `BuddyChewChew/app-m3u-generator` playlists (`plutotv_ca.m3u`,
`samsungtvplus_ca.m3u`) or any other third-party m3u generator. No stream
URL is ever hardcoded in this port.

## Stream shield

Before any URL reaches the player, the stream gate inspects the HLS
manifest live (HTTP status + `#EXT-X-KEY` encryption/DRM tags). Encrypted
or DRM-protected manifests are rejected. Channel/domain blocklist entries
(community-maintained) are enforced, with a documented kill-switch.

## IP geolocation (ipwho.is)

`ipwho.is` geolocation is **disabled by default** and is **strictly
opt-in**. It is never called automatically on startup. The only way it
runs is when the user explicitly presses **"Detect region by IP"** in
Settings. Pressing that option transmits the device's public IP address
to `https://ipwho.is/` for country resolution. No IP is ever sent
without that explicit user action.

## Local data

User preferences (locale, region, wallpaper, favorites) are stored in the
device registry (`roRegistrySection`). A **"Clear all local data"**
option in Settings resets these to factory defaults, after a two-click
confirmation.

## Trademarks

All channel, broadcaster, and brand names are used solely as factual
directory identifiers. `free-your-tv` is not affiliated with, endorsed
by, or sponsored by any channel, broadcaster, or brand shown. Channel
metadata originates from the iptv-org community directory.

## License

`free-your-tv` (© 2026 William Guindon) is released under the MIT License.
See CREDITS.md for data sources.
