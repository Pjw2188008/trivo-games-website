import '../styles/global.css';

// Missing assets keep an honest text placeholder; supplying the file needs no code edit.
document.querySelectorAll('[data-image]').forEach(container => {
  const img = container.querySelector('img');
  const fallback = container.querySelector('[data-fallback]');
  const showFallback = () => { img.hidden = true; fallback.hidden = false; };
  img.addEventListener('error', showFallback);
  if (img.complete && img.naturalWidth === 0) showFallback();
});

document.querySelector('[data-start-game]')?.addEventListener('click', () => {
  const notice = document.querySelector('#game-notice');
  notice.hidden = false;
  notice.focus();
});

// Rebuild after adding the real Unity output; no game is requested before it exists.
document.querySelector('[data-inline-game]')?.addEventListener('click', event => {
  const button = event.currentTarget;
  const notice = document.querySelector('#inline-game-notice');
  if (!__UNKNOWN_BUILD_AVAILABLE__) {
    notice.hidden = false;
    notice.focus();
    return;
  }
  const panel = document.querySelector('#inline-game-panel');
  const frame = document.querySelector('#inline-game-frame');
  if (!frame.hasAttribute('src')) frame.src = '/games/unknown/index.html';
  panel.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  frame.focus();
});
