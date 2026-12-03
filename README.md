# YouTube → Spotify Bridge Extension

## What It Does
A Brave browser extension that replaces YouTube's video player with Spotify's player. Use YouTube's superior recommendation algorithm to find songs, then play them on Spotify with full playback control. Pure client-side, no backend needed.

## Core Features

### 1. **YouTube UI + Spotify Player**
- YouTube UI, search, & recommendations stay intact
- Click a song on YouTube → **player area replaced with Spotify player**
- No page redirects, no page reloads

### 2. **Full Spotify Playback Control**
- Play/pause buttons
- Skip forward/backward
- Album art & track info display
- All controls replace the YouTube video player area

### 3. **Floating Volume Widget**
- Separate floating widget (bottom-right corner)
- Volume slider with real-time Spotify control
- Draggable anywhere on the page
- Close button to minimize
- Remembers your volume setting

### 4. **Like/Unlike Functionality**
- Like songs directly from the player
- Saves likes to local browser storage
- Track your favorite songs

### 5. **Client-Side Only**
- No backend server needed
- No complicated setup
- Runs entirely in your browser

## Tech Stack

### Extension Architecture
- **Manifest V3** (Brave/Chrome compatible)
- **Background Script**: Spotify API calls, message routing
- **Content Script**: Intercepts YouTube clicks, injects Spotify player, injects volume widget
- **Popup**: Spotify authentication & settings
- **Spotify Player**: Replaces YouTube video player area
- **Volume Widget**: Floating iframe with volume control

### APIs
- **YouTube**: DOM parsing & interaction (click interception, video title extraction)
- **Spotify Web API**: Search, playback control, authentication

### Technologies
- Vanilla JavaScript (no framework needed for content script)
- React (popup UI only)
- Spotify OAuth 2.0
- Chrome Storage API
- Message Passing (content ↔ background ↔ popup)

## Project Structure
```
youtube-spotify-bridge/
├── manifest.json          # Extension config (Manifest V3)
├── package.json
├── SETUP.md              # Setup instructions
├── src/
│   ├── background/        # Service worker
│   │   ├── spotify-api.js           # Spotify API wrapper
│   │   ├── message-handler.js       # Message routing & handlers
│   │   └── index.js                 # Service worker entry
│   ├── content/           # Content script (runs on YouTube)
│   │   ├── youtube-detector.js      # Click interceptor + player replacement
│   │   └── index.js                 # Entry point
│   ├── ui/
│   │   ├── popup.html               # Extension popup (auth screen)
│   │   ├── popup.jsx                # Popup logic
│   │   ├── volume-widget.html       # Floating volume widget
│   │   └── styles.css               # All styling
│   └── utils/
│       ├── storage.js
│       └── messaging.js
├── assets/
│   └── icons/              # Extension icons
├── dist/                   # Bundled output (after npm run build)
├── .env.example
├── .gitignore
└── node_modules/
```

## Acceptance Criteria - MVP

- [ ] Extension loads without errors in Brave
- [ ] Popup shows Spotify login screen
- [ ] User can authenticate with Spotify via OAuth
- [ ] On YouTube, clicking a video intercepts the click
- [ ] Video title extracted correctly from YouTube UI
- [ ] Spotify player replaces YouTube video player area
- [ ] Player shows correct song title, artist, album art
- [ ] Play button triggers Spotify playback
- [ ] Pause button works
- [ ] Skip next button advances track
- [ ] Skip previous button goes back
- [ ] Like button toggles ♡/♥ and saves to storage
- [ ] Volume widget appears floating bottom-right
- [ ] Volume slider controls Spotify volume in real-time
- [ ] Volume widget is draggable
- [ ] Volume widget persists setting after refresh

## Build & Test Steps

1. ✅ Setup project & dependencies
2. ✅ Implement Spotify OAuth + API wrapper
3. ✅ Build YouTube click interceptor
4. ✅ Build Spotify player replacement UI
5. ✅ Create message-passing layer
6. ✅ Build Popup (auth)
7. ✅ Build Volume widget (floating)
8. ⏳ Test E2E flow
9. ⏳ Package for Brave Store

See `SETUP.md` for installation & testing instructions.

## Roadmap (Phase 2+)

**Phase 2:**
- Save liked songs to Spotify account
- Playlist auto-creation from YouTube recommendations
- Search songs directly in player
- Playback history tracking

**Phase 3:**
- Support SoundCloud, Apple Music detection
- Lyrics display
- Dark/light theme toggle
- Keyboard shortcuts

---

## Alternative Approach: LLM-Based Title Extraction (Optional)

For more **reliable title extraction**, you can use **Ollama + Qwen2.5:0.5b** (397MB local model):

**How it works:**
1. Run Ollama locally: `ollama serve`
2. Extension calls `localhost:11434/api/generate`
3. Qwen model extracts song title from YouTube page
4. Sends to Spotify

**Setup:**
```bash
# Install Qwen model (397MB - already available)
ollama pull qwen2.5:0.5b

# Start Ollama
ollama serve
```

**Pros:**
- More reliable than DOM parsing
- Adapts to YouTube changes automatically
- Natural language understanding

**Cons:**
- Requires local Ollama running
- 1-2 second latency per extraction
- Extra setup required

**Currently**: Extension uses DOM parsing (no external dependencies)
