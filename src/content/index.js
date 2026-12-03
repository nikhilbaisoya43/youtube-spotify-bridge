import { youtubeInterceptor } from './youtube-detector.js';

console.log('[Content Script] YouTube interceptor loaded');

function injectVolumeWidget() {
  // Create iframe for volume widget
  const iframe = document.createElement('iframe');
  iframe.src = chrome.runtime.getURL('src/ui/volume-widget.html');
  iframe.style.position = 'fixed';
  iframe.style.bottom = '20px';
  iframe.style.right = '20px';
  iframe.style.width = '280px';
  iframe.style.height = 'auto';
  iframe.style.border = 'none';
  iframe.style.borderRadius = '12px';
  iframe.style.zIndex = '999999';
  iframe.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.5)';

  document.body.appendChild(iframe);
  console.log('[Content Script] Volume widget injected');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    youtubeInterceptor.startIntercepting();
    injectVolumeWidget();
  });
} else {
  youtubeInterceptor.startIntercepting();
  injectVolumeWidget();
}
