# Legal Notice, Terms of Use, Privacy Policy, and DMCA Policy

**Project:** `Bwillou1/free-your-tv`
**License:** MIT License (see `LICENSE`)
**Last Updated:** December 28, 2026

> **Important Notice:** This document is provided as a transparent open-source project policy and disclaimer. It does not constitute formal legal advice. Users, contributors, and forks remain solely responsible for complying with the laws of their jurisdiction.

---

## 1. Nature of the Software

**free-your-tv** is a free, open-source, client-side web media player, regional TV launcher, and decentralized remote-control interface distributed under the MIT License.

- It is **not** a cable provider, broadcaster, IPTV reseller, or subscription service.
- It operates **without** centralized application servers, user accounts, subscriptions, advertisements, or third-party analytics trackers.
- It does **not** host, store, cache centrally, transcode, re-stream, record, or distribute any video, audio, or copyrighted broadcast files.
- The source repository does **not** contain hardcoded `.m3u` or `.m3u8` video stream URLs or static playlists.

---

## 2. Dynamic Third-Party Public Directories

When executed in a user's browser or device, **free-your-tv** queries publicly available, community-maintained directories and metadata services directly from the client, such as:

- `iptv-org/api` and `iptv-org/iptv` (public channel metadata, blocklist, and stream directory indexes)
- `epg.pw` (public XMLTV electronic program guide schedules)
- Regional free ad-supported streaming TV (FAST) playlist generators such as `BuddyChewChew/app-m3u-generator`
- Official broadcaster websites and native app links (`ICI TOU.TV`, `TVA+`, `Noovo`, `Tele-Quebec`, `CBC Gem`, `Pluto TV`, `Tubi`, `YouTube`, `Plex`, `France.tv`, `Arte`, etc.)

We do **not** control, operate, endorse, or guarantee the availability, legality, geographic licensing, or accuracy of any third-party stream, playlist, logo, or program schedule. All external media is fetched directly from the third-party host by the user's own device.

---

## 3. Anti-Circumvention and Stream Shield Policy

**free-your-tv** strictly prohibits and actively blocks DRM circumvention:

- The built-in client-side Stream Shield rejects streams flagged on the public `iptv-org` blocklist.
- The HLS player disables Encrypted Media Extensions (`emeEnabled: false`) and software AES decryption (`enableSoftwareAES: false`).
- Encrypted HLS manifests (other than explicit `METHOD=NONE`) and DRM license systems are refused and stopped automatically.
- Restricted HTTP responses (`401`, `403`, `451`) halt playback immediately.
- We do **not** provide tools, proxies, VPNs, keys, or instructions to bypass paywalls, authentication, or geographic restrictions.

---

## 4. User Responsibility and Acceptable Use

By using **free-your-tv**, you agree that:

1. You are solely responsible for determining whether viewing or accessing any third-party stream or official shortcut is lawful in your country, province, or state.
2. You will not use this software to infringe copyrights, bypass paywalls, circumvent geographic locks, or access unauthorized commercial broadcasts.
3. If you supply or configure any custom stream or playlist locally on your device, you warrant that you have the legal right to access that content.
4. You use official broadcaster shortcuts subject to each broadcaster's own terms of service and privacy policy.

---

## 5. Privacy Policy (Zero-Tracking Architecture)

**free-your-tv** is designed to collect **no personal data**:

- **No accounts or passwords:** No registration, email address, phone number, or payment information is ever requested or stored by the project.
- **No analytics or ad trackers:** The application contains no third-party advertising networks, tracking pixels, behavioral telemetry, or cookies for profiling.
- **Local storage only:** Preferences (selected language, country, wallpaper, volume, text scale, and pinned favorite channel IDs) are stored exclusively in your own browser's `localStorage`.
- **Optional IP-based region hint:** When estimating a local region, a client-side request may be sent directly from your browser to a public geolocation endpoint (`ipwho.is`). The response is never persisted, logged, or sent to any project server.
- **Decentralized pairing (Nostr):** Optional mobile-to-TV remote pairing uses user-selected public Nostr relays with NIP-44 end-to-end encryption. Pairing keys are generated client-side on your devices.

