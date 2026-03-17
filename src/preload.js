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
]);

contextBridge.exposeInMainWorld('appBridge', {
    invoke(channel, ...args) {
        if (!allowedInvokeChannels.has(channel)) {
            return Promise.reject(new Error(`IPC channel is not allowed: ${channel}`));
        }

        return ipcRenderer.invoke(channel, ...args);
    },
});
