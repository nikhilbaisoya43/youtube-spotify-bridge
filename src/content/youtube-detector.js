// YouTube interaction - Block video, replace with Spotify player
export class YouTubeInterceptor {
  constructor() {
    this.currentTrackData = null;
    this.currentVideoId = null; // Video currently being handled (A → B → A must replay A)
    this.playerContainer = null;
    this.mutationObserver = null;
    this.lastPlayedVideoId = null; // Track last sent to Spotify (persists across reloads via storage)
  }

  // Get last played video from storage
  async getLastPlayedVideo() {
    try {
      const data = await chrome.storage.local.get('lastPlayedVideoId');
      return data.lastPlayedVideoId || null;
    } catch (e) {
      return null;
    }
  }

  // Save last played video to storage
  async saveLastPlayedVideo(videoId) {
    try {
      await chrome.storage.local.set({ lastPlayedVideoId: videoId });
      console.log('[YouTube Interceptor] Saved to storage:', videoId);
    } catch (e) {
      console.error('[YouTube Interceptor] Storage error:', e);
    }
  }

  startIntercepting() {
    console.log('[YouTube Interceptor] Started - will block videos & replace with Spotify');
    this.injectStyles();
    this.listenForCommands();

    // Check immediately
    setTimeout(() => this.checkAndHandleVideoPage(), 100);

    // Then monitor for navigation changes
    this.monitorNavigation();
  }

  // Monitor navigation
  monitorNavigation() {
    // YouTube fires this on the shared DOM after every SPA navigation.
    // (Overriding history.pushState here doesn't work — content scripts run in an
    // isolated world, so YouTube's own pushState calls never reach our override.)
    document.addEventListener('yt-navigate-finish', () => {
      this.checkAndHandleVideoPage();
    });

    // Poll as fallback
    setInterval(() => {
      this.checkAndHandleVideoPage();
    }, 1000);
  }

  // Check if we're on a video page and handle it
  async checkAndHandleVideoPage() {
    const currentUrl = window.location.href;
    console.log('[YT Debug] Current URL:', currentUrl.substring(0, 80));

    if (!currentUrl.includes('/watch?v=')) {
      console.log('[YT Debug] Not a video page - URL does not contain /watch?v=');
      return;
    }

    // Extract video ID
    const videoId = new URL(currentUrl).searchParams.get('v');
    console.log('[YT Debug] Video ID extracted:', videoId);

    if (!videoId) {
      console.log('[YT Debug] No video ID found');
      return;
    }

    // Skip if this video is already the one being handled
    if (this.currentVideoId === videoId) {
      return;
    }

    this.currentVideoId = videoId;
    console.log('[YouTube Interceptor] 🎥 VIDEO PAGE DETECTED:', currentUrl);
    console.log('[YouTube Interceptor] Video ID:', videoId);

    // Check if this video was already sent to Spotify (e.g. page reload)
    const lastVideoId = await this.getLastPlayedVideo();
    const sendToSpotify = lastVideoId !== videoId;
    if (!sendToSpotify) {
      console.log('[YouTube Interceptor] ⚠️ Video already sent to Spotify, skipping auto-play');
    }

    // Title is looked up by video ID — the page's <h1> still shows the previous
    // video's title for a while after SPA navigation.
    const videoTitle = await this.getVideoTitle(videoId);

    // User navigated again while we were fetching — the newer call handles it
    if (this.currentVideoId !== videoId) {
      console.log('[YouTube Interceptor] Navigation superseded, dropping:', videoId);
      return;
    }

    this.blockAndReplaceVideo(videoId, videoTitle, sendToSpotify);
  }

  // Title by video ID from oEmbed only (no DOM) — cached, used for upcoming songs
  async fetchOembedTitle(videoId) {
    this.titleCache ??= new Map();
    if (this.titleCache.has(videoId)) return this.titleCache.get(videoId);
    try {
      const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      const response = await fetch(`/oembed?url=${encodeURIComponent(watchUrl)}&format=json`);
      const title = response.ok ? (await response.json()).title || null : null;
      if (title) this.titleCache.set(videoId, title);
      return title;
    } catch (e) {
      return null;
    }
  }

