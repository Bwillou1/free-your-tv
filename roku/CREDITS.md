# CREDITS — free-your-tv (Roku port)

## Active data sources

- **iptv-org** — community-maintained IPTV directory. The Roku port loads
  its catalog from the iptv-org API snapshot
  (`https://iptv-org.github.io/api/`): `channels.json`, `streams.json`,
  `logos.json`, and the community `blocklist.json`.
  - https://github.com/iptv-org/iptv

## Removed / not used

- **BuddyChewChew/app-m3u-generator** — **not used** by this Roku port.
  The web app previously loaded `plutotv_ca.m3u` and `samsungtvplus_ca.m3u`
  from this generator for Canada; this Roku port does not reference any
  `app-m3u-generator` playlist. Canada channels come from the iptv-org
  directory instead.

## UI / logic references

- TV-side web app layout, colors, and geometry ported from the upstream
  `free-your-tv` web app (`src/styles/*.css`, `src/ui/*.ts`,
  `src/core/*.ts`, `src/streams/*.ts`).

## Assets

- Channel/app logos are rendered from `svgLogo` fields in
  `data/appsRegistry.json` (community-sourced marks, used as factual
  directory identifiers).
- Wallpaper PNGs generated locally for this port.

## License

MIT. See LEGAL.md.
