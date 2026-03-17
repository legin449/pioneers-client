// DOM elements - initialized synchronously since script loads after DOM
export const callButton = document.getElementById('call');
export const streamButton = document.getElementById('streamButton');
export const cameraButton = document.getElementById('camera');
export const cameraDeviceTrigger = document.getElementById('cameraDeviceTrigger');
export const cameraDeviceDropdown = document.getElementById('cameraDeviceDropdown');
export const endCall = document.getElementById('endCall');
export const micButton = document.getElementById('mic');
export const micDeviceTrigger = document.getElementById('micDeviceTrigger');
export const micDeviceDropdown = document.getElementById('micDeviceDropdown');
export const quickMuteAllButton = document.getElementById('quickMuteAll');
export const streamProfileTrigger = document.getElementById('streamProfileTrigger');
export const streamProfileDropdown = document.getElementById('streamProfileDropdown');
export const streamPresetTrigger = document.getElementById('streamPresetTrigger');
export const streamPresetDropdown = document.getElementById('streamPresetDropdown');
export const streamFpsTrigger = document.getElementById('streamFpsTrigger');
export const streamFpsDropdown = document.getElementById('streamFpsDropdown');
export const screenShareAudioMuteButton = document.getElementById('screenShareAudioMuteButton');
export const loginPanel = document.getElementById('login-panel');
export const loginField = document.getElementById('username');
export const passwordField = document.getElementById('password');
export const serverUrlField = document.getElementById('server-url');
export const loginButton = document.getElementById('login');
export const app = document.getElementById('App');
export const welcome = document.getElementById('welcome');
export const buttons = document.getElementById('buttons');
export const callButton2 = document.getElementById('call-button');
export const userList = document.getElementById('user-list');
export const videoPanelContainer = document.querySelector('.video-panel-container');
export const contentContainer = document.querySelector('.content');
export const peerStatus = document.getElementById('peer-status');
export const serverBadge = document.getElementById('server-badge');
export const serverBadgeText = document.getElementById('server-badge-text');
export const peerStatusIndicator = document.getElementById('peer-status-indicator');
export const peerStatusText = document.getElementById('peer-status-text');
export const wsStatusIndicator = document.getElementById('ws-status-indicator');
export const wsStatusText = document.getElementById('ws-status-text');
export const wsReconnectButton = document.getElementById('ws-reconnect-button');
export const logoutButton = document.getElementById('logout-button');

// Group chat elements
export const groupList = document.getElementById('group-list');
export const createGroupBtn = document.getElementById('create-group-btn');
export const createGroupModal = document.getElementById('create-group-modal');
export const groupNameInput = document.getElementById('group-name-input');
export const groupDescInput = document.getElementById('group-desc-input');
export const confirmCreateGroupBtn = document.getElementById('confirm-create-group');
export const cancelCreateGroupBtn = document.getElementById('cancel-create-group');
export const addMemberModal = document.getElementById('add-member-modal');
export const addMemberInput = document.getElementById('add-member-input');
export const confirmAddMemberBtn = document.getElementById('confirm-add-member');
export const cancelAddMemberBtn = document.getElementById('cancel-add-member');
export const groupMembersPanel = document.getElementById('group-members-panel');
export const friendsPanel = document.getElementById('friends-panel');
export const groupsPanel = document.getElementById('groups-panel');
export const panelTabs = document.querySelectorAll('.panel-tab');

/**
 * Toggles visibility of the video panel container.
 *
 * @param {boolean} visible
 * @returns {void}
 */
export function setVideoPanelVisible(visible) {
    if (!videoPanelContainer) {
        return;
    }

    videoPanelContainer.hidden = !visible;
    if (contentContainer) {
        contentContainer.classList.toggle('chat-only', !visible);
    }
}

setVideoPanelVisible(false);
