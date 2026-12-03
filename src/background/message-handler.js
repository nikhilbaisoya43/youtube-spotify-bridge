import { spotifyController } from './spotify-controller.js';
import { playSong, setUpcoming, playerState } from './spotify-player.js';

let currentPlayingVideoId = null; // YouTube video ID last sent to Spotify
let youtubeTabId = null; // tab that drives playback — gets "next" when Spotify song ends
let advancedForVideoId = null; // only one "next" per song

const normalize = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Handle messages from content scripts and UI (No Spotify API needed)
export function setupMessageHandler() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    handleMessage(message, sender).then(sendResponse).catch(console.error);
    return true;
  });
}

async function handleMessage(message, sender) {
  const { action, payload } = message;

  switch (action) {
    case 'SEARCH_AND_PLAY':
      return await spotifyController.playOnSpotify(payload.songTitle);

    case 'SPOTIFY_AUTOPLAY':
      if (sender.tab?.id) youtubeTabId = sender.tab.id;
      return await handleSpotifyAutoplay(payload);

    case 'SPOTIFY_QUEUE':
      if (sender.tab?.id) youtubeTabId = sender.tab.id;
      setUpcoming(payload.upcoming);
      return { success: true };

    case 'SPOTIFY_TRACK_ENDING':
      return await handleTrackEnding(payload);

    case 'SAVE_LIKE':
      return await handleSaveLike(payload);

    case 'OPEN_SPOTIFY':
      return await spotifyController.searchAndPlay(payload.query);

    default:
      return { error: 'Unknown action' };
  }
}

async function handleSpotifyAutoplay(payload) {
  const { query, videoId } = payload;

  // Dedupe by video ID — two different videos can share a title
  if (videoId && currentPlayingVideoId === videoId) {
    console.log('[Background] Same video already playing:', videoId);
    return { success: true, message: 'Song already playing' };
  }

  currentPlayingVideoId = videoId;
  console.log('[Background] Play request — Video:', videoId, 'Query:', query);

  const result = await playSong({ videoId, query });
  // Failed play must not block a retry of the same video
  if (!result.success && currentPlayingVideoId === videoId) currentPlayingVideoId = null;
  return result;
}

// Spotify song finished → move YouTube to its next video (which then plays on Spotify)
async function handleTrackEnding(payload) {
  const { title } = payload || {};

  if (!youtubeTabId || !currentPlayingVideoId) return { success: false, message: 'No YouTube tab' };
  if (advancedForVideoId === currentPlayingVideoId) return { success: false, message: 'Already advanced' };
  // A just-started song can't be "ending" — this is the previous song's tail
  if (Date.now() - playerState.lastPlayStartedAt < 5000) return { success: false, message: 'Too soon' };

  // Only follow songs we started, not something the user picked inside Spotify
  const expected = normalize(playerState.lastTrackName);
  const actual = normalize(title);
  if (expected && actual && !expected.includes(actual) && !actual.includes(expected)) {
    return { success: false, message: 'Not our track' };
  }

  advancedForVideoId = currentPlayingVideoId;
  console.log('[Background] Spotify song ending → YouTube next');
  try {
    return await chrome.tabs.sendMessage(youtubeTabId, { action: 'YT_NEXT' });
  } catch (error) {
    youtubeTabId = null; // YouTube tab closed
    return { success: false, message: error.message };
  }
}

async function handleSaveLike(payload) {
  const { trackTitle, liked } = payload;

  try {
    const data = await chrome.storage.local.get('likedTracks');
    const likedTracks = data.likedTracks || [];

    if (liked) {
      if (!likedTracks.includes(trackTitle)) {
        likedTracks.push(trackTitle);
      }
    } else {
      const index = likedTracks.indexOf(trackTitle);
      if (index > -1) {
        likedTracks.splice(index, 1);
      }
    }

    await chrome.storage.local.set({ likedTracks });

    return {
      success: true,
      message: liked ? '❤️ Added to likes' : '🤍 Removed from likes',
    };
  } catch (error) {
    return {
      success: false,
      message: `Error: ${error.message}`,
    };
  }
}