  // Next videos after the current one: playlist/mix panel first, else YouTube's autoplay "next"
  getUpcomingEntries(currentVideoId, limit = 5) {
    const videoIdOf = (href) => {
      try { return new URL(href, location.origin).searchParams.get('v'); } catch (e) { return null; }
    };

    // Two panels can exist (wide/narrow layout) — use the one with a selected item
    const panel = [...document.querySelectorAll('ytd-playlist-panel-renderer')]
      .find(p => p.querySelector('ytd-playlist-panel-video-renderer[selected]'));
    if (panel) {
      const items = [...panel.querySelectorAll('ytd-playlist-panel-video-renderer')];
      const selected = items.findIndex(i => i.hasAttribute('selected'));
      return items.slice(selected + 1, selected + 1 + limit)
        .map(i => {
          const link = i.querySelector('a#wc-endpoint') || i.querySelector('a[href*="watch?v="]');
          return { videoId: videoIdOf(link?.getAttribute('href')), link };
        })
        .filter(e => e.videoId && e.videoId !== currentVideoId);
    }

    const nextButton = document.querySelector('.ytp-next-button');
    const nextId = videoIdOf(nextButton?.getAttribute('href'));
    return nextId && nextId !== currentVideoId ? [{ videoId: nextId, link: nextButton }] : [];
  }

  // Send the YouTube playlist order to the background so Spotify pre-resolves the next songs
  async sendQueueUpdate(videoId) {
    // Playlist panel renders a bit after navigation
    await new Promise(resolve => setTimeout(resolve, 2000));
    if (this.currentVideoId !== videoId) return;

    const entries = this.getUpcomingEntries(videoId);
    const upcoming = [];
    for (const entry of entries) {
      const title = await this.fetchOembedTitle(entry.videoId);
      if (title) upcoming.push({ videoId: entry.videoId, title });
    }
    if (this.currentVideoId !== videoId) return;

    console.log('[YouTube Interceptor] Queue for Spotify:', upcoming.map(u => u.title));
    chrome.runtime.sendMessage({ action: 'SPOTIFY_QUEUE', payload: { upcoming } }).catch(() => {});
  }

  // Spotify finished the song → go to YouTube's next video (normal flow then plays it on Spotify)
  goToNextVideo() {
    const [next] = this.getUpcomingEntries(this.currentVideoId, 1);
    const target = next?.link || document.querySelector('.ytp-next-button');
    if (!target) {
      console.log('[YouTube Interceptor] No next video to go to');
      return false;
    }
    console.log('[YouTube Interceptor] Spotify song ended → next video');
    target.click(); // SPA navigation; programmatic click ignores pointer-events:none
    return true;
  }

