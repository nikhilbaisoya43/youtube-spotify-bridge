// Spotify Web Player DOM Controller (No API needed)
export class SpotifyController {
  constructor() {
    this.spotifyWindow = null;
    this.isInitialized = false;
  }

  // Initialize Spotify web player in background
  async initialize() {
    if (this.isInitialized) return;

    console.log('[SpotifyController] Initializing...');

    // Open Spotify web player (user will see it if they click the extension icon)
    // Or we can keep it hidden for now
    this.isInitialized = true;
  }

  // Search for song on Spotify web player
  async searchAndPlay(songTitle) {
    try {
      console.log('[SpotifyController] Searching:', songTitle);

      // Build Spotify search URL
      const searchUrl = `https://open.spotify.com/search/${encodeURIComponent(songTitle)}/tracks`;

      // Open in new tab (user will see results)
      chrome.tabs.create({
        url: searchUrl,
        active: false // Open in background
      });

      return {
        success: true,
        message: `Opened Spotify search for "${songTitle}"`,
        searchUrl
      };
    } catch (error) {
      console.error('[SpotifyController] Error:', error);
      return {
        success: false,
        message: `Error: ${error.message}`
      };
    }
  }

  // Get Spotify web player URL with song
  getSpotifyPlayUrl(trackUri) {
    // Format: spotify:track:TRACK_ID or full URI
    return `https://open.spotify.com/track/${trackUri}`;
  }

  // Send message to Spotify window to play
  async playOnSpotify(songTitle) {
    const url = `https://open.spotify.com/search/${encodeURIComponent(songTitle)}/tracks`;

    // Open Spotify with search
    chrome.tabs.create({ url, active: false });

    return {
      success: true,
      message: `Playing "${songTitle}" on Spotify`,
    };
  }

  // Get all current tabs to find Spotify
  async getSpotifyTab() {
    return new Promise((resolve) => {
      chrome.tabs.query({ url: 'https://open.spotify.com/*' }, (tabs) => {
        resolve(tabs[0] || null);
      });
    });
  }

  // Execute script in Spotify tab
  async executeInSpotifyTab(script) {
    const spotifyTab = await this.getSpotifyTab();

    if (!spotifyTab) {
      console.warn('[SpotifyController] Spotify tab not found');
      return null;
    }

    // Use Manifest V3 API
    return chrome.scripting.executeScript({
      target: { tabId: spotifyTab.id },
      function: (scriptCode) => {
        return eval(scriptCode);
      },
      args: [script]
    }).catch(err => {
      console.error('[SpotifyController] Script execution failed:', err);
      return null;
    });
  }

  // Get current playback state from Spotify web player
  async getPlaybackState() {
    const script = `
      // Check if Spotify player is visible
      const player = document.querySelector('[data-testid="player"]');
      const nowPlaying = document.querySelector('[data-testid="now-playing-bar"]');

      {
        isPlaying: !!player,
        currentTrack: document.querySelector('[data-testid="now-playing"] h2')?.textContent
      }
    `;

    return this.executeInSpotifyTab(script);
  }
}

export const spotifyController = new SpotifyController();
