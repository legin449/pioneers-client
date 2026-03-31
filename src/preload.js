const { contextBridge, ipcRenderer } = require('electron');

const allowedInvokeChannels = new Set([
  'get-app-version',
  'get-app-author',
  'app-meta:get',
  'auth-session:write',
  'auth-session:read',
  'auth-session:clear',
  'audio-router:start',
  'audio-router:stop',
  'window-is-maximized',
]);

const allowedSendChannels = new Set([
  'window-minimize',
  'window-maximize',
  'window-close',
  'window-toggle-fullscreen',
]);

contextBridge.exposeInMainWorld('appBridge', {
  invoke(channel, ...args) {
    if (!allowedInvokeChannels.has(channel)) {
      return Promise.reject(new Error(`IPC channel is not allowed: ${channel}`));
    }

    return ipcRenderer.invoke(channel, ...args);
  },

  send(channel, ...args) {
    if (!allowedSendChannels.has(channel)) {
      throw new Error(`IPC send channel is not allowed: ${channel}`);
    }
    ipcRenderer.send(channel, ...args);
  },

  onFullscreenChanged(callback) {
    const handler = (_, isFullscreen) => callback(isFullscreen);
    ipcRenderer.on('fullscreen-changed', handler);
    return () => ipcRenderer.removeListener('fullscreen-changed', handler);
  },
});
