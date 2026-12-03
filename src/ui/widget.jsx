import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { messaging } from '../utils/messaging.js';

function Widget() {
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(50);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);

  useEffect(() => {
    // Poll for current track
    const interval = setInterval(() => {
      fetchCurrentTrack();
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const fetchCurrentTrack = async () => {
    try {
      const response = await messaging.send('GET_CURRENT_TRACK');
      if (response.track) {
        setCurrentTrack(response.track.item);
        setIsPlaying(response.track.is_playing);
        setVolume(response.track.device?.volume_percent || 50);
      }
    } catch (error) {
      console.error('Failed to fetch current track:', error);
    }
  };

  const handlePlay = async () => {
    await messaging.send('SET_PLAYBACK', { isPlaying: true });
    setIsPlaying(true);
  };

  const handlePause = async () => {
    await messaging.send('SET_PLAYBACK', { isPlaying: false });
    setIsPlaying(false);
  };

  const handleSkipNext = async () => {
    await messaging.send('SKIP_NEXT');
  };

  const handleSkipPrevious = async () => {
    await messaging.send('SKIP_PREVIOUS');
  };

  const handleVolumeChange = async (e) => {
    const newVolume = parseInt(e.target.value);
    setVolume(newVolume);
    await messaging.send('SET_VOLUME', { percent: newVolume });
  };

  const handleLike = async () => {
    if (currentTrack?.id) {
      await messaging.send('LIKE_TRACK', { trackId: currentTrack.id });
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await messaging.send('SEARCH_TRACK', { query: searchQuery });
      setSearchResults(response.tracks || []);
    } catch (error) {
      console.error('Search failed:', error);
    }
  };

  const playTrack = async (trackUri) => {
    await messaging.send('PLAY_TRACK', { trackUri });
    setShowSearch(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  return (
    <div className="widget">
      {/* Now Playing */}
      {currentTrack && (
        <div className="widget-now-playing">
          <img src={currentTrack.album?.images[0]?.url} alt="Album" className="widget-album-art" />
          <div className="widget-track-info">
            <p className="widget-track-name">{currentTrack.name}</p>
            <p className="widget-track-artist">
              {currentTrack.artists?.map(a => a.name).join(', ')}
            </p>
          </div>
        </div>
      )}

      {/* Playback Controls */}
      <div className="widget-controls">
        <button onClick={handleSkipPrevious} className="widget-btn">⏮</button>
        <button
          onClick={isPlaying ? handlePause : handlePlay}
          className="widget-btn widget-btn-play"
        >
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button onClick={handleSkipNext} className="widget-btn">⏭</button>
        <button onClick={handleLike} className="widget-btn">♥</button>
      </div>

      {/* Volume Control */}
      <div className="widget-volume">
        <label>🔊</label>
        <input
          type="range"
          min="0"
          max="100"
          value={volume}
          onChange={handleVolumeChange}
          className="widget-volume-slider"
        />
        <span>{volume}%</span>
      </div>

      {/* Search Section */}
      <div className="widget-search-section">
        <button
          onClick={() => setShowSearch(!showSearch)}
          className="widget-btn widget-btn-search"
        >
          🔍 Search
        </button>

        {showSearch && (
          <form onSubmit={handleSearch} className="widget-search-form">
            <input
              type="text"
              placeholder="Search songs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="widget-search-input"
            />
            <button type="submit" className="widget-btn">Go</button>
          </form>
        )}

        {searchResults.length > 0 && (
          <div className="widget-search-results">
            {searchResults.slice(0, 3).map((track) => (
              <div
                key={track.id}
                onClick={() => playTrack(track.uri)}
                className="widget-search-result-item"
              >
                <p className="widget-result-name">{track.name}</p>
                <p className="widget-result-artist">
                  {track.artists?.map(a => a.name).join(', ')}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('widget-root'));
root.render(<Widget />);
