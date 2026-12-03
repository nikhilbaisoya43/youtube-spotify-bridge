// Spotify Web API wrapper
const SPOTIFY_API = 'https://api.spotify.com/v1';
const SPOTIFY_AUTH = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN = 'https://accounts.spotify.com/api/token';

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || '';
const REDIRECT_URI = chrome.identity.getRedirectURL();

export class SpotifyAPI {
  constructor() {
    this.accessToken = null;
    this.refreshToken = null;
  }

  // Get authorization URL for OAuth login
  getAuthUrl() {
    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      response_type: 'code',
      redirect_uri: REDIRECT_URI,
      scope: 'streaming user-read-private user-read-email user-library-modify user-read-playback-state user-modify-playback-state',
      state: Math.random().toString(36).substring(7),
    });
    return `${SPOTIFY_AUTH}?${params}`;
  }

  // Exchange auth code for access token
  async authenticate(code) {
    try {
      const response = await fetch(SPOTIFY_TOKEN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: REDIRECT_URI,
          client_id: CLIENT_ID,
          client_secret: process.env.SPOTIFY_CLIENT_SECRET || '',
        }),
      });

      const data = await response.json();
      this.accessToken = data.access_token;
      this.refreshToken = data.refresh_token;

      // Save to storage
      await chrome.storage.local.set({
        spotifyAccessToken: this.accessToken,
        spotifyRefreshToken: this.refreshToken,
        spotifyTokenExpires: Date.now() + (data.expires_in * 1000),
      });

      return true;
    } catch (error) {
      console.error('Spotify auth failed:', error);
      return false;
    }
  }

  // Restore token from storage
  async restoreToken() {
    const data = await chrome.storage.local.get(['spotifyAccessToken', 'spotifyRefreshToken']);
    this.accessToken = data.spotifyAccessToken;
    this.refreshToken = data.spotifyRefreshToken;
  }

  // Search for a track on Spotify
  async searchTrack(query) {
    if (!this.accessToken) return null;

    try {
      const response = await fetch(
        `${SPOTIFY_API}/search?q=${encodeURIComponent(query)}&type=track&limit=5`,
        {
          headers: { 'Authorization': `Bearer ${this.accessToken}` },
        }
      );

      const data = await response.json();
      return data.tracks?.items || [];
    } catch (error) {
      console.error('Search failed:', error);
      return [];
    }
  }

  // Play a track on Spotify
  async playTrack(trackUri) {
    if (!this.accessToken) return false;

    try {
      const response = await fetch(`${SPOTIFY_API}/me/player/play`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ uris: [trackUri] }),
      });

      return response.status === 204 || response.status === 200;
    } catch (error) {
      console.error('Play track failed:', error);
      return false;
    }
  }

  // Control playback (play/pause)
  async setPlaybackState(isPlaying) {
    if (!this.accessToken) return false;

    try {
      const endpoint = isPlaying ? 'play' : 'pause';
      const response = await fetch(`${SPOTIFY_API}/me/player/${endpoint}`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${this.accessToken}` },
      });

      return response.status === 204 || response.status === 200;
    } catch (error) {
      console.error('Playback state change failed:', error);
      return false;
    }
  }

  // Skip to next track
  async skipNext() {
    if (!this.accessToken) return false;

    try {
      const response = await fetch(`${SPOTIFY_API}/me/player/next`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${this.accessToken}` },
      });

      return response.status === 204 || response.status === 200;
    } catch (error) {
      console.error('Skip next failed:', error);
      return false;
    }
  }

  // Skip to previous track
  async skipPrevious() {
    if (!this.accessToken) return false;

    try {
      const response = await fetch(`${SPOTIFY_API}/me/player/previous`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${this.accessToken}` },
      });

      return response.status === 204 || response.status === 200;
    } catch (error) {
      console.error('Skip previous failed:', error);
      return false;
    }
  }

  // Set volume
  async setVolume(percent) {
    if (!this.accessToken) return false;

    try {
      const response = await fetch(`${SPOTIFY_API}/me/player/volume?volume_percent=${percent}`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${this.accessToken}` },
      });

      return response.status === 204 || response.status === 200;
    } catch (error) {
      console.error('Volume control failed:', error);
      return false;
    }
  }

  // Add track to Liked Songs
  async likeTrack(trackId) {
    if (!this.accessToken) return false;

    try {
      const response = await fetch(`${SPOTIFY_API}/me/tracks?ids=${trackId}`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${this.accessToken}` },
      });

      return response.status === 200;
    } catch (error) {
      console.error('Like track failed:', error);
      return false;
    }
  }

  // Get current playback state
  async getCurrentTrack() {
    if (!this.accessToken) return null;

    try {
      const response = await fetch(`${SPOTIFY_API}/me/player/currently-playing`, {
        headers: { 'Authorization': `Bearer ${this.accessToken}` },
      });

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Get current track failed:', error);
      return null;
    }
  }
}

export const spotifyApi = new SpotifyAPI();
