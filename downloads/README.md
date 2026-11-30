# Tulbelt Add-ons install ZIP

[Download tulbelt-addons.zip](https://github.com/shayanhaider-pdf/tulbelt-addons/raw/refs/heads/download/combined-preview/downloads/tulbelt-addons.zip)

Combined preview from source revision `b052127ec82cd491d67eaa3e4793339f6bc5914b` (PRs 1–5). Extension version 1.1.1. Runtime files are unchanged. Live Tulip Editor and Web Player acceptance is still pending.

The full GitHub source ZIP includes an embedded `.claude/worktrees/table-list-probe` developer copy. Its deeply nested documentation can cause Windows extraction error `0x80010135: Path too long`. This install ZIP includes only the top-level extension assets, `toggles/`, `icons/`, the MIT license and installation instructions. Source and draft branches remain available separately.

Extract into a short folder such as `Downloads\Tulbelt`. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select the `tulbelt` folder containing `manifest.json`. Reload the Tulip editor and enable the desired switches.

Verified on 30 November 2026: Windows PowerShell extraction succeeded; all 60 original files match the source archive using SHA-256; every manifest path resolves; 51 JavaScript files pass `node --check`. ZIP contains 61 files including INSTALL.txt; longest entry path is 51 characters.

ZIP SHA-256: `E39696934F74A53BD0892B1FD572A20E60A853202E4E7705047E4AAFF6F3B887`
