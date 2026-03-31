/**
 * Title Bar Controls Module
 * Управление кнопками свернуть, развернуть, закрыть для кастомного title bar
 * Поддерживает как macOS traffic lights, так и Discord-style кнопки
 */

export function initTitleBar() {
  const titleBar = document.querySelector('.title-bar');
  
  // macOS traffic light buttons
  const minimizeBtn = document.getElementById('title-bar-minimize');
  const maximizeBtn = document.getElementById('title-bar-maximize');
  const closeBtn = document.getElementById('title-bar-close');
  
  // Discord-style buttons
  const minimizeBtnDiscord = document.getElementById('title-bar-minimize-discord');
  const maximizeBtnDiscord = document.getElementById('title-bar-maximize-discord');
  const closeBtnDiscord = document.getElementById('title-bar-close-discord');

  // macOS buttons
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
  
  // Discord-style buttons
  if (minimizeBtnDiscord) {
    minimizeBtnDiscord.addEventListener('click', () => {
      window.appBridge?.send('window-minimize');
    });
  }

  if (maximizeBtnDiscord) {
    maximizeBtnDiscord.addEventListener('click', () => {
      window.appBridge?.send('window-maximize');
    });
  }

  if (closeBtnDiscord) {
    closeBtnDiscord.addEventListener('click', () => {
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
