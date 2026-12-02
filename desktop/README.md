# Vyrnivo Desktop 0.3.1 — Windows development preview

The desktop app provides authorized single-video retrieval, direct-file saving, search through the existing Vyrnivo API, local WAV conversion, local history, and VYRON games.

The Windows build packages the official pinned yt-dlp 2026.11.23 executable and Node.js 22.23.5 runtime with their license notices. The native retrieval command accepts individual YouTube videos/Shorts and Instagram video posts/Reels only when the user confirms the source and rights holder allow downloading. It requests one combined MP4, not separately merged adaptive formats. It does not import account cookies, bypass login/age restrictions, use alternate access routes, or retry source denials. The engine applies an age limit, single-job lock, source cooldown, 200 MB limit and bounded execution. It never sends media through Render. Local files are not overwritten.

The app does not guarantee platform media access or a particular resolution. MP3/M4A/WebM export, separate-stream merging, signing, other operating systems, and real authorized platform-media end-to-end testing remain pending. YouTube and Instagram can refuse access; use their official export features for your own uploads when applicable.

Upstream source and licensing:
- https://github.com/yt-dlp/yt-dlp/tree/2026.11.23
- https://github.com/yt-dlp/yt-dlp/releases/tag/2026.11.23
- https://nodejs.org/en/blog/release/v22.23.5
- https://github.com/nodejs/node/tree/v22.23.5

CI checks bundled binary hashes, runs native tests and packages the NSIS installer. This is an unsigned development preview, not a verified public release. Do not override operating-system security warnings. Review redistribution licenses and corresponding-source obligations before public release.

Version 0.3.1 distinguishes the documented single-file limit exit (101) from extraction failures, requires an output file and expected completion message, preserves denial checks and file validation, and reports categorized engine errors with exit codes. Live platform retrieval is not yet verified.
