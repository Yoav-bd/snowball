/* Plays the Blender hero video. Load this before main.js. */

// main.js starts the 3D scene only when WebGL 2 works. This page has no 3D scene,
// so report that it does not. main.js then hides its canvas and does everything else as usual.
const getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
  return type === 'webgl2' ? null : getContext.call(this, type, ...rest);
};

const video = document.querySelector('.hero-video');
const tall = matchMedia('(max-aspect-ratio: 1/1)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let onScreen = false;

function update() {
  if (still.matches || !onScreen) {
    video.pause();
    return;
  }
  const src = tall.matches ? video.dataset.tall : video.dataset.wide;
  if (video.getAttribute('src') !== src) {
    video.classList.remove('ready');
    video.src = src;
  }
  // If the browser refuses to play, the still picture stays.
  video.play().catch(() => {});
}

video.muted = true;
video.addEventListener('playing', () => video.classList.add('ready'));
tall.addEventListener('change', update);
still.addEventListener('change', update);
new IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  update();
}).observe(video.parentElement);