---

## 6. Trademarks and No Affiliation Disclaimer

All channel names, logos, service marks, and trademarks displayed dynamically inside the interface belong to their respective owners.

**free-your-tv** is an independent open-source project and is **not** affiliated with, endorsed by, sponsored by, or connected to any broadcaster, telecom operator, or hardware manufacturer, including but not limited to Videotron, Helix, Bell, CBC/Radio-Canada, TVA, Noovo, Tele-Quebec, Corus, Rogers, Roku, Apple, Google, Amazon, Samsung, LG, Pluto TV, Tubi, Plex, YouTube, France Televisions, or Arte.

---

## 7. Copyright, DMCA, and Removal Requests

Although **free-your-tv** does not host or store any media content or static stream URLs, we respect intellectual property rights and take removal requests seriously.

If you are a copyright holder or authorized agent and believe that:
- This repository contains infringing code, imagery, or text, or
- A specific channel name or official shortcut metadata entry should be removed,

please submit your request on GitHub using **one** of these methods (no personal email address required):

- **GitHub Issue (public):** open an issue at `https://github.com/Bwillou1/free-your-tv/issues` describing the item to remove (do not post sensitive personal contact details publicly).
- **Pull Request (direct removal):** submit a pull request against the repository removing or correcting the relevant metadata entry.
- **Private GitHub report:** use GitHub's private reporting option in the repository's **Security** tab (`Report a vulnerability` / private advisory) if you prefer not to post details publicly.

Please include:
1. Identification of the copyrighted work or trademark.
2. Exact file path or metadata entry in question.
3. Proof or statement of authority to act on behalf of the rights holder.
4. Your preferred GitHub reference for follow-up.

For issues concerning a **live stream URL** appearing dynamically from an upstream community directory, please also submit a removal request directly to the upstream maintainer (`iptv-org/database` or the relevant public playlist repository), as **free-your-tv** synchronizes dynamically from those upstream lists and its blocklist.

Valid repository removal requests are reviewed promptly.

---

## 8. Disclaimer of Warranties and Limitation of Liability

This software is provided **"AS IS"**, without warranty of any kind, express or implied, including but not limited to warranties of merchantability, fitness for a particular purpose, uninterrupted availability, accuracy of program guides, and non-infringement.

In no event shall the authors, maintainers, or contributors be liable for any claim, damages, legal consequences, service interruptions, or other liability arising from, out of, or in connection with the software, third-party streams, external websites, or your use of the application.

---

## 9. Jurisdictional Statutory Alignment

**free-your-tv** is architected to align with major open-source, copyright, and privacy frameworks (primary statutory sources verified via Legal Data Hunter):

- **Canada (Federal):** [Copyright Act, R.S.C., 1985, c. C-42](http://laws-lois.justice.gc.ca/eng/acts/C-42/index.html), including the Notice and Notice regime (sections 41.25, 41.26, and 41.27) and technological protection measure provisions (section 41.1). Because the project hosts no media and stores no subscriber records or personal IP logs, it maintains strict technical neutrality and disables DRM/AES decryption.
- **United States:** Digital Millennium Copyright Act (DMCA), [17 U.S.C. § 512](https://www.law.cornell.edu/uscode/text/17/512) (online service provider liability limitations and notice-and-takedown framework) and [17 U.S.C. § 1201](https://www.law.cornell.edu/uscode/text/17/1201) (prohibition on circumventing technological protection measures).
- **Quebec (Canada):** *Act respecting the protection of personal information in the private sector*, RLRQ c. P-39.1 (as modernized by Law 25; referenced in [DORS-2003-374](http://laws-lois.justice.gc.ca/fra/reglements/DORS-2003-374/index.html) recognizing substantial similarity under Canadian federal privacy law). By operating with zero accounts, zero analytics, zero tracking cookies, and client-side `localStorage` only, **free-your-tv** follows strict privacy-by-design minimization.

---

## 10. Modifications

This policy may be updated at any time by committing changes to `LEGAL.md` in the repository. Continued use of the software after updates constitutes acceptance of the revised terms.