  listenForCommands() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'YT_NEXT') {
        sendResponse({ success: this.goToNextVideo() });
      }
    });
  }

  // Title for a specific video ID (oEmbed), with a DOM fallback
  async getVideoTitle(videoId) {
    try {
      const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      const response = await fetch(`/oembed?url=${encodeURIComponent(watchUrl)}&format=json`);
      if (response.ok) {
        const data = await response.json();
        if (data.title) {
          console.log('[YT Debug] Title from oEmbed:', data.title);
          return data.title;
        }
      }
      console.log('[YT Debug] oEmbed returned', response.status, '- falling back to DOM');
    } catch (e) {
      console.log('[YT Debug] oEmbed failed, falling back to DOM:', e.message);
    }

    // Fallback: wait until YouTube's watch page has switched to this video
    for (let i = 0; i < 20; i++) {
      if (document.querySelector(`ytd-watch-flexy[video-id="${videoId}"]`)) break;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return this.extractVideoTitleFromPage();
  }

  // BLOCK YouTube video from loading + replace with our UI
  blockAndReplaceVideo(videoId, videoTitle, sendToSpotify) {
    console.log('[YouTube Interceptor] Blocking YouTube video...');
    console.log('[YouTube Interceptor] Title:', videoTitle);
    console.log('[YT Debug] Title validation - empty?', !videoTitle, 'is Song?', videoTitle === 'Song', 'length:', videoTitle?.length);

    if (!videoTitle || videoTitle === 'Song' || videoTitle.length < 2) {
      console.log('[YouTube Interceptor] ❌ Could not extract title, will retry');
      this.currentVideoId = null; // let the next poll retry
      return;
    }

    console.log('[YouTube Interceptor] ✅ Title valid, proceeding...');

    // Find YouTube player container
    const selectors = ['.html5-video-player', '#movie_player', '[data-player-container]'];
    let playerContainer = null;

    for (const selector of selectors) {
      playerContainer = document.querySelector(selector);
      if (playerContainer) {
        console.log('[YouTube Interceptor] Found player with selector:', selector);
        break;
      }
    }

    if (!playerContainer) {
      console.log('[YouTube Interceptor] ❌ Player container not found with any selector');
      console.log('[YT Debug] Available selectors tried:', selectors.join(', '));
      this.currentVideoId = null; // player not rendered yet — let the next poll retry
      return;
    }

    console.log('[YouTube Interceptor] ✅ Player container found');

    // BLOCK: Remove video element
    this.blockAllVideos(playerContainer);

    // BLOCK: Prevent iframe loads
    const iframes = playerContainer.querySelectorAll('iframe');
    iframes.forEach(iframe => {
      console.log('[YouTube Interceptor] Blocking iframe');
      iframe.src = '';
    });

    // BLOCK: Stop all network requests from player
    playerContainer.style.pointerEvents = 'none';
    playerContainer.style.opacity = '0.5';

    // BLOCK: Continuous blocking with MutationObserver
    this.playerContainer = playerContainer;
    this.startContinuousBlocking(playerContainer);

    // A previous song's UI may still be on screen
    document.getElementById('spotify-replacement-player')?.remove();

    // CREATE: Our custom player UI
    const customPlayer = document.createElement('div');
    customPlayer.id = 'spotify-replacement-player';
    customPlayer.className = 'spotify-replacement-ui';
    customPlayer.innerHTML = `
      <div class="player-overlay">
        <div class="player-content">
          <div class="loading-spinner">🎵</div>
          <h2>Opening Spotify...</h2>
          <p>"${videoTitle}"</p>
          <div class="status">
            ✅ YouTube video blocked (bandwidth saved)
            <br>
            ⏳ Loading Spotify player...
          </div>
        </div>
      </div>
    `;

    // Insert our UI
    playerContainer.parentElement.insertBefore(customPlayer, playerContainer);
    console.log('[YouTube Interceptor] Custom player UI inserted');

    // Save track data
    this.currentTrackData = {
      title: videoTitle,
      liked: false,
    };

    // Upcoming playlist songs → Spotify pre-resolves them
    this.sendQueueUpdate(videoId);

    if (!sendToSpotify) {
      setTimeout(() => this.fadeOutPlayerUI(customPlayer), 2000);
      return;
    }

    // Send to Spotify for auto-play
    this.sendToSpotifyAutoPlay(videoId, videoTitle, customPlayer);
  }

  // Send to Spotify and auto-play
  sendToSpotifyAutoPlay(videoId, songTitle, customPlayer) {
    console.log('[YouTube Interceptor] Sending to Spotify for auto-play:', songTitle);

    // Send message to background script
    chrome.runtime.sendMessage({
      action: 'SPOTIFY_AUTOPLAY',
      payload: {
        videoId,
        query: songTitle,
        autoplay: true
      }
    }, async (response) => {
      // Save this video as "already played" so reload doesn't replay it
      if (videoId) {
        await this.saveLastPlayedVideo(videoId);
      }
      console.log('[YouTube Interceptor] Spotify response:', response);

      // Update UI with status
      const statusDiv = customPlayer.querySelector('.status');
      if (statusDiv) {
        statusDiv.innerHTML = `
          ✅ YouTube video blocked (bandwidth saved)
          <br>
          ✅ Opening Spotify player...
          <br>
          🎵 ${songTitle}
        `;
      }

      // Fade out our UI after 2 seconds
      setTimeout(() => this.fadeOutPlayerUI(customPlayer), 2000);
    });
  }

  // Fade out and remove this specific UI (not a newer song's UI)
  fadeOutPlayerUI(playerUI) {
    if (!playerUI.isConnected) return;
    playerUI.style.animation = 'fadeOut 0.5s ease';
    setTimeout(() => playerUI.remove(), 500);
  }

  // Extract title from page (multiple fallbacks)
  extractVideoTitleFromPage() {
    // Try h1 yt-formatted-string (primary)
    let title = document.querySelector('h1 yt-formatted-string')?.textContent?.trim();
    if (title && title.length > 2) {
      console.log('[YT Debug] Title from h1 yt-formatted-string:', title);
      return title;
    }

    // Try h1 direct
    title = document.querySelector('h1')?.textContent?.trim();
    if (title && title.length > 2) {
      console.log('[YT Debug] Title from h1:', title);
      return title;
    }

    // Try meta og:title
    title = document.querySelector('meta[property="og:title"]')?.getAttribute('content');
    if (title && title.length > 2) {
      console.log('[YT Debug] Title from og:title:', title);
      return title;
    }

    // Try page title
    const pageTitle = document.title?.split('|')?.[0]?.trim();
    if (pageTitle && pageTitle.length > 2) {
      console.log('[YT Debug] Title from page title:', pageTitle);
      return pageTitle;
    }

    // Try video description
    const description = document.querySelector('yt-formatted-string[id="description"]')?.textContent?.trim();
    if (description && description.length > 2) {
      console.log('[YT Debug] Title from description:', description.substring(0, 100));
      return description.substring(0, 100);
    }

    console.log('[YT Debug] ❌ No title found from any source');
    return null;
  }

  // Block all video elements in player
  blockAllVideos(container) {
    const videoElements = container.querySelectorAll('video');
    videoElements.forEach(v => {
      console.log('[YouTube Interceptor] Blocking video element');
      v.style.display = 'none';
      v.pause();
    });
  }

  // Continuously monitor and block new video elements (YouTube recreates them)
  startContinuousBlocking(container) {
    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
    }

    this.mutationObserver = new MutationObserver(() => {
      // Block any new video elements that appear
      this.blockAllVideos(container);
    });

    this.mutationObserver.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'style']
    });

    console.log('[YouTube Interceptor] Started continuous blocking');
  }

  // Inject styles
  injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      #spotify-replacement-player {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(135deg, #1a1a1a 0%, #282828 100%);
        color: white;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10;
        border-radius: 12px;
      }

      .player-overlay {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .player-content {
        text-align: center;
        padding: 40px;
      }

      .loading-spinner {
        font-size: 60px;
        animation: spin 2s linear infinite;
        margin-bottom: 20px;
      }

      .player-content h2 {
        font-size: 24px;
        margin: 20px 0 10px 0;
        color: #1DB954;
      }

      .player-content p {
        font-size: 14px;
        color: #b3b3b3;
        margin: 10px 0 20px 0;
        max-width: 300px;
        word-wrap: break-word;
      }

      .status {
        font-size: 12px;
        color: #888;
        margin-top: 20px;
        line-height: 1.6;
      }

      @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }

      @keyframes fadeOut {
        from { opacity: 1; }
        to { opacity: 0; }
      }

      .spotify-notification {
        position: fixed;
        top: 20px;
        right: 20px;
        background: linear-gradient(135deg, #1DB954 0%, #1aa34a 100%);
        color: white;
        padding: 15px 20px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        z-index: 999999;
        animation: slideIn 0.3s ease;
        font-size: 14px;
        font-weight: 500;
      }

      @keyframes slideIn {
        from {
          transform: translateX(400px);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }
    `;
    document.head.appendChild(style);
  }
}

export const youtubeInterceptor = new YouTubeInterceptor();
