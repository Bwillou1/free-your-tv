# Legal, Copyright, Privacy & Compliance Notice

**Last updated:** December 29, 2026

> **Scope note:** This document describes the actual architecture and known limitations of `Bwillou1/free-your-tv` across its Web/PWA and native packages. It is not legal advice and does not claim automatic eligibility for any statutory safe harbor in any jurisdiction.

---

## 1. What the Project Does

`free-your-tv` is an independent, volunteer-developed software interface. It may retrieve third-party channel directories, metadata, programme-guide data, and media URLs from external services. The Project does not own the third-party streams or other third-party content made accessible through the interface, and it grants no rights in that content. It is not operated by or affiliated with any broadcaster, streaming provider, device maker, or platform.

The Project does not grant users any rights in third-party streams, schedules, logos, programme descriptions, or other content. A public URL, public directory entry, successful playback test, blocklist status, or availability over HTTPS is **not** evidence that a stream is authorized, licensed for your territory, or permitted by its provider's terms. Availability and permissions may change without notice.

Unless a source is expressly identified in the Project's rights register as approved for a stated territory and use, the Project makes no representation that it is authorized for embedding, playback, caching, redistribution, or commercial use. Do not rely on this software to access a stream unless you are independently entitled to access it.

### How the Architecture Works (Plain-Language Analogy)

For non-technical readers, the Project's technical architecture can be illustrated with a traditional television analogy — **as an explanation of how the software moves data, not as a legal conclusion or guarantee**:

1. **The video player = a receiver / rooftop antenna on the user's side.** Like a receiver that only decodes unencrypted broadcasts and cannot unlock scrambled or paid channels, `free-your-tv` is designed to play unauthenticated streams only and does not support DRM or bypass access controls, logins, or paywalls. *(Platform note: automated manifest/DRM preflight checks currently apply on Web/PWA, not on Roku — see Section 2.)* Unlike a physical antenna receiving free over-the-air broadcasts, however, the fact that an Internet stream is unencrypted or publicly reachable does **not** by itself prove that it is licensed or permitted for playback through third-party software.
2. **The public directory (`iptv-org`) = an external programme guide / tuning directory.** Like a printed TV guide listing channel names, logos, and schedules — plus the direct tuning addresses needed to reach them — `free-your-tv` reads independent third-party directories and EPG feeds (`iptv-org`, `epg.pw`, `epgshare01.online`) to populate its interface. The Project does not operate those directories and does not host the referenced video files.
3. **The user's device = the television in the living room.** When playback starts, the video stream travels directly from the third-party source server to the user's browser or device. The Project operates no video relay, transcoding, or retransmission server between the source and the user. *(Only standard third-party metadata, directory, logo, and remote-configuration requests described in Sections 3 and 5 are fetched separately.)*

## 2. No Circumvention; User Responsibility; Platform Parity

The Project is not designed to decrypt protected streams, defeat DRM, bypass authentication or payment requirements, evade geographic restrictions, or conceal access from a provider. Do not use the Project to circumvent a technological protection measure or access control.

- **Web/PWA client:** checks HLS manifest encryption tags, EME/DRM metadata, and HTTP `401`/`403`/`451` responses, and disables software AES decryption and EME in `hls.js`. These technical checks reduce risk but do **not** certify that any stream is licensed or free of restrictions across all redirects or variants.
- **Roku package:** does **not** currently implement an equivalent HLS manifest/DRM preflight shield. Automatic muted video previews on focus have been disabled in `MainScene.brs`.
- **Remote configuration (`site/config.json`, `site/blocklist.json`):** allows maintainers to disable sources or pause the app, but transient network failures may retain a previously loaded state or snapshot. It is **not** an absolute guarantee of immediate cutoff.

If a stream requires credentials, a subscription, a territorial entitlement, or a provider's application, use the provider's authorized service instead. You are responsible for complying with applicable law and the terms of the relevant provider. A locally entered URL or playlist is not reviewed or endorsed by the maintainers. The Project may disable a source or feature at any time, including while a rights or security concern is reviewed.

## 3. Third-Party Names, Marks & Services

Third-party product, service, channel, and company names and logos (including Roku, Android TV/Google TV, LG webOS, Samsung Tizen, YouTube, TVA+, Noovo, Télé-Québec, ICI TOU.TV, CBC Gem, France.tv, Arte, Pluto TV, Tubi, and Plex) belong to their respective owners and are used solely to identify the relevant third-party service or compatibility. Their appearance does **not** imply affiliation, sponsorship, endorsement, approval, licensing, or partnership.

`free-your-tv` is an independent project and is not endorsed by any broadcaster, streaming provider, device maker, or platform mentioned in the Project.

External services that may be contacted directly by the user's device include (see `CREDITS.md` for full list):
- `iptv-org/api` and `iptv-org/iptv`
- EPG providers: `epg.pw`, `epgshare01.online`
- GitHub Pages (remote configuration and blocklist files)
- Third-party broadcasters, logo hosts, and official streaming apps/links
- Optional `ipwho.is` (approximate region estimation — **disabled by default**, only called when the user explicitly clicks the detect-region button in Settings)
- Optional user-selected Nostr relays (QR remote pairing)

## 4. Copyright and Rights-Holder Notices

> **No public DMCA issues / no email address published here.** Do **not** post statutory legal notices, personal addresses, phone numbers, credentials, private keys, or non-public evidence in a public GitHub issue, comment, or pull request.

