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
