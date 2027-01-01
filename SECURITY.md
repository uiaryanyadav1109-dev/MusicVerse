# Security Policy — MusicVault

## Security Architecture
MusicVault is a 100% client-side, offline-first Progressive Web App (PWA):
- **Zero Backend / Zero Accounts:** No user accounts, no cloud music uploads, no telemetry, and no advertising trackers.
- **Strict Production CSP & HTTP Headers:** Configured in `vite.config.ts`, `public/_headers`, and `vercel.json` (`default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Strict-Transport-Security`).

## File Import & Metadata Protections
- **Read-Only Access:** MusicVault only accesses files/folders explicitly chosen by the user (`mode: 'read'`) and never modifies or deletes original files on disk.
- **Magic-Byte Validation:** Audio files are checked against known 16-byte audio signatures (`hasValidAudioSignature`) and capped at `500 MB` per file, `15,000` files per batch, and `20` folder depth levels.
- **Raster-Only Artwork:** Embedded and folder cover art is validated against JPEG, PNG, WebP, and GIF magic bytes (`isValidRasterImage`, `<= 10 MB`), rejecting `image/svg+xml` payloads.
- **Sanitized Text & Bounded Parsing:** `parseBlob` runs with a `15s` timeout; filenames, tags, and `.lrc` lyrics (`<= 512 KB`) strip control/BiDi characters and render strictly as escaped React text nodes.

## Local Storage & Privacy Disclosure
- **IndexedDB (`MusicVaultDB` via Dexie.js):** Stores imported tracks, deduplicated artwork blobs, playlists, playback state, and settings locally in the user's browser profile.
- **Important:** Browser IndexedDB storage is **not encrypted at rest** by MusicVault. Anyone with access to the user's device or OS/browser profile may be able to read locally stored data.
- **Service Worker Scope:** Workbox precaches only application-shell assets—never user music files or secrets.

## Reporting a Vulnerability
If you discover a security issue, please report it privately via GitHub Security Advisories on the repository rather than opening a public issue with exploit details.
