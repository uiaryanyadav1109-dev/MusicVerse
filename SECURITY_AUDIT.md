# MusicVault Security Audit & Hardening Report

**Date:** 2027-01-01  
**Target:** MusicVault (Offline-First React + TypeScript + Vite Progressive Web App)  
**Scope:** Repository, Git history, dependencies, Web/DOM security, CSP/HTTP headers, PWA/Service Worker, local file handling, IndexedDB/Dexie.js, mobile behavior, and CI/CD.

> **Note:** No software application can be guaranteed 100% hack-proof. This report documents the security controls verified and implemented during this audit alongside remaining risks and browser-platform limitations.

---

## 1. Files Inspected
- **Root & Configs:** `.gitignore`, `.gitattributes`, `.env.example`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `public/_headers`, `public/offline.html`, `src/index.html`, `.githooks/pre-commit`, `.github/workflows/security-and-ci.yml`.
- **Source Code:** `src/main.tsx`, `src/App.tsx`, `src/db/database.ts`, `src/audio/AudioEngine.ts`, `src/services/scanner.ts`, `src/services/libraryService.ts`, `src/services/artworkCache.ts`, `src/utils/security.ts`, `src/store/*`, `src/components/*`.
- **Tests & Build Output:** `src/services/libraryService.test.ts`, `src/services/security.test.ts`, `dist/`.

---

## 2. Security Issues Found & Severity

