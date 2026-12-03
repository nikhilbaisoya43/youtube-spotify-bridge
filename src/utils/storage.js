// Storage utilities
export const storage = {
  // Get value from local storage
  async get(key) {
    const result = await chrome.storage.local.get(key);
    return result[key];
  },

  // Set value in local storage
  async set(key, value) {
    return chrome.storage.local.set({ [key]: value });
  },

  // Remove value from local storage
  async remove(key) {
    return chrome.storage.local.remove(key);
  },

  // Get all values
  async getAll() {
    return chrome.storage.local.get(null);
  },

  // Clear all storage
  async clear() {
    return chrome.storage.local.clear();
  },

  // Listen for storage changes
  onChange(callback) {
    chrome.storage.local.onChanged.addListener((changes) => {
      callback(changes);
    });
  },
};
