const widget = document.getElementById('volumeWidget');
const slider = document.getElementById('volumeSlider');
const volumeValue = document.getElementById('volumeValue');
const closeBtn = document.getElementById('closeWidget');
const handle = document.querySelector('.draggable-handle');

let isDragging = false;
let offsetX = 0;
let offsetY = 0;

slider.addEventListener('input', (e) => {
  const val = e.target.value;
  volumeValue.textContent = val + '%';

  chrome.runtime.sendMessage({
    action: 'SET_VOLUME',
    payload: { percent: parseInt(val) }
  }).catch(console.error);
});

closeBtn.addEventListener('click', () => {
  widget.style.display = 'none';
});

handle.addEventListener('mousedown', (e) => {
  isDragging = true;
  offsetX = e.clientX - widget.offsetLeft;
  offsetY = e.clientY - widget.offsetTop;
});

document.addEventListener('mousemove', (e) => {
  if (!isDragging) return;

  widget.style.position = 'fixed';
  widget.style.left = (e.clientX - offsetX) + 'px';
  widget.style.top = (e.clientY - offsetY) + 'px';
  widget.style.right = 'auto';
  widget.style.bottom = 'auto';
});

document.addEventListener('mouseup', () => {
  isDragging = false;
});

chrome.storage.local.get('userVolume', (result) => {
  if (result.userVolume) {
    slider.value = result.userVolume;
    volumeValue.textContent = result.userVolume + '%';
  }
});

slider.addEventListener('change', (e) => {
  chrome.storage.local.set({ userVolume: e.target.value });
});
