const player = document.querySelector('#flipside-game-player');
const fullscreenButton = document.querySelector('[data-game-fullscreen]');
const status = document.querySelector('#fullscreen-status');

// Fullscreen only the containing element. Never access the cross-origin frame DOM.
if (player && fullscreenButton && document.fullscreenEnabled && player.requestFullscreen) {
  fullscreenButton.hidden = false;
  fullscreenButton.addEventListener('click', async () => {
    status.hidden = true;
    try {
      if (document.fullscreenElement === player) await document.exitFullscreen();
      else await player.requestFullscreen();
    } catch {
      status.textContent = '전체화면 전환이 차단됐습니다. 게임 안의 전체화면 버튼을 이용해 주세요.';
      status.hidden = false;
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const active = document.fullscreenElement === player;
    fullscreenButton.textContent = active ? '전체화면 종료' : '전체화면';
    fullscreenButton.setAttribute('aria-pressed', String(active));
  });
}
