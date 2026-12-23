/* Plays the example chat on the drawn phone. The text is all in the HTML; this only shows it step by step.
   With reduced motion the whole chat stands still instead. */
(() => {
  const phone = document.querySelector('.bd');
  const list = phone.querySelector('.bd-list');
  const chat = phone.querySelector('.bd-chat');
  const clock = phone.querySelector('.bd-clock');
  const field = phone.querySelector('.bd-field');
  const items = [...list.children];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const typing = document.createElement('div');
  typing.className = 'bd-typing';
  typing.setAttribute('aria-hidden', 'true');
  typing.innerHTML = '<i></i><i></i><i></i>';

  /* A wait that stops while the phone is off the screen. */
  let inView = false, playing = false;
  let left = 0, since = 0, timer = 0, done = null;

  function arm() {
    since = performance.now();
    timer = setTimeout(() => { const next = done; done = null; next(); }, left);
  }
  function wait(ms) {
    return new Promise((resolve) => {
      done = resolve;
      left = ms;
      if (playing) arm();
    });
  }
  function update() {
    phone.classList.toggle('bd-live', !reduce.matches);
    const now = inView && !document.hidden && !reduce.matches;
    if (now === playing) return;
    playing = now;
    phone.classList.toggle('bd-play', playing);
    if (!done) return;
    if (playing) arm();
    else {
      clearTimeout(timer);
      left = Math.max(0, left - (performance.now() - since));
    }
  }

  /* The chat stays at its newest line, like a real one. */
  let last = items[1];
  const scroll = () => list.style.setProperty('--y', `${chat.clientHeight - last.offsetTop - last.offsetHeight - 10}px`);
  function follow(item) {
    last = item;
    scroll();
  }
  function show(item) {
    item.classList.add('bd-on');
    const time = item.querySelector('.bd-time');
    if (time) clock.textContent = time.textContent;
    follow(item);
  }
  const text = (item) => item.querySelector('p:last-of-type').textContent;
  const readingTime = (item) => 900 + 45 * [...item.querySelectorAll('p')].map((p) => p.textContent).join(' ').length;

  function reset() {
    for (const item of items) item.classList.remove('bd-on');
    show(items[0]);
    show(items[1]);
  }

  async function play() {
    for (;;) {
      await wait(readingTime(items[1]));
      for (const [i, item] of items.entries()) {
        if (i < 2) continue;
        if (item.matches('.bd-day')) {
          clock.textContent = items[i + 1].querySelector('.bd-time').textContent;
          show(item);
          await wait(700);
          continue;
        }
        if (item.matches('.bd-me')) {
          field.dataset.draft = text(item);
          await wait(900);
          field.dataset.draft = '';
        } else {
          typing.style.setProperty('--top', `${item.offsetTop}px`);
          list.append(typing);
          follow(typing);
          await wait(1200);
          typing.remove();
        }
        show(item);
        await wait(readingTime(item));
      }
      await wait(4000);
      list.classList.add('bd-away');
      await wait(700);
      reset();
      await wait(500);
      list.classList.remove('bd-away');
    }
  }

  update();
  reset();
  play();
  new ResizeObserver(scroll).observe(list);
  new ResizeObserver(scroll).observe(chat);
  reduce.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1].intersectionRatio >= 0.3;
    update();
  }, { threshold: [0, 0.3] }).observe(phone);
})();
