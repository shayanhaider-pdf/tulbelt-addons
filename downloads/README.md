# Combined Tulbelt Add-ons

[Download the install ZIP](https://github.com/shayanhaider-pdf/tulbelt-addons/raw/refs/heads/main/downloads/tulbelt-addons.zip).

Version 1.3.0 combines upstream revision
`6fa25761a1bd273878c6245447b2955e24af31a1` with this fork's combined Add-ons
revision `b052127ec82cd491d67eaa3e4793339f6bc5914b`. Original feature branches
remain available. Live Tulip Editor and Web Player acceptance is still pending.

Extract into a short folder, open `chrome://extensions`, enable Developer mode,
and choose **Load unpacked**. Select the extracted folder containing
`manifest.json`, reload the Tulip editor tab and enable the desired switches.

Generated using upstream's allowlist builder (`npm ci` then `npm run build`).
The ZIP contains 67 runtime/license files; source documentation, tests, developer
worktrees and downloads are excluded. Windows extraction passed, every packaged
file matched the source, and the longest internal path was 43 characters.

SHA-256: `1D198F16B668C0E1BBB97F599BB504527B4D3DC491C82BB8B7042037A3593D91`.

Run `node --test tests/upstream-merge.test.cjs` for the merge regression fixtures.
