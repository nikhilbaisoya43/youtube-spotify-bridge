import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { messaging } from '../utils/messaging.js';

function Popup() {
  const [likedTracks, setLikedTracks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadLikedTracks();
  }, []);

  const loadLikedTracks = async () => {
    try {
      const data = await chrome.storage.local.get('likedTracks');
      setLikedTracks(data.likedTracks || []);
      setIsLoading(false);
    } catch (error) {
      console.error('Failed to load liked tracks:', error);
      setIsLoading(false);
    }
  };

  const clearLikes = async () => {
    await chrome.storage.local.set({ likedTracks: [] });
    setLikedTracks([]);
  };

  const openSpotifyTab = () => {
    chrome.tabs.create({ url: 'https://open.spotify.com' });
  };

  if (isLoading) {
    return <div className="popup-container"><p>Loading...</p></div>;
  }

  return (
    <div className="popup-container">
      <header className="popup-header">
        <h1>🎵 Spotify Bridge</h1>
        <p className="subtitle">No API, No Client ID, Just You & Spotify</p>
      </header>

      <div className="popup-content">
        <div className="info-box">
          <p>✅ <strong>How to use:</strong></p>
          <ul>
            <li>Go to YouTube.com</li>
            <li>Click any video</li>
            <li>Spotify opens automatically</li>
            <li>Play the song!</li>
          </ul>
        </div>

        <div className="likes-section">
          <h3>❤️ Your Liked Songs ({likedTracks.length})</h3>
          {likedTracks.length > 0 ? (
            <div className="likes-list">
              {likedTracks.map((track, idx) => (
                <div key={idx} className="like-item">
                  <span>♪ {track}</span>
                </div>
              ))}
              <button onClick={clearLikes} className="btn btn-danger">
                Clear All
              </button>
            </div>
          ) : (
            <p className="empty-state">No liked songs yet. Like songs from YouTube!</p>
          )}
        </div>

        <div className="actions">
          <button onClick={openSpotifyTab} className="btn btn-primary">
            Open Spotify
          </button>
        </div>
      </div>

      <footer className="popup-footer">
        <p>⚠️ Personal use only. Not affiliated with Spotify.</p>
      </footer>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('popup-root'));
root.render(<Popup />);
