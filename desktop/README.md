# Vyrnivo Desktop 0.2.1 — Windows preview

Native Tauri 2/React application, separate from the website. Compact desktop interface with Downloads, Discover, Convert, Library, VYRON, Settings and About. Native clipboard reading is invoked only when the user presses Paste. Reuses the Vyrnivo logo, original offline games and website policy viewer.

- Direct HTTPS media file saving requires user authorization confirmation. Social-platform pages/CDN domains, private network addresses, redirects, nonmedia responses and oversized files are rejected. The app does not extract YouTube or Instagram videos or work around rate limits.
- Discover queries the existing Vyrnivo read-only search API, and results open in the normal browser on approved source domains.
- WAV conversion stays on the device. Output files are saved to the chosen location, with overwrite protection.
- Optional local history stores filename, size and date; clearing it does not delete files.
- The nonfunctional Pro placeholder has been removed. Other conversion formats, platform extraction, mobile/macOS/Linux builds, code signing and runtime validation are pending.

Windows CI compiles, runs native tests and bundles an unsigned NSIS installer. No website deployment is needed. Do not override operating-system security warnings.
