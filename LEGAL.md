# Legal, Copyright, Privacy & Compliance Notice

**Project:** `Bwillou1/free-your-tv`  
**Maintainer:** William Guindon  
**Version date:** December 30, 2026  
**Legal, copyright, and privacy contact:** `dev@williamguindon.me`

> **Important:** This notice describes the project and its limitations. It is not legal advice, a guarantee of immunity, or a determination of the legality of any specific stream. Mandatory applicable laws prevail. Publishing a notice in a repository does not replace valid contractual acceptance where required by law.

---

## 1. Scope and License

`free-your-tv` is an independent software project. The source code is distributed under the license specified in [LICENSE](LICENSE). This notice does not modify that license, transfer any rights the author does not hold, or restrict the rights granted by that license.

Merely viewing the repository or downloading a copy of the code does not, by itself, establish a separate contract between the maintainer and each user. Any additional contractual terms of use apply only to the extent they are validly presented and accepted under applicable law.

The project, its code, its packages, and its features may change over time. Features, filters, data sources, and takedown mechanisms are not necessarily identical across Web, Android TV, Roku, Tizen, webOS, and third-party forks.

## 2. How the Project Works and Its Limitations

Depending on the version and platform, the software may:
- load channel metadata, logos, programme guides, blocklists, and stream indexes from third-party services or repositories;
- parse third-party indexes or playlists to identify playback URLs;
- display, sort, or rank channels based on selected region or preferences;
- allow the user to launch a video stream and, on some versions or platforms, display a preview;
- load the application, updates, settings, blocklists, or other static files from third-party hosting services.

The project is not a broadcaster, television network, Internet service provider, cable operator, IPTV reseller, or subscription service. It is not designed to operate a central streaming server hosting the audiovisual programmes accessible through the application. User devices request streams directly from their third-party hosts; however, the project may distribute or host software files, web pages, and configuration or blocklist files.

This description is factual and limited. It does not determine the legal classification of the project, its indexes, its features, its hosting, or its acts of presenting or launching streams in any given jurisdiction.

## 3. External Sources and Audiovisual Content

The software may query directories, playlists, guides, and other services that are not operated or controlled by the maintainer. Those sources may include metadata, links, logos, images, channel names, or programme schedules.

The fact that a stream is reachable, listed in a public directory, delivered over HTTPS, unencrypted, or absent from a blocklist does not prove that its distribution or viewing is authorized. A "free" label, channel availability in a region, an HTTP status code, or the absence of a technical restriction does not constitute a license.

The maintainer does not warrant the accuracy or currency of third-party information, its availability, the existence of necessary rights, or the compatibility of any source with territorial rules, broadcaster terms of use, or local law. The presence of a URL in a third-party source is not an endorsement of that URL by the maintainer.

Requests regarding the content or practices of an external service should also be directed to its operator. The maintainer cannot guarantee that an external operator will remove a third-party source.

## 4. Authorized Use and No Circumvention

The software is not intended to bypass a subscription, password, access control, geographic restriction, technological protection measure (TPM), or digital rights management (DRM) system.

The Web implementation includes checks targeting certain blocklist entries, certain encryption or DRM tags, and certain HTTP response codes (and native ports such as Roku implement separate manifest checks). These checks are limited technical safeguards, not a rights verification or an exhaustive detection guarantee. They are not necessarily identical, active, or equivalent across all platforms, native players, versions, or sources, and they may miss a problematic stream or block a lawful one.

The software does not intentionally provide decryption keys, a license service, a proxy, or tools to bypass access restrictions. Users must not modify or use the software to facilitate unauthorized access to a work or neutralize a broadcaster's access controls.

Users remain responsible for verifying, before accessing any stream, that they are authorized to view it in their country and under the broadcaster's terms. Any URL or playlist that a user adds or configures locally must be used only with the necessary permissions.

## 5. Trademarks and No Affiliation

Names, trademarks, logos, programmes, images, and other marks displayed by the application may belong to broadcasters or third parties. The software grants no rights in them.

`free-your-tv` is an independent project. It is not affiliated with, sponsored by, or endorsed by any broadcaster, telecommunications provider, device manufacturer, or third-party service, unless expressly stated in writing by the relevant rights holder. Where third-party marks appear, they serve solely to identify the services or devices to which they relate.

## 6. Privacy and Network Communications

The project does not claim to process "no personal data" merely because it does not operate user accounts. The software does not include a user-account server or media database operated by the maintainer; however, using it involves network communications with third-party providers.

Depending on the platform, version, and features used, the device may communicate with code or page hosts, configuration and update services, channel and playlist directories, TV guide providers, video stream hosts, a weather service, a user-triggered IP geolocation service (`ipwho.is`, disabled by default), or Nostr relays for remote pairing.

During these communications, the relevant providers may receive the user's IP address and technical connection or request metadata. For Nostr pairing, message payloads may be end-to-end encrypted; this does not necessarily conceal metadata such as IP address, public keys, recipients, timestamps, or visible protocol metadata from relays. The maintainer does not control the privacy practices, security, logs, retention periods, or terms of those third-party services. Please review their respective policies.

Preferences or caches may be stored locally on the device (for example in browser storage, IndexedDB, service worker caches, or platform equivalents). The maintainer cannot guarantee device configuration, data erasure, or the behavior of third-party modified builds.

