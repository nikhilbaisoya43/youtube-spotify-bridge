// Runs inside open.spotify.com — tells the background when the current song is about to end,
// so YouTube can move to its next video (YouTube playlist stays the source of truth)

const ENDING_THRESHOLD_SEC = 2;

let lastReportedKey = null;

// "3:45" / "1:02:03" / "-0:12" → seconds (negative = remaining-time display)
function parseTime(text) {
  if (!text) return null;
  const negative = text.trim().startsWith('-');
  const parts = text.replace('-', '').trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  const seconds = parts.reduce((acc, n) => acc * 60 + n, 0);
  return negative ? -seconds : seconds;
}

function checkPlayback() {
  const position = parseTime(document.querySelector('[data-testid="playback-position"]')?.textContent);
  const duration = parseTime(document.querySelector('[data-testid="playback-duration"]')?.textContent);
  const playPause = document.querySelector('[data-testid="control-button-playpause"]');
  const isPlaying = (playPause?.getAttribute('aria-label') || '').startsWith('Pause');
  const title = document.querySelector('[data-testid="context-item-info-title"]')?.textContent?.trim() || '';

  if (position === null || duration === null || !isPlaying) return;

  // Duration shows either total ("3:45") or remaining ("-0:12")
  const remaining = duration < 0 ? -duration : duration - position;
  const total = duration < 0 ? position - duration : duration;
  if (total < 10 || remaining > ENDING_THRESHOLD_SEC) return;

  const key = `${title}|${total}`;
  if (key === lastReportedKey) return; // once per song
  lastReportedKey = key;

  console.log('[Spotify Watcher] Song ending:', title);
  chrome.runtime.sendMessage({ action: 'SPOTIFY_TRACK_ENDING', payload: { title } }).catch(() => {});
}

setInterval(checkPlayback, 1000);
