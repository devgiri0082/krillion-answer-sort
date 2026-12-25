# Krillion Answer Sort

Minimal Chrome extension (Manifest V3) that adds sorting to answer sheets on `krillion.io`:

- **Default (A–Z)**
- **Popularity (High → Low)** with player counts
- **Popularity (Low → High)** with player counts
- **Random** with a **↻ Shuffle** button
- **Popup toggle** to turn sorting controls on or off live (no reload needed)

## Privacy & Permissions

- Only requests `storage` to save the single on/off toggle locally (`chrome.storage.local`).
- Runs exclusively on `https://krillion.io/*`.
- No analytics, no tracking, no external network requests.

## Development

```bash
npm install
npm test
npm run build      # builds unpacked extension into dist/
npm run package    # builds and creates krillion-answer-sort-v1.0.0.zip for Chrome Web Store
```

Load unpacked locally via `chrome://extensions` → **Developer mode** → **Load unpacked** → select `dist/`.