- **For content hosted on GitHub** (code, files, releases, or pages hosted by GitHub), use [GitHub's official DMCA takedown process](https://docs.github.com/en/site-policy/content-removal-policies/dmca-takedown-policy). An issue in `Bwillou1/free-your-tv` does not replace GitHub's process.
- **For rights-holder requests concerning non-GitHub elements controlled by the Project**, use the [private notice form](https://forms.gle/urCYH4BS1yDmVh2L9) (responses are kept private and are not published on GitHub). Do not use GitHub Private Vulnerability Reporting as a substitute for a formal IP notice channel.
- **Technical blocklist corrections (no personal data, no legal notices)** may be submitted using `.github/ISSUE_TEMPLATE/dmca_or_blocklist.yml`.

### Jurisdiction-Specific Notes (No Automatic Safe Harbor Claim)
- **United States:** `17 U.S.C. §512(c)` applies to hosting user-stored material; `§512(d)` addresses information-location tools separately under statutory conditions (`§512(c)(3)`, `§512(i)`). This Project does **not** claim automatic eligibility for `§512` safe harbor or status as a registered DMCA-designated agent. A knowingly material misrepresentation in a notice may result in liability under `§512(f)`. Do **not** send a DMCA counter-notice without reviewing its legal consequences and obtaining qualified advice, as it can disclose personal information and lead to litigation.
- **Canada / Quebec:** Canada does not have a DMCA regime. Under the *Copyright Act* (`ss. 27(2.3)–(2.4), 31.1, 41.25–41.27`), a service provided primarily to enable copyright infringement can incur liability if actual infringement results; statutory notice-and-notice rules apply only to designated categories of providers. A statutory notice under `s. 41.25` must not include settlement offers or payment demands.
- **European Union:** The Digital Services Act (`Regulation (EU) 2022/2065`, art. 16) applies to hosting service providers; copyright rules (`Directive 2001/29/EC`, `C-527/15 Filmspeler`) remain distinct. This notice does not certify that the Project is exempt or qualifies as an intermediary host under the DSA.

---

## 5. Privacy & Network Disclosure (Real Behavior)

`free-your-tv` has no user accounts, no passwords, no payments, and no central application server operated by the Project. **However, "no central server" does NOT mean "no data transmitted"**:

### Direct Network Requests
When displaying channels, guides, logos, configuration, or streams, the user's device contacts third-party domains directly (listed in Section 3 and `CREDITS.md`). Each third party receives standard technical request data (including **source IP address**, timestamp, requested URL, and device/browser headers) according to its own privacy policy and retention rules.

### Approximate Region (`ipwho.is`)
When approximate region detection is active, the client sends a network request to `ipwho.is`, which necessarily reveals the **source IP address** to that provider. While the application does not persist the IP address or response beyond runtime memory, it cannot guarantee whether `ipwho.is` logs requests. Users may choose their region manually.

### Local On-Device Storage
- **`localStorage`:** stores user preferences and flags (including `acceptedDisclaimer`, a boolean without legal audit proof).
- **`IndexedDB` and `Cache API`:** cache dynamic API/catalog snapshots (which may include channel IDs, metadata, and stream URLs — **not** video files hosted by broadcasters). The 6-hour TTL governs freshness only; **stale cached copies may be reused when a source is unreachable**. Cached data stays on the device until evicted or cleared by the user via browser/device site-data settings.
- **EU / ePrivacy (`Directive 2002/58/EC`, art. 5(3)):** `localStorage`, `IndexedDB`, and `Cache API` constitute storage/access on terminal equipment and must be evaluated per purpose against the strictly-necessary exception or consent requirements.

### Nostr Remote Pairing (NIP-44)
If the user enables QR remote pairing, message **bodies** are encrypted end-to-end with NIP-44 between paired devices. However, **relay connections and public event metadata** (such as public keys, timestamps, and tags) are visible to the relays chosen by the user. The Project does not operate those relays and cannot guarantee their logging, retention, or deletion policies.

### Legal Frameworks & Rights
- **Quebec (`RLRQ, c. P-39.1` / Law 25):** applies where personal information is collected/used/disclosed in the course of carrying on an enterprise (see arts. 3.1–3.3, 8, 8.1–8.2, and art. 17 for transfers outside Quebec).
- **Canada (`PIPEDA`, s. 4):** applies to commercial activities.
- **European Union (`GDPR`, arts. 3, 4, 13):** an IP address may constitute personal data under art. 4; legal bases, recipients, transfers, and retention periods must be confirmed per deployment/edition.

---

## 6. Disclaimer & Limitation of Liability

THE SOFTWARE AND ANY PROJECT MATERIALS ARE PROVIDED "AS IS" AND "AS AVAILABLE", WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW. The maintainers do not warrant that the software, any directory, stream, programme guide, logo, or external service is accurate, lawful, available, secure, uninterrupted, suitable for a particular purpose, or non-infringing.

TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, NO MAINTAINER OR CONTRIBUTOR WILL BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL LOSS, OR FOR LOSS OF DATA, USE, GOODWILL, REVENUE, OR PROFITS, ARISING FROM OR RELATING TO THE SOFTWARE OR THIRD-PARTY SERVICES, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH LOSS.

Nothing in this notice excludes or limits liability, remedies, or rights that cannot lawfully be excluded or limited, including any mandatory consumer rights (or non-excludable liability under Civil Code of Québec arts. 1471, 1474–1476). This notice does not grant permission to use third-party content, does not bind third-party rights holders, and does not assert that continued use after updates constitutes binding contractual acceptance where express assent is required by law.
