## Summary

<!-- Describe the user-visible change and the architecture decision behind it. -->

## Testing

<!-- List the commands and real-device/browser scenarios you ran. -->

- [ ] `npm run typecheck`
- [ ] `npm run build`
- [ ] Tested the affected TV/remote flow, including D-Pad and Back where applicable.

## Compliance checklist

- [ ] I checked the changed file list and repository contents: no static video URL or playlist was committed.
- [ ] I checked the changed file list and repository contents: no `iptv-org` data file, snapshot, guide export, logo dump, or blocklist export was committed.
- [ ] Public IPTV metadata, streams, guides, locales, categories, and blocklist data are loaded dynamically by the client and cached only in browser storage.
- [ ] Native apps are shown only when detected through the native bridge; web/TV shortcuts are labelled separately and are not represented as installed apps.
- [ ] The change does not bypass DRM, encryption, geo-restrictions, or access controls.
- [ ] No credentials, pair tokens, private keys, or personal data are included.
- [ ] Roku D-Pad focus, Back behavior, readable typography, and Android-only system settings were considered.
- [ ] Relevant English copy and all four locale dictionaries were updated.

## Screenshots or device notes

<!-- Add sanitized screenshots or describe Roku/Android TV verification here. -->