The maintainer does not operate a central telemetry or user profiling system. This statement does not cover GitHub, external providers, forks, or modified builds. Privacy requests may be sent to the contact address at the top of this notice and should specify the platform, version, and service involved without posting sensitive data in a public issue.

## 7. Copyright Notices and Takedown Requests

A rights holder or their authorized agent may send a good-faith notice to the confidential contact listed at the top of this notice. Do not submit personal contact details or sensitive data in a public issue.

Where possible, the notice should include:
- identification of the work or right claimed to be infringed;
- the exact URL, file, line, page, catalog entry, or configuration item concerned;
- an explanation of the rights held and, for an agent, authorization to act;
- the exact location in the repository, application, or release, or the channel name, region, source, and host if loaded dynamically;
- a way to reply to the requester;
- for an applicable statutory notice, the statements, signatures, and details required by that statute.

For a notice under a statutory procedure, the requester must provide the elements required by that law. Public issues, pull requests, and security reports do not necessarily substitute for notice sent to an applicable designated agent. Notices concerning dynamic stream URLs may also be sent to the operator of the relevant directory or playlist, without substituting for notice to the maintainer.

Upon receipt, the maintainer may review the item, request clarification, suspend or remove a project-controlled file or entry, disable a link or setting, block a source, or request removal from an external provider. The maintainer may retain information necessary to handle the request, for security, to defend legal rights, or to comply with a legal obligation. There is no guarantee that the maintainer can remove a resource hosted by a third party, modify an external stream, or act within a fixed timeframe.

The repository contains filters and blocklists; they are incomplete and constitute neither legal validation of unblocked items nor an exhaustive detection mechanism. No continuous monitoring of all third-party content or streams is promised.

### Specific Statutory Procedures

Statutory notice-and-takedown procedures applicable in a given jurisdiction remain governed by that jurisdiction. This notice does not declare that the project qualifies for a safe harbor, exemption, intermediary status, or immunity in any country.

Where a statutory regime requires designation and registration of an agent, those details must be completed and filed in accordance with applicable requirements. Listing a contact in this file or receiving a request via GitHub does not by itself satisfy such an obligation.

## 8. Software Provided Without Warranty

To the fullest extent permitted by applicable law, the software and project files are provided "AS IS" and "AS AVAILABLE", without express or implied warranties of continuous operation, accuracy, security, compatibility, freedom from error or malware, fitness for a particular purpose, or non-infringement.

The maintainer does not warrant the legality, quality, security, authorization, or availability of third-party services, software, channels, streams, playlists, metadata, logos, or schedules. Any warranty that cannot legally be excluded remains applicable.

## 9. Limitation of Liability and User Responsibilities

To the fullest extent permitted by applicable law, the maintainer will not be liable for indirect, incidental, special, or consequential losses resulting from use of the software or a third-party service, including stream unavailability, guide errors, interruptions, incompatibilities, loss of local data, or changes to an external service.

Nothing in this notice excludes or limits any liability that cannot legally be excluded or limited, including mandatory consumer rights.

Where permitted by applicable law and a valid agreement, the user is responsible for third-party claims directly caused by their own content, a URL or playlist they added, unlawful use, or violation of third-party rights. This responsibility does not cover acts or faults of the maintainer and does not reduce mandatory user rights.

## 10. Amendments and Interpretation

The maintainer may revise this notice as the software, its sources, its features, its hosting, or applicable law evolves. The version date at the top of the file will be updated accordingly. A revision does not retroactively alter an already granted license and does not deprive anyone of mandatory rights.

If any provision is held invalid or unenforceable in a jurisdiction, it shall be interpreted to the extent permitted to preserve its lawful purpose, and the remaining provisions shall remain in effect to the extent permitted by that jurisdiction's law. This notice remains subject to mandatory applicable rules and does not purport to override consumer protection laws or jurisdictional rules that cannot be waived by contract.

## 11. Third-Party Forks, Modified Builds, and Unofficial Deployments

`Bwillou1/free-your-tv` is the sole official repository maintained by William Guindon. While the applicable open-source `LICENSE` permits third parties to fork, modify, compile, host, and redistribute the source code in accordance with its terms, any such derivative is operated independently without the maintainer's knowledge or involvement.

Any third-party fork, modified build, custom deployment, mirror, or rehosted instance is operated independently by its respective publisher or operator, who bears sole legal and operational responsibility for its code, configuration, blocklists, data sources, stream indexes, privacy practices, and compliance with applicable laws.

If you fork, modify, or redistribute this software, especially if you alter, bypass, or remove `blocklist.json`, Stream Shield safeguards, DRM/encryption checks, or legal notices, you must:
- clearly label your release or deployment as an unofficial modified derivative;
- remove the original maintainer's name (`William Guindon`), confidential contact address (`dev@williamguindon.me`), and official project branding from your build, interface, and takedown notices (while preserving required copyright notices in the source code as required by the `LICENSE`);
- refrain from stating or implying that your fork or deployment is affiliated with, endorsed by, sponsored by, or operated by the original maintainer.

The original maintainer does not review, monitor, endorse, or assume any liability for third-party forks or unofficial deployments, and takedown or privacy requests concerning a third-party deployment must be directed to that deployment's operator or host.
