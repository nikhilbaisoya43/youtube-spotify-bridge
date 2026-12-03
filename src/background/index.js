import { setupMessageHandler } from './message-handler.js';
import { spotifyController } from './spotify-controller.js';

console.log('[Background] Service Worker started');

// Initialize Spotify controller
spotifyController.initialize().catch(console.error);

// Setup message listener
setupMessageHandler();

// Listen for extension installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[Background] Extension installed');
  }
});
