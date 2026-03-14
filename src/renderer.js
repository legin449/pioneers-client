/**
 * This file will automatically be loaded by webpack and run in the "renderer" context.
 * To learn more about the differences between the "main" and the "renderer" context in
 * Electron, visit:
 *
 * https://electronjs.org/docs/tutorial/process-model
 *
 * By default, Node.js integration in this file is disabled. When enabling Node.js integration
 * in a renderer process, please be aware of potential security implications. You can read
 * more about security risks here:
 *
 * https://electronjs.org/docs/tutorial/security
 *
 * To enable Node.js integration in this file, open up `main.js` and enable the `nodeIntegration`
 * flag:
 *
 * ```
 *  // Create the browser window.
 *  mainWindow = new BrowserWindow({
 *    width: 800,
 *    height: 600,
 *    webPreferences: {
 *      nodeIntegration: true
 *    }
 *  });
 * ```
 */

import './index.css';
import './core/app-runtime.js'
import './videoManager.js'
import './incoming.js';
import './ui/dom-elements.js';
import './config/server-config.js';
import './ui/bootstrap.js'
import './ui/app-status.js'
import './ui/audio-notifications.js'
import './ui/video-panel-resize.js'
import './login.js';
import './livekit.js';
import './webrtc.js';
import './websocket.js';
import './media/local-tracks.js'
import './media/avatar.js'
import './media/button-state.js'
import './media/screen-share-utils.js'
import './media/call-controls.js'
import './chat.js';
import './usersPanel.js';
// import './session-storage.js';

console.log(
  '👋 This message is being logged by "renderer.js", included via webpack',
);
