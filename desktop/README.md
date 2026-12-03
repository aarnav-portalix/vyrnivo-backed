# Vyrnivo Desktop 0.4.4 — Windows development preview

The desktop app provides authorized single-video retrieval, direct-file saving, search through the existing Vyrnivo API, local WAV conversion, local history, and VYRON games.

The Windows build packages the official pinned yt-dlp 2026.11.23 executable and Node.js 22.23.5 runtime with their license notices. The native retrieval command accepts individual YouTube videos/Shorts and Instagram video posts/Reels only when the user confirms the source and rights holder allow downloading. It prioritizes resolution before codec preference and merges source video/audio with bundled FFmpeg 8.1.1, using MP4 remuxing when required; combined MP4 is a fallback. VP9 and AV1 MP4 playback depends on player codec support. FFprobe checks streams, duration and actual dimensions; silent Instagram videos are accepted and labeled. YouTube requires audio. A Save As dialog opens only after preparation; cancellation discards temporary output. The quality selector prefers 720p or 1080p without upscaling. Direct-file downloads and WAV conversions likewise prepare before selecting the destination. It does not import account cookies, bypass login/age restrictions, use alternate access routes, or retry source denials. The engine applies an age limit, single-job lock, source cooldown, 200 MB limit and bounded execution. It never sends media through Render. Local files are not overwritten.

The app does not guarantee platform media access or a particular resolution. MP3/M4A/WebM export, signing, other operating systems, and real authorized platform-media end-to-end testing remain pending. YouTube and Instagram can refuse access; use their official export features for your own uploads when applicable.

Upstream source and licensing:
- https://github.com/yt-dlp/yt-dlp/tree/2026.11.23
- https://github.com/yt-dlp/yt-dlp/releases/tag/2026.11.23
- https://nodejs.org/en/blog/release/v22.23.5
- https://github.com/nodejs/node/tree/v22.23.5

CI checks bundled binary hashes, runs native tests and packages the NSIS installer. This is an unsigned development preview, not a verified public release. Do not override operating-system security warnings. Review redistribution licenses and corresponding-source obligations before public release.

Version 0.3.1 distinguishes the documented single-file limit exit (101) from extraction failures, requires an output file and expected completion message, preserves denial checks and file validation, and reports categorized engine errors with exit codes. The user verified a YouTube MP4 download on v0.3.1 (360 × 640); HD retrieval and new save flow are pending runtime verification.

- FFmpeg binary build: https://github.com/GyanD/codexffmpeg/releases/tag/8.1.1
- FFmpeg source: https://ffmpeg.org/releases/ffmpeg-8.1.1.tar.xz

Version 0.4.1 refines the desktop layout and keyboard-accessible selection menus, adds an indeterminate processing indicator, and removes redundant save-dialog wording. The HD retrieval and save-after-validation engine is unchanged.

Version 0.4.3 also preserves source search URLs, identifies direct Instagram media links locally, and offers a Use link action on eligible search results. Search provider availability and platform access remain external limitations; no live Instagram or HD download has been verified for this version.

Version 0.4.3 adds Best available, uses resolution sorting instead of hard width/height filters, reports the source's advertised dimensions when available, and asks for confirmation before saving below a selected 720p/1080p target. Instagram public-index failures are distinguished from genuine empty results by the search backend. Backend changes require a separate production deployment after merge. Actual HD availability and live Instagram keyword search remain unverified; no access restriction is bypassed.

Version 0.4.4 displays YouTube thumbnail previews with a strict image-host allowlist and opens the original source on selection. Adds an explicit Compatible MP4 option (single stream, potentially lower resolution), clearer merge/search errors, and an offline executable-level HD selection test. It does not retry denied platform requests. Actual live HD and Instagram provider availability are not established by offline tests. Windows remains an unsigned preview. iOS public distribution is not implemented; Windows executables cannot run on iOS.
