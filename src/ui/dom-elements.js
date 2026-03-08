const callButton = document.getElementById('call');
const streamButton = document.getElementById('streamButton');
const cameraButton = document.getElementById('camera');
const cameraDeviceTrigger = document.getElementById('cameraDeviceTrigger');
const cameraDeviceDropdown = document.getElementById('cameraDeviceDropdown');
const endCall = document.getElementById('endCall');
const micButton = document.getElementById('mic');
const micDeviceTrigger = document.getElementById('micDeviceTrigger');
const micDeviceDropdown = document.getElementById('micDeviceDropdown');
const quickMuteAllButton = document.getElementById('quickMuteAll');
const streamPresetTrigger = document.getElementById('streamPresetTrigger');
const streamPresetDropdown = document.getElementById('streamPresetDropdown');
const streamFpsTrigger = document.getElementById('streamFpsTrigger');
const streamFpsDropdown = document.getElementById('streamFpsDropdown');
const streamAudioTrigger = document.getElementById('streamAudioTrigger');
const streamAudioDropdown = document.getElementById('streamAudioDropdown');
const loginPanel = document.getElementById('login-panel');
const loginField = document.getElementById('username');
const passwordField = document.getElementById('password');
const serverUrlField = document.getElementById('server-url');
const loginButton = document.getElementById('login');
const app = document.getElementById('App');
const welcome = document.getElementById('welcome');
const buttons = document.getElementById('buttons');
const callButton2 = document.getElementById('call-button');
const userList = document.getElementById('user-list');
const videoPanelContainer = document.querySelector('.video-panel-container');
const contentContainer = document.querySelector('.content');
const peerStatus = document.getElementById('peer-status');
const peerStatusIndicator = document.getElementById('peer-status-indicator');
const peerStatusText = document.getElementById('peer-status-text');
const wsStatusIndicator = document.getElementById('ws-status-indicator');
const wsStatusText = document.getElementById('ws-status-text');
const wsReconnectButton = document.getElementById('ws-reconnect-button');
const logoutButton = document.getElementById('logout-button');

/**
 * Toggles visibility of the video panel container.
 *
 * @param {boolean} visible
 * @returns {void}
 */
function setVideoPanelVisible(visible) {
    if (!videoPanelContainer) {
        return;
    }

    videoPanelContainer.hidden = !visible;
    if (contentContainer) {
        contentContainer.classList.toggle('chat-only', !visible);
    }
}

setVideoPanelVisible(false);
