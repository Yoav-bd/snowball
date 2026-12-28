import { config } from './config.js';

const $ = (selector) => document.querySelector(selector);

/* Links to the app */
function safeLink(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

for (const link of document.querySelectorAll('[data-link]')) {
  const href = safeLink(config[link.dataset.link]);
  if (href) {
    link.href = href;
    continue;
  }
  link.removeAttribute('href');
  link.setAttribute('role', 'link');
  link.setAttribute('aria-disabled', 'true');
  const soon = document.createElement('span');
  soon.className = 'soon';
  soon.textContent = 'Coming soon';
  link.append(' ', soon);
}

/* The week, before and after */
const example = $('#example');

function showWeek(state) {
  example.dataset.state = state;
  for (const button of document.querySelectorAll('[data-show]')) {
    button.setAttribute('aria-pressed', String(button.dataset.show === state));
  }
}

for (const button of document.querySelectorAll('[data-show]')) {
  button.addEventListener('click', () => showWeek(button.dataset.show));
}
// Open on the old week, so the change can be seen happening.
showWeek('before');
$('#fix').addEventListener('click', () => {
  showWeek('after');
  $('[data-show="after"]').focus({ preventScroll: true });
});

/* Hero scene. Without it, the still picture behind the canvas shows. */
const canvas = $('#scene');

function showFallback() {
  canvas.hidden = true;
}

// Starting the scene blocks the page for a moment, so let the text and picture paint first.
await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 60)));

try {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('No WebGL');
  const { initScene } = await import('./scene.js');
  await initScene(canvas, { onError: showFallback });
} catch {
  showFallback();
}
