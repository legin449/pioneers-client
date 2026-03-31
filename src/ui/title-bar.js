/**
 * Title Bar Controls Module
 * Управление кнопками свернуть, развернуть, закрыть для кастомного title bar
 */

export function initTitleBar() {
  const minimizeBtn = document.getElementById('title-bar-minimize');
  const maximizeBtn = document.getElementById('title-bar-maximize');
  const closeBtn = document.getElementById('title-bar-close');

  if (minimizeBtn) {
    minimizeBtn.addEventListener('click', () => {
      window.appBridge?.send('window-minimize');
    });
  }

  if (maximizeBtn) {
    maximizeBtn.addEventListener('click', () => {
      window.appBridge?.send('window-maximize');
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      window.appBridge?.send('window-close');
    });
  }
}
