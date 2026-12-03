# Setup Guide

## Prerequisites
- Node.js 18+
- npm or yarn
- Brave Browser
- Spotify Account

## Step 1: Get Spotify API Credentials

1. Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
2. Create a new app
3. Accept the terms and create the app
4. You'll get:
   - **Client ID**
   - **Client Secret**
5. In app settings, add Redirect URI: `chrome-extension://<YOUR_EXTENSION_ID>/src/ui/popup.html`
   - You'll get the extension ID after loading it in Brave
   - For now, use: `chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/src/ui/popup.html`

## Step 2: Setup Environment

```bash
cd ~/Desktop/hasslefree_2/extensions/youtube-spotify-bridge
```

Create a `.env` file here (it is gitignored) with your Spotify credentials:
```
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret
```

## Step 3: Install Dependencies

```bash
npm install
```

## Step 4: Build the Extension

```bash
npm run build
```

This creates a `dist/` folder with bundled files.

## Step 5: Load in Brave

1. Open Brave and go to `brave://extensions/`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select the `youtube-spotify-bridge` folder
5. Note your extension ID from the extension card
6. Update your Spotify redirect URI with this ID

## Step 6: Test It

1. Click the extension icon in Brave toolbar
2. Click **Login with Spotify**
3. Authorize the app
4. Go to [YouTube](https://youtube.com) and play a song
5. Check if it appears on your Spotify player
6. The floating widget should appear on the page

## Development Workflow

**Watch mode (auto-rebuild on changes):**
```bash
npm run dev
```

After making changes:
1. Go to `brave://extensions/`
2. Click the reload icon on the extension card

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Extension won't load | Check `dist/` folder exists and has compiled files |
| "Cannot find extension" | Make sure manifest.json is in root directory |
| Spotify login fails | Verify Client ID/Secret in `.env` and redirect URI in Spotify dashboard |
| No song detection | Check console (DevTools) for errors in content script |
| Widget not appearing | Make sure "Enable PiP Widget" is checked in popup |

## Console Logs

To debug:
1. In Brave, go to `brave://extensions/`
2. Find your extension, click **inspect views** → **service worker** (for background logs)
3. Or on YouTube, right-click → Inspect → Console (for content script logs)

## Next Steps

- [ ] Test YouTube song detection
- [ ] Test Spotify playback control
- [ ] Test widget floating behavior
- [ ] Test search & play from widget
- [ ] Test like/dislike functionality
- [ ] Package for Brave Web Store (future)
