// Drives the open.spotify.com tab in the background:
// - never focuses the tab (active: false)
// - navigates inside Spotify's SPA (no full page reload → fast, playback keeps going)
// - pre-resolves the next YouTube songs to Spotify track pages, so "next" = one click

const SPOTIFY_ORIGIN = 'https://open.spotify.com';
const PREFETCH_LIMIT = 5;
const RESOLVED_CACHE_MAX = 50;
const TAB_LOAD_TIMEOUT_MS = 20000;

const resolved = new Map(); // videoId -> { trackPath, trackName }
const failedLookups = new Set(); // videoIds whose search found nothing
let upcoming = []; // [{ videoId, title }] — next songs of the YouTube playlist
let generation = 0; // bumps on every play request; older requests stop
let playsInFlight = 0;
let prefetching = false;

export const playerState = {
  lastPlayStartedAt: 0,
  lastTrackName: null,
};

const searchPath = (query) => `/search/${encodeURIComponent(query)}/tracks`;

const normalize = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function urlMatchesQuery(url, query) {
  if (!url?.startsWith(`${SPOTIFY_ORIGIN}/search/`)) return false;
  let path = new URL(url).pathname;
  try { path = decodeURIComponent(path); } catch (e) { /* keep raw */ }
  return normalize(path).includes(normalize(query));
}

function rememberResolved(videoId, info) {
  resolved.delete(videoId);
  resolved.set(videoId, info);
  while (resolved.size > RESOLVED_CACHE_MAX) {
    resolved.delete(resolved.keys().next().value);
  }
}

// ---------- tab helpers ----------

// Resolves when the tab reports 'complete' on a URL accepted by `matches`.
// Attach BEFORE starting a navigation so the event is never missed.
function waitForTabComplete(tabId, matches = () => true) {
  return new Promise((resolve) => {
    const done = (ok) => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve(ok);
    };
    const listener = (id, changeInfo, tab) => {
      if (id === tabId && changeInfo.status === 'complete' && matches(tab.url)) done(true);
    };
    const timer = setTimeout(() => done(false), TAB_LOAD_TIMEOUT_MS);
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function findSpotifyTab() {
  const tabs = await chrome.tabs.query({ url: `${SPOTIFY_ORIGIN}/*` });
  for (const extra of tabs.slice(1)) {
    await chrome.tabs.remove(extra.id).catch(() => {});
  }
  return tabs[0] || null;
}

// Existing Spotify tab (loaded, not discarded) or a new one opened in the background
async function getSpotifyTab() {
  let tab = await findSpotifyTab();

  if (!tab) {
    tab = await chrome.tabs.create({ url: `${SPOTIFY_ORIGIN}/`, active: false });
    await waitForTabComplete(tab.id);
  } else if (tab.discarded) {
    const loaded = waitForTabComplete(tab.id);
    await chrome.tabs.reload(tab.id);
    await loaded;
  } else if (tab.status !== 'complete') {
    await waitForTabComplete(tab.id);
  }

  // Browser memory-saver must not kill the player tab
  await chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {});
  return tab;
}

async function runInTab(tabId, func, args = [], world = 'ISOLATED') {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func,
    args,
    world,
  });
  return injection?.result;
}

// ---------- functions injected into the Spotify page (must be self-contained) ----------

// MAIN world: route inside Spotify's SPA without reloading. Returns the first
// search row's href BEFORE navigating, so readers can ignore stale results.
function pageNavigate(path) {
  const oldHref = document
    .querySelector('[data-testid="tracklist-row"] a[href*="/track/"]')
    ?.getAttribute('href') || null;
  if (location.pathname !== path) {
    history.pushState(history.state, '', path);
    window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  }
  return oldHref;
}

// Waits for THIS query's search results. If `click` is true, plays the first row.
function useFirstSearchResult(query, oldHref, click) {
  const norm = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const isRightPage = () => {
    let path = location.pathname;
    try { path = decodeURIComponent(path); } catch (e) { /* keep raw */ }
    return path.startsWith('/search/') && norm(path).includes(norm(query));
  };
  const started = Date.now();

  return new Promise((resolve) => {
    const interval = setInterval(() => {
      const elapsed = Date.now() - started;
      if (elapsed > 8000) {
        clearInterval(interval);
        resolve({ ok: false, reason: isRightPage() ? 'no-results' : 'wrong-page' });
        return;
      }
      if (!isRightPage()) return;

      const row = document.querySelector('[data-testid="tracklist-row"]');
      const link = row?.querySelector('a[href*="/track/"]');
      const href = link?.getAttribute('href');
      if (!href) return;
      // Old results can still be on screen right after SPA navigation
      if (href === oldHref && elapsed < 2500) return;

      clearInterval(interval);
      const info = {
        ok: true,
        trackPath: new URL(href, location.origin).pathname,
        trackName: link.textContent.trim(),
      };

      if (click) {
        const playButton = row.querySelector('button[aria-label^="Play"]');
        // ONE click only — a second click on the same button pauses it
        if (playButton) {
          playButton.click();
        } else {
          row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
        }
      }
      resolve(info);
    }, 200);
  });
}

