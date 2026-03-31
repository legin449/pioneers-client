/**
 * Title Bar Controls Module
 * Управление кнопками свернуть, развернуть, закрыть для кастомного title bar
 */

export function initTitleBar() {
  const titleBar = document.querySelector('.title-bar');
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

  // Скрытие title bar в полноэкранном режиме
  if (window.appBridge?.onFullscreenChanged) {
    window.appBridge.onFullscreenChanged((isFullscreen) => {
      if (titleBar) {
        titleBar.style.display = isFullscreen ? 'none' : 'flex';
      }
      // Также убираем padding-top у контента
      const app = document.getElementById('App');
      const loginPanel = document.getElementById('login-panel');
      if (app) {
        app.style.paddingTop = isFullscreen ? '0' : '';
      }
      if (loginPanel) {
        loginPanel.style.paddingTop = isFullscreen ? '0' : '';
      }
    });
  }
}