| ID | Finding | Severity | Status |
| :--- | :--- | :--- | :--- |
| SEC-01 | `.gitignore` only excluded `node_modules`, risking accidental commit of `.env*`, keys, DBs, and build artifacts | **High** | **Fixed** |
| SEC-02 | Missing production HTTP security headers (`HSTS`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors`) | **High** | **Fixed** (`public/_headers`) |
| SEC-03 | Audio scanner trusted file extensions alone without verifying file magic-byte signatures | **Medium** | **Fixed** (`hasValidAudioSignature`) |
| SEC-04 | `importBackupJson` lacked payload size cap and strict key/type allow-listing against malformed/prototype-pollution payloads | **Medium** | **Fixed** |
| SEC-05 | Missing file size caps on `.lrc` lyrics and cover art could allow memory exhaustion on malformed files | **Medium** | **Fixed** |
| SEC-06 | Dev-only npm advisories in `vitest` (`tinypool` critical, `@vitest/mocker` moderate) and `workbox-build` (`glob`/`minimatch` moderate) | **Medium (Dev-Only)** | **Documented** (0 prod vulns) |
| SEC-07 | No GitHub Actions CI security workflow or pre-commit secret guard existed | **Low** | **Fixed** |
| SEC-08 | Artwork caching lacked raster-only magic-byte validation (`image/svg+xml` risk) | **Medium** | **Fixed** (`isValidRasterImage`) |
| SEC-09 | Recursive folder walk and `parseBlob` lacked depth/count/timeout bounds | **Medium** | **Fixed** (`MAX_FOLDER_DEPTH=20`, `15s` timeout) |
| SEC-10 | Filenames lacked Unicode BiDi override stripping & backup restore lacked pre-confirm content preview | **Low** | **Fixed** (`sanitizeFileName`, `previewBackupJson`) |

---

## 3. Fixes Implemented
- Hardened `.gitignore` (excluding `.env*`, `dist/`, `build/`, `coverage/`, `*.pem`, `*.key`, `*.pfx`, `*.db`, `*.sqlite*`, IDE files, logs) while allowing `!.env.example`.
- Added `.gitattributes`, `.env.example`, and `.githooks/pre-commit` secret/sensitive-file staging guard.
- Added `public/_headers` with `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, and `Content-Security-Policy` (`frame-ancestors 'none'`).
- Enforced production `<meta http-equiv="Content-Security-Policy">` in `dist/index.html` via `vite.config.ts` (`default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self';`).
- Created `src/utils/security.ts` implementing 16-byte audio magic-header validation (`hasValidAudioSignature`), control-character stripping (`sanitizeText`, `sanitizeMultilineText`), and size limits (`500 MB` audio, `512 KB` `.lrc`, `10 MB` artwork).
- Hardened `importBackupJson` in `src/services/libraryService.ts` with a 5 MB size cap, schema checks, and a strict `ALLOWED_SETTINGS` allow-list.
- Added SHA-pinned CI workflow `.github/workflows/security-and-ci.yml` (`contents: read`, `gitleaks-action`, `npm ci`, `npm audit --omit=dev`, `npm test`, `npm run build`).

---

## 4. Git & `.gitignore` Review
- `git log -n 10 --oneline` and root directory inspection confirmed no `.env` files, private keys, or credentials were committed.
- `.gitignore` now blocks `.env*`, private keys/certs, local DBs, and build artifacts; `.githooks/pre-commit` prevents accidental staging of `.env` or key patterns.

---

## 5. Environment & Secret Review
- MusicVault is a 100% client-side offline PWA with zero server secrets, zero `VITE_*` credentials, and zero API keys.
- `.env.example` documents that no secrets should ever be added to `VITE_*` variables.

---

## 6. Dependency Audit Results
- **`npm audit --omit=dev`:** **0 vulnerabilities** in all production runtime dependencies (`react`, `react-dom`, `dexie`, `music-metadata`, `zustand`, `lucide-react`, `@tanstack/react-virtual`).
- **`npm audit` (includes devDependencies):** 6 advisories in build/test tooling only (`tinypool <=2.1.1` critical and `@vitest/mocker <=4.1.11` moderate via `vitest`; `glob`/`minimatch` moderate via `workbox-build`). Fixing `tinypool` requires a major breaking upgrade to `vitest@5.1.2`. None of these packages are bundled into `dist/`.

---

## 7. XSS & Injection Review
- Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, `new Function()`, or `document.write()` across `src/`.
- All track titles, artist names, album titles, genres, filenames, and `.lrc` lyrics render through React JSX text nodes and are sanitized via `sanitizeText` / `sanitizeMultilineText`.

---

## 8. PWA & Service Worker Security Review
- `vite-plugin-pwa` uses `registerType: 'prompt'` with `cleanupOutdatedCaches: true` so updates wait safely until user confirmation without corrupting active sessions.
- Workbox precaches only local app-shell assets (`30 entries`, `726.76 KiB`); user music files are never stored in Cache Storage.
- `dist/assets/*.js` contains zero runtime `fetch` calls to external APIs or trackers.

---

## 9. Local File Security Review
- Requests read-only access only (`showDirectoryPicker({ mode: 'read' })`, `queryPermission({ mode: 'read' })`).
- Original user music files are never modified, moved, or deleted.
- `hasValidAudioSignature` validates magic bytes before parsing; `URL.createObjectURL` URLs are revoked on deck switch, crossfade completion, and `stop()`.

---

## 10. IndexedDB Security Review
- Data is stored locally in IndexedDB (`MusicVaultDB` via Dexie.js).
- **Important Disclosure:** Browser IndexedDB data is not encrypted at rest by MusicVault and may be accessible to anyone with access to the user's OS account or browser profile.
- `QuotaExceededError` is caught during scanning with an actionable message; `importBackupJson` rejects oversized or malformed payloads.

---

## 11. Mobile Security Review
- Android and iOS Safari use read-only file/folder pickers and never request camera, microphone, location, or contacts permissions.
- **Important Disclosure:** Mobile operating systems (especially iOS Safari) may clear non-persistent IndexedDB/cache storage under low-storage conditions unless persistent storage is granted.

---

## 12. CI/CD Security Review
- `.github/workflows/security-and-ci.yml` restricts `permissions` to `contents: read`, skips Gitleaks on untrusted fork PRs, pins third-party actions to commit SHAs, uses `npm ci`, and runs `npm audit --omit=dev`, `npm test`, and `npm run build`.

---

## 13. Tests Executed
- **`npm audit --omit=dev`:** Passed (`0` vulnerabilities).
- **`npm test` (`vitest run`):** Passed (`2` test files, `8/8` tests passed — `libraryService.test.ts` + `security.test.ts`).
- **`npm run build` (`tsc -b && vite build`):** Passed (`dist/` built with `0` warnings, `30` precached entries).
- **`dist/` scan:** Confirmed `0` `.map` files, `dist/_headers` present, and only static library doc/namespace URLs in `dist/assets/*.js`.

---

## 14. Remaining Risks & Recommended Future Actions
1. **Dev Tooling Advisories:** Evaluate upgrading `vitest` to `v5.x` in a dedicated PR when ready to clear the dev-only `tinypool`/`@vitest/mocker` advisories.
2. **Local Gitleaks Hook:** Run `git config core.hooksPath .githooks` locally to activate `.githooks/pre-commit`, and install `gitleaks` for local CLI scanning.
3. **Branch Protection:** Enable GitHub branch protection on `main` requiring the `security-and-build` workflow to pass before merging.
4. **Physical Device Testing:** Perform manual QA on physical Android Chrome, Samsung Internet, and iOS Safari devices over HTTPS.