// Plays a pre-resolved track from its own page (/track/ID) — no search needed
function playOnTrackPage(trackPath, trackName) {
  const norm = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const started = Date.now();

  return new Promise((resolve) => {
    const interval = setInterval(() => {
      if (Date.now() - started > 6000) {
        clearInterval(interval);
        resolve({ ok: false, reason: 'track-page-timeout' });
        return;
      }
      if (location.pathname !== trackPath) return;

      // Previous track page can still be rendered — wait for this track's title
      if (trackName) {
        const titles = [...document.querySelectorAll('h1')].map((h) => norm(h.textContent));
        if (!titles.some((t) => t && (t.includes(norm(trackName)) || norm(trackName).includes(t)))) return;
      }

      const button = document.querySelector('[data-testid="action-bar-row"] [data-testid="play-button"]');
      if (!button) return;

      clearInterval(interval);
      const label = button.getAttribute('aria-label') || '';
      if (!label.startsWith('Pause')) button.click(); // already playing → don't toggle it off
      resolve({ ok: true, trackPath, trackName });
    }, 200);
  });
}

// ---------- public API ----------

export async function playSong({ videoId, query }) {
  const gen = ++generation;
  playsInFlight++;
  const superseded = { success: false, message: 'Superseded by newer request' };

  try {
    const tab = await getSpotifyTab();
    if (gen !== generation) return superseded;

    let result = null;
    const cached = resolved.get(videoId);

    // Fast path: track already resolved by prefetch → open its page and press play
    if (cached) {
      console.log('[Player] Queue hit, playing pre-resolved track:', cached.trackPath);
      await runInTab(tab.id, pageNavigate, [cached.trackPath], 'MAIN');
      result = await runInTab(tab.id, playOnTrackPage, [cached.trackPath, cached.trackName]);
      if (gen !== generation) return superseded;
    }

    // Normal path: SPA search + click first result
    if (!result?.ok) {
      const oldHref = await runInTab(tab.id, pageNavigate, [searchPath(query)], 'MAIN');
      result = await runInTab(tab.id, useFirstSearchResult, [query, oldHref, true]);
      if (gen !== generation) return superseded;
    }

    // Last resort: SPA routing didn't happen → real navigation (still in background)
    if (!result?.ok && result?.reason === 'wrong-page') {
      console.log('[Player] SPA navigation failed, doing full load');
      const loaded = waitForTabComplete(tab.id, (url) => urlMatchesQuery(url, query));
      await chrome.tabs.update(tab.id, { url: SPOTIFY_ORIGIN + searchPath(query), active: false });
      const ok = await loaded;
      if (gen !== generation) return superseded;
      if (ok) result = await runInTab(tab.id, useFirstSearchResult, [query, null, true]);
    }

    if (!result?.ok) {
      return { success: false, message: result?.reason || 'Could not play on Spotify' };
    }

    rememberResolved(videoId, { trackPath: result.trackPath, trackName: result.trackName });
    playerState.lastPlayStartedAt = Date.now();
    playerState.lastTrackName = result.trackName;
    console.log('[Player] Playing:', result.trackName, result.trackPath);
    return { success: true, message: 'Playing on Spotify', track: result.trackName };
  } catch (error) {
    console.error('[Player] Play error:', error);
    return { success: false, message: `Error: ${error.message}` };
  } finally {
    playsInFlight--;
    prefetchUpcoming();
  }
}

// YouTube playlist order → keep the next PREFETCH_LIMIT songs resolved
export function setUpcoming(list) {
  upcoming = (list || []).filter((v) => v?.videoId && v?.title).slice(0, PREFETCH_LIMIT);
  console.log('[Player] Queue updated:', upcoming.map((v) => v.title));
  prefetchUpcoming();
}

async function prefetchUpcoming() {
  if (prefetching) return;
  prefetching = true;

  try {
    while (playsInFlight === 0) {
      const next = upcoming.find((v) => !resolved.has(v.videoId) && !failedLookups.has(v.videoId));
      if (!next) break;

      // Only use a tab the user already has — prefetch never opens one
      const tab = await findSpotifyTab();
      if (!tab || tab.status !== 'complete' || tab.discarded) break;
      if (playsInFlight > 0) break; // a play started meanwhile — it owns the tab

      const oldHref = await runInTab(tab.id, pageNavigate, [searchPath(next.title)], 'MAIN');
      const result = await runInTab(tab.id, useFirstSearchResult, [next.title, oldHref, false]);

      if (result?.ok) {
        rememberResolved(next.videoId, { trackPath: result.trackPath, trackName: result.trackName });
        console.log('[Player] Pre-resolved:', next.title, '→', result.trackPath);
      } else if (playsInFlight === 0) {
        // Only blame the song if no play interrupted the lookup
        failedLookups.add(next.videoId);
        if (result?.reason === 'wrong-page') break; // SPA routing not working — don't retry blindly
      }
    }
  } catch (error) {
    console.log('[Player] Prefetch stopped:', error.message);
  } finally {
    prefetching = false;
  }
}
