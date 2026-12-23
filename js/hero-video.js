/* Plays the Blender hero video. Load this before main.js. */

// main.js starts the 3D scene only when WebGL 2 works. This page has no 3D scene,
// so report that it does not. main.js then hides its canvas and does everything else as usual.
const getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
  return type === 'webgl2' ? null : getContext.call(this, type, ...rest);
};

const video = document.querySelector('.hero-video');
const tall = matchMedia('(max-aspect-ratio: 1/1)');
const small = matchMedia('(max-width: 60rem) and (pointer: coarse)'); // a phone held sideways
const still = matchMedia('(prefers-reduced-motion: reduce)');
let onScreen = false;

function pick() {
  if (tall.matches) return video.dataset.tall;
  return small.matches ? video.dataset.small : video.dataset.wide;
}

function update() {
  if (still.matches || !onScreen) {
    video.pause();
    return;
  }
  const src = pick();
  if (video.getAttribute('src') !== src) {
    video.classList.remove('ready');
    video.src = src;
  }
  // If the browser refuses to play, the still picture stays.
  video.play().catch(() => {});
}

// Phones refuse to play on their own in Low Power Mode, for example.
// They allow it after a tap, or when the phone leaves that mode, so ask again then.
function retry() {
  if (video.paused && !document.hidden) update();
}

// iPhones look at both the property and the attribute.
video.muted = true;
video.defaultMuted = true;
video.addEventListener('playing', () => video.classList.add('ready'));
// If the phone stops the video itself, show the still picture and not a frozen player with a play sign.
video.addEventListener('pause', () => {
  if (onScreen && !document.hidden) video.classList.remove('ready');
});
video.addEventListener('error', () => video.classList.remove('ready'));
for (const type of ['touchend', 'click', 'keydown']) {
  document.addEventListener(type, retry, { passive: true });
}
document.addEventListener('visibilitychange', retry);
window.addEventListener('pageshow', retry);
for (const query of [tall, small, still]) query.addEventListener('change', update);
new IntersectionObserver((entries) => {
  onScreen = entries[entries.length - 1].isIntersecting;
  update();
}).observe(video.parentElement);
