// Message passing utilities
export const messaging = {
  // Send message to background script
  async send(action, payload = {}) {
    try {
      const response = await chrome.runtime.sendMessage({
        action,
        payload,
      });
      return response;
    } catch (error) {
      console.error(`Message '${action}' failed:`, error);
      throw error;
    }
  },

  // Listen for messages (for content/popup scripts)
  onMessage(callback) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      callback(message, sender, sendResponse);
      return true;
    });
  },
};
