import { config } from './config.js';

const $ = (selector) => document.querySelector(selector);

/* Sign-up buttons */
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
  if (!href) continue;
  link.href = href;
  link.removeAttribute('role');
  link.removeAttribute('aria-disabled');
  link.querySelector('.soon')?.remove();
}

/* Demo video */
function youtubeId(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^(www|m)\./, '');
    let id = null;
    if (host === 'youtu.be') id = url.pathname.slice(1);
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
    }
    return /^[\w-]{6,20}$/.test(id || '') ? id : null;
  } catch {
    return null;
  }
}

function showVideo(value) {
  const id = youtubeId(value);
  let player;
  if (id) {
    player = document.createElement('iframe');
    player.src = `https://www.youtube-nocookie.com/embed/${id}`;
    player.allow = 'encrypted-media; picture-in-picture; fullscreen';
    player.allowFullscreen = true;
    player.referrerPolicy = 'strict-origin-when-cross-origin';
  } else if (/\.mp4($|[?#])/i.test(value)) {
    player = document.createElement('video');
    player.src = value;
    player.controls = true;
    player.playsInline = true;
    player.preload = 'metadata';
  } else {
    return;
  }
  player.title = 'Snowball demo video';
  $('#video').classList.remove('empty');
  $('#video').replaceChildren(player);
}

if (config.videoUrl) showVideo(config.videoUrl.trim());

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
