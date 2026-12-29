# Security Policy

## Supported Versions

Because **free-your-tv** is a lightweight, client-side web application and launcher, security updates are continuously applied to the main branch and the latest release.

| Version | Supported          |
| ------- | ------------------ |
| main    | :white_check_mark: |
| < 1.0   | :x:                |

## Scope & Threat Model

This project runs entirely client-side with zero backend servers, no user accounts, and no tracking. We particularly welcome reports regarding:

- **Blocklist & Filter Bypass:** Vulnerabilities allowing restricted, geo-blocked, or explicitly blocklisted streams to bypass client-side filtering rules.
- **Cross-Site Scripting (XSS) or DOM Injection:** Vulnerabilities triggered when parsing external `#EXTM3U` manifests, channel metadata from `iptv-org/api`, or user-imported playlists.
- **Nostr & QR Pairing Security:** Issues affecting the integrity, privacy, or session isolation of the decentralized Nostr pairing mechanism between the mobile remote PWA and the TV client.
- **Content Security Policy (CSP) & CORS Bypasses:** Weaknesses in the static web deployment or Roku/TV client sandboxing.

### Out of Scope
- Availability, content, or third-party server security of external public IPTV streams (`iptv-org`).
- Uptime or security of third-party public Nostr relays.
- Vulnerabilities requiring physical access to an unlocked TV or mobile device.

## DMCA & Copyright Compliance

**free-your-tv** does **not** host, store, proxy, or distribute any video streams, media files, or static `.m3u` playlists within this repository.

- All channel metadata is queried dynamically on the client side from the open-source public index provided by `iptv-org/api`.
- The application strictly filters for publicly available, legitimate free-to-air streams and verifies `#EXTM3U` availability directly from the user's browser.
- If a third-party stream indexed upstream violates copyright or licensing terms, please submit a removal request directly to the upstream `iptv-org` repository so it is delisted globally, or report a blocklist omission privately using the process below.

## Reporting a Vulnerability

Please **do not** report security vulnerabilities or blocklist bypasses through public GitHub issues.

Instead, please report them privately using one of the following methods:

1. **GitHub Private Vulnerability Reporting (Preferred):** Go to the **Security** tab of this repository, select **Advisories**, and click **Report a vulnerability**.
2. **Direct Contact:** If you cannot use GitHub Advisories, open a minimal issue asking for a private contact channel without disclosing any technical details of the vulnerability.

### What to Include
- A clear description of the vulnerability, blocklist bypass, or compliance concern and its potential impact.
- Step-by-step instructions or a proof-of-concept (PoC) to reproduce the issue.
- Affected browser, TV platform (e.g., Roku, Tizen, webOS, Android TV), or component.

## Response Timeline

- **Acknowledgment:** Within **72 hours** of your report.
- **Assessment & Fix:** We aim to validate the issue and release a patch on `main` within **7 to 14 days**, depending on severity.
