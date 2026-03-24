/**
 * Soundpad module for playing sounds in real-time during calls.
 * Handles fetching sounds list, playing sounds, and receiving play_sound events via WebSocket.
 */

import { getApiBaseUrl } from '../../config/server-config.js';
import { getApiKey } from '../auth/auth-state.js';
import { sendSignalPayload } from '../presence/signal-transport.js';
import { t } from '../../ui/i18n.js';
import { openSoundEditor, closeEditor, isEditorOpen } from './sound-editor.js';

let soundpadPanel = null;
let soundNameDialog = null;
let soundsCache = new Map();
let currentChatId = null;
let isSoundpadOpen = false;
let openJustNow = false;
let pendingSoundFile = null;
let pendingSoundDefaultName = null;
let autoCloseTimeout = null;

/**
 * Creates the soundpad panel element.
 * @returns {HTMLElement}
 */
function createSoundpadPanel() {
    const panel = document.createElement('div');
    panel.className = 'soundpad-panel hidden';
    panel.id = 'soundpad-panel';
    panel.innerHTML = `
        <div class="soundpad-panel-header">
            <div class="soundpad-panel-title">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M3 9V15H7L12 20V4L7 9H3Z" fill="currentColor"/>
                    <path d="M16.5 12C16.5 10.23 15.48 8.71 14 7.97V16.02C15.48 15.29 16.5 13.77 16.5 12Z" fill="currentColor"/>
                    <path d="M14 3.23V5.29C16.89 6.15 19 8.83 19 12C19 15.17 16.89 17.85 14 18.71V20.77C18.01 19.86 21 16.28 21 12C21 7.72 18.01 4.14 14 3.23Z" fill="currentColor"/>
                </svg>
                <span>Soundpad</span>
            </div>
            <div class="soundpad-panel-actions">
                <button class="soundpad-upload-btn" id="soundpad-upload-btn" type="button" title="Upload sound">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M12 5V19M5 12H19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </button>
                <button class="soundpad-close-btn" id="soundpad-close-btn" type="button" title="Close">×</button>
            </div>
        </div>
        <div class="soundpad-panel-content">
            <div class="soundpad-loading hidden" id="soundpad-loading">
                <div class="soundpad-spinner"></div>
            </div>
            <div class="soundpad-empty hidden" id="soundpad-empty">
                <svg class="soundpad-empty-icon" width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M3 9V15H7L12 20V4L7 9H3Z" fill="currentColor" opacity="0.5"/>
                    <path d="M16.5 12C16.5 10.23 15.48 8.71 14 7.97V16.02C15.48 15.29 16.5 13.77 16.5 12Z" fill="currentColor" opacity="0.5"/>
                    <path d="M14 3.23V5.29C16.89 6.15 19 8.83 19 12C19 15.17 16.89 17.85 14 18.71V20.77C18.01 19.86 21 16.28 21 12C21 7.72 18.01 4.14 14 3.23Z" fill="currentColor" opacity="0.5"/>
                </svg>
                <span class="soundpad-empty-text">No sounds uploaded</span>
            </div>
            <div class="soundpad-grid" id="soundpad-grid"></div>
        </div>
        <input type="file" id="soundpad-file-input" accept="audio/*" hidden />
    `;
    return panel;
}

/**
 * Creates the sound name dialog (small popup for naming sounds).
 * @returns {HTMLElement}
 */
function createSoundNameDialog() {
    const dialog = document.createElement('div');
    dialog.className = 'soundpad-name-dialog hidden';
    dialog.id = 'soundpad-name-dialog';
    dialog.innerHTML = `
        <div class="soundpad-name-dialog-content">
            <input type="text" class="soundpad-name-input" id="soundpad-name-input" placeholder="Sound name" />
            <div class="soundpad-name-dialog-buttons">
                <button class="soundpad-name-btn soundpad-name-cancel" id="soundpad-name-cancel" type="button">✕</button>
                <button class="soundpad-name-btn soundpad-name-confirm" id="soundpad-name-confirm" type="button">✓</button>
            </div>
        </div>
    `;
    return dialog;
}

/**
 * Schedules auto-close of soundpad after mouse leaves.
 */
function scheduleAutoClose() {
    cancelAutoClose();
    autoCloseTimeout = setTimeout(() => {
        if (isSoundpadOpen) {
            closeSoundpad();
        }
    }, 2000);
}

/**
 * Cancels the auto-close timer.
 */
function cancelAutoClose() {
    if (autoCloseTimeout) {
        clearTimeout(autoCloseTimeout);
        autoCloseTimeout = null;
    }
}

/**
 * Gets or creates the soundpad panel element.
 * @returns {HTMLElement}
 */
function getSoundpadPanel() {
    if (!soundpadPanel) {
        soundpadPanel = createSoundpadPanel();
        document.body.appendChild(soundpadPanel);
        
        // Setup upload button
        const uploadBtn = soundpadPanel.querySelector('#soundpad-upload-btn');
        const closeBtn = soundpadPanel.querySelector('#soundpad-close-btn');
        const fileInput = soundpadPanel.querySelector('#soundpad-file-input');
        
        uploadBtn.addEventListener('click', () => {
            if (!currentChatId) {
                console.warn('Cannot upload sound: no active chat');
                return;
            }
            cancelAutoClose();
            fileInput.click();
        });
        
        closeBtn.addEventListener('click', () => {
            closeSoundpad();
        });
        
        fileInput.addEventListener('change', handleFileSelect);
        
        // Auto-close when mouse leaves the panel for 2 seconds
        soundpadPanel.addEventListener('mouseenter', () => {
            cancelAutoClose();
        });
        
        soundpadPanel.addEventListener('mouseleave', () => {
            scheduleAutoClose();
        });
        
        // Close on click outside (with delay to prevent immediate close after open)
        document.addEventListener('click', (e) => {
            if (openJustNow) {
                openJustNow = false;
                return;
            }
            if (isSoundpadOpen && 
                soundpadPanel && 
                !soundpadPanel.contains(e.target) &&
                !e.target.closest('.soundpad-btn') &&
                !e.target.closest('#soundpad-panel')) {
                closeSoundpad();
            }
        });
        
        // Close on window blur (focus lost)
        window.addEventListener('blur', () => {
            if (isSoundpadOpen) {
                closeSoundpad();
            }
        });
        
        // Close on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && isSoundpadOpen) {
                closeSoundpad();
            }
        });
    }
    return soundpadPanel;
}

/**
 * Gets or creates the sound name dialog.
 * @returns {HTMLElement}
 */
function getSoundNameDialog() {
    if (!soundNameDialog) {
        soundNameDialog = createSoundNameDialog();
        document.body.appendChild(soundNameDialog);
        
        const input = soundNameDialog.querySelector('#soundpad-name-input');
        const cancelBtn = soundNameDialog.querySelector('#soundpad-name-cancel');
        const confirmBtn = soundNameDialog.querySelector('#soundpad-name-confirm');
        
        cancelBtn.addEventListener('click', () => {
            hideSoundNameDialog();
            pendingSoundFile = null;
            pendingSoundDefaultName = null;
        });
        
        confirmBtn.addEventListener('click', () => {
            const name = input.value.trim();
            if (name && pendingSoundFile) {
                hideSoundNameDialog();
                uploadSoundWithPendingFile(name);
            }
        });
        
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const name = input.value.trim();
                if (name && pendingSoundFile) {
                    hideSoundNameDialog();
                    uploadSoundWithPendingFile(name);
                }
            } else if (e.key === 'Escape') {
                hideSoundNameDialog();
                pendingSoundFile = null;
                pendingSoundDefaultName = null;
            }
        });
    }
    return soundNameDialog;
}

/**
 * Shows the sound name dialog.
 * @param {string} defaultName - Default name for the sound
 */
function showSoundNameDialog(defaultName) {
    const dialog = getSoundNameDialog();
    const input = dialog.querySelector('#soundpad-name-input');
    
    input.value = defaultName || '';
    dialog.classList.remove('hidden');
    
    // Focus the input and select all text
    setTimeout(() => {
        input.focus();
        input.select();
    }, 0);
}

/**
 * Hides the sound name dialog.
 */
function hideSoundNameDialog() {
    const dialog = getSoundNameDialog();
    dialog.classList.add('hidden');
}

/**
 * Uploads the pending sound file.
 * @param {string} name - Sound name
 */
async function uploadSoundWithPendingFile(name) {
    if (!pendingSoundFile || !currentChatId) {
        return;
    }
    
    const file = pendingSoundFile;
    pendingSoundFile = null;
    pendingSoundDefaultName = null;
    
    try {
        await uploadSound(file, name);
        // Refresh sounds list after upload
        soundsCache.delete(currentChatId);
        const sounds = await fetchSoundsByChat(currentChatId);
        soundsCache.set(currentChatId, sounds);
        renderSoundsList(sounds);
    } catch (error) {
        console.error('Failed to upload sound:', error);
        alert(t('soundpad.uploadError') || 'Failed to upload sound');
    }
}

/**
 * Handles file selection for sound upload.
 * Opens the sound editor for trimming and volume adjustment.
 * @param {Event} event - File input change event
 */
function handleFileSelect(event) {
    const file = event.target.files?.[0];
    if (!file) {
        return;
    }
    
    // Reset file input
    event.target.value = '';
    
    // Validate file type
    if (!file.type.startsWith('audio/')) {
        alert(t('soundpad.invalidFileType') || 'Please select an audio file');
        return;
    }
    
    // Validate file size (32MB max)
    const maxSize = 32 * 1024 * 1024;
    if (file.size > maxSize) {
        alert(t('soundpad.fileTooLarge') || 'File size must be less than 32MB');
        return;
    }
    
    if (!currentChatId) {
        console.warn('Cannot upload sound: no active chat');
        return;
    }
    
    // Open sound editor for trimming and preview
    const defaultName = file.name.replace(/\.[^/.]+$/, '');
    
    openSoundEditor(file, defaultName, async (processedBlob, name, onProgress) => {
        // Upload the processed sound
        try {
            await uploadSoundWithProgress(processedBlob, name, onProgress);
            
            // Refresh sounds list after upload
            soundsCache.delete(currentChatId);
            const sounds = await fetchSoundsByChat(currentChatId);
            soundsCache.set(currentChatId, sounds);
            renderSoundsList(sounds);
        } catch (error) {
            console.error('Failed to upload sound:', error);
            throw error;
        }
    });
}

/**
 * Uploads a sound file to the server with progress callback.
 * @param {Blob} blob - Audio blob to upload
 * @param {string} name - Sound name
 * @param {(progress: number) => void} onProgress - Progress callback
 * @returns {Promise<Object>}
 */
async function uploadSoundWithProgress(blob, name, onProgress) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }
    
    const formData = new FormData();
    formData.append('file', blob, 'sound.wav');
    formData.append('name', name);
    formData.append('chat_id', currentChatId.toString());
    formData.append('sender_id', (await getCurrentUserId()).toString());
    
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable && typeof onProgress === 'function') {
                const progress = Math.round((event.loaded / event.total) * 100);
                onProgress(progress);
            }
        });
        
        xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    const response = JSON.parse(xhr.responseText);
                    resolve(response);
                } catch (error) {
                    reject(new Error(`Failed to parse response: ${error.message}`));
                }
            } else {
                reject(new Error(`Upload failed: ${xhr.status} ${xhr.statusText}`));
            }
        });
        
        xhr.addEventListener('error', () => {
            reject(new Error('Upload failed: network error'));
        });
        
        xhr.addEventListener('abort', () => {
            reject(new Error('Upload aborted'));
        });
        
        xhr.open('POST', `${getApiBaseUrl()}/api/v1/sound/upload`);
        xhr.setRequestHeader('Authorization', `Bearer ${apiKey}`);
        xhr.send(formData);
    });
}

/**
 * Uploads a sound file to the server.
 * @param {File} file - Audio file to upload
 * @param {string} name - Sound name
 * @returns {Promise<Object>}
 */
async function uploadSound(file, name) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }
    
    const formData = new FormData();
    formData.append('file', file);
    
    // Add form fields matching server's FormValue expectations
    formData.append('name', name);
    formData.append('chat_id', currentChatId.toString());
    formData.append('sender_id', (await getCurrentUserId()).toString());
    
    const response = await fetch(`${getApiBaseUrl()}/api/v1/sound/upload`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`
        },
        body: formData
    });
    
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to upload sound: ${errorText}`);
    }
    
    return response.json();
}

/**
 * Gets the current user ID.
 * @returns {Promise<number>}
 */
async function getCurrentUserId() {
    const { getUserId } = await import('../auth/auth-state.js');
    const userId = getUserId();
    if (!userId) {
        throw new Error('User ID not available');
    }
    return userId;
}

/**
 * Fetches sounds for a specific chat from the server.
 * @param {number} chatId
 * @returns {Promise<Array>}
 */
async function fetchSoundsByChat(chatId) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }

    const response = await fetch(`${getApiBaseUrl()}/api/v1/sound/list`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ chat_id: chatId })
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to fetch sounds: ${errorText}`);
    }

    const data = await response.json();
    return data.sounds || [];
}

/**
 * Creates a sound item element for the soundpad list.
 * @param {Object} sound - Sound object with id, name, filename, etc.
 * @returns {HTMLElement}
 */
function createSoundItem(sound) {
    const item = document.createElement('button');
    item.className = 'soundpad-item';
    item.type = 'button';
    item.dataset.soundId = sound.id;
    item.dataset.soundName = sound.name;
    item.dataset.soundFilename = sound.filename;
    
    const iconSpan = document.createElement('span');
    iconSpan.className = 'soundpad-item-icon';
    iconSpan.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M3 9V15H7L12 20V4L7 9H3Z" fill="currentColor"/>
            <path d="M16.5 12C16.5 10.23 15.48 8.71 14 7.97V16.02C15.48 15.29 16.5 13.77 16.5 12Z" fill="currentColor"/>
            <path d="M14 3.23V5.29C16.89 6.15 19 8.83 19 12C19 15.17 16.89 17.85 14 18.71V20.77C18.01 19.86 21 16.28 21 12C21 7.72 18.01 4.14 14 3.23Z" fill="currentColor"/>
        </svg>
    `;
    
    const nameSpan = document.createElement('span');
    nameSpan.className = 'soundpad-item-name';
    nameSpan.textContent = sound.name || `Sound ${sound.id}`;
    
    item.appendChild(iconSpan);
    item.appendChild(nameSpan);
    
    // Add click handler to play sound
    item.addEventListener('click', (e) => {
        e.stopPropagation();
        playSound(sound);
        // Visual feedback
        item.classList.add('playing');
        setTimeout(() => item.classList.remove('playing'), 300);
    });
    
    return item;
}

/**
 * Renders the list of sounds in the soundpad.
 * @param {Array} sounds - Array of sound objects
 */
function renderSoundsList(sounds) {
    const panel = getSoundpadPanel();
    const gridEl = panel.querySelector('#soundpad-grid');
    const loadingEl = panel.querySelector('#soundpad-loading');
    const emptyEl = panel.querySelector('#soundpad-empty');
    
    loadingEl.classList.add('hidden');
    
    if (!sounds || sounds.length === 0) {
        emptyEl.classList.remove('hidden');
        gridEl.innerHTML = '';
        return;
    }
    
    emptyEl.classList.add('hidden');
    gridEl.innerHTML = '';
    
    sounds.forEach(sound => {
        const item = createSoundItem(sound);
        gridEl.appendChild(item);
    });
}

/**
 * Positions the panel above the soundpad button.
 * @param {HTMLElement} panel - The panel element
 */
function positionPanel(panel) {
    const btn = document.getElementById('soundpad-btn');
    if (!btn) {
        // Default position if button not found - center of screen
        positionPanelCentered(panel);
        return;
    }
    
    const rect = btn.getBoundingClientRect();
    const panelWidth = 480;
    const panelHeight = 400;
    const margin = 12;
    
    // Position above the button (bottom of panel just above the button)
    let bottom = window.innerHeight - rect.top + margin;
    let right = window.innerWidth - rect.right - margin;
    
    // Adjust if panel would go off screen horizontally
    if (right + panelWidth > window.innerWidth) {
        right = window.innerWidth - panelWidth - margin;
    }
    
    // Make sure panel doesn't go off screen at the top
    const minBottom = panelHeight + margin;
    if (bottom < minBottom) {
        bottom = minBottom;
    }
    
    panel.style.bottom = `${bottom}px`;
    panel.style.right = `${right}px`;
    panel.style.top = 'auto';
    panel.style.left = 'auto';
    panel.style.transform = 'none';
}

/**
 * Positions the panel in the center of the screen.
 * @param {HTMLElement} panel - The panel element
 */
function positionPanelCentered(panel) {
    panel.style.top = '50%';
    panel.style.left = '50%';
    panel.style.bottom = 'auto';
    panel.style.right = 'auto';
    panel.style.transform = 'translate(-50%, -50%)';
}

/**
 * Opens the soundpad panel and loads sounds for the specified chat.
 * @param {number} chatId - The chat ID to load sounds for
 */
export async function openSoundpad(chatId) {
    if (!chatId) {
        console.warn('Cannot open soundpad: no chat ID');
        return;
    }
    
    currentChatId = chatId;
    const panel = getSoundpadPanel();
    
    // Position panel near the button
    positionPanel(panel);
    
    // Show panel
    panel.classList.remove('hidden');
    isSoundpadOpen = true;
    openJustNow = true;  // Prevent immediate close from click event
    
    // Show loading state
    const loadingEl = panel.querySelector('#soundpad-loading');
    const emptyEl = panel.querySelector('#soundpad-empty');
    const gridEl = panel.querySelector('#soundpad-grid');
    
    loadingEl.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    gridEl.innerHTML = '';
    
    try {
        // Check cache first
        let sounds = soundsCache.get(chatId);
        
        if (!sounds) {
            sounds = await fetchSoundsByChat(chatId);
            soundsCache.set(chatId, sounds);
        }
        
        renderSoundsList(sounds);
    } catch (error) {
        console.error('Failed to load sounds:', error);
        loadingEl.classList.add('hidden');
        emptyEl.classList.remove('hidden');
        emptyEl.querySelector('.soundpad-empty-text').textContent = t('soundpad.loadError') || 'Failed to load sounds';
    }
}

/**
 * Closes the soundpad panel.
 */
export function closeSoundpad() {
    const panel = getSoundpadPanel();
    panel.classList.add('hidden');
    isSoundpadOpen = false;
}

/**
 * Toggles the soundpad popover.
 * @param {number} chatId - The chat ID to load sounds for
 */
export function toggleSoundpad(chatId) {
    if (isSoundpadOpen) {
        closeSoundpad();
    } else {
        openSoundpad(chatId);
    }
}

/**
 * Plays a sound locally (for the current user).
 * @param {Object} sound - Sound object with id, name, filename, etc.
 */
async function playSoundLocally(sound) {
    const apiKey = getApiKey();
    if (!apiKey) {
        console.warn('Cannot play sound: not authenticated');
        return;
    }
    
    try {
        // Use POST /api/v1/sound to download the sound file
        const response = await fetch(`${getApiBaseUrl()}/api/v1/sound?filename=${encodeURIComponent(sound.filename)}`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`Failed to fetch sound: ${response.status}`);
        }
        
        const blob = await response.blob();
        const audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);
        
        // Store reference to handle cleanup
        audio.dataset.soundId = sound.id;
        
        audio.addEventListener('ended', () => {
            URL.revokeObjectURL(audioUrl);
            audio.remove();
        });
        
        audio.addEventListener('error', (e) => {
            console.error('Failed to play sound:', e);
            URL.revokeObjectURL(audioUrl);
            audio.remove();
        });
        
        await audio.play();
    } catch (err) {
        console.error('Failed to play sound:', err);
    }
}

/**
 * Checks if there's an active LiveKit call/room.
 * @returns {boolean}
 */
function hasActiveCall() {
    return Boolean(window.AppRuntime?.state?.livekit?.roomName || window.AppRuntime?.state?.livekit?.room);
}

/**
 * Sends a play sound signal to all participants in the chat.
 * @param {Object} sound - Sound object to play
 */
export function playSound(sound) {
    if (!currentChatId) {
        console.warn('Cannot play sound: no active chat');
        return;
    }
    
    // Check if there's an active call
    if (!hasActiveCall()) {
        console.warn('Cannot play sound: no active call');
        alert(t('soundpad.noActiveCall') || 'Cannot play sound: no active call. Start a call first.');
        return;
    }
    
    // Play locally first
    playSoundLocally(sound);
    
    // Send to other participants via WebSocket
    // Per API docs and server repo.Sound struct:
    // - id, name, filename, senderId, chat_id
    const soundData = {
        id: sound.id,
        name: sound.name,
        filename: sound.filename || sound.FileName,
        senderId: sound.senderId || sound.sender_id || sound.SenderId,
        chat_id: currentChatId
    };
    
    sendSignalPayload('sound', soundData, null);
}

/**
 * Gets stream ID for a username by searching through avatar names.
 * @param {string} username - Username to find stream for
 * @returns {string|null}
 */
function getStreamIdByUsername(username) {
    if (!username) return null;
    
    // Local user's camera stream
    const localUsername = window.AppRuntime?.state?.auth?.authState?.username;
    if (username === localUsername) {
        return 'cameraVideo';
    }
    
    // Remote users - check videoManager streams
    const videoManager = window.videoManager;
    if (!videoManager || !videoManager.tileElements) return null;
    
    // Look for matching streamId pattern: livekit-{username}-camera
    const expectedStreamId = `livekit-${username}-camera`;
    
    for (const [streamId] of videoManager.tileElements) {
        if (streamId === expectedStreamId) {
            return streamId;
        }
    }
    
    // Fallback: check if any streamId contains the username
    for (const [streamId] of videoManager.tileElements) {
        if (streamId && streamId.includes(username)) {
            return streamId;
        }
    }
    
    return null;
}

/**
 * Handles incoming play_sound event from WebSocket.
 * @param {Object} message - WebSocket message with type 'play_sound'
 */
export function handlePlaySound(message) {
    if (!message || !message.data) {
        console.warn('Invalid play_sound message:', message);
        return;
    }
    
    const sound = message.data;
    const senderUsername = message.from;
    
    console.log('[Soundpad] Received play_sound:', { senderUsername, soundName: sound.name });
    
    // Play the sound locally
    playSoundLocally(sound);
    
    // Show notification on sender's video tile
    if (senderUsername) {
        const streamId = getStreamIdByUsername(senderUsername);
        console.log('[Soundpad] Looking for streamId for user:', senderUsername, 'found:', streamId);
        
        if (streamId) {
            const videoManager = window.videoManager;
            if (videoManager && typeof videoManager.showSoundNotification === 'function') {
                console.log('[Soundpad] Showing notification on streamId:', streamId);
                videoManager.showSoundNotification(streamId, sound.name || 'Sound');
            } else {
                console.warn('[Soundpad] videoManager not available or showSoundNotification not found');
            }
        } else {
            console.warn('[Soundpad] No streamId found for user:', senderUsername);
        }
    }
}

/**
 * Clears the sounds cache for a specific chat or all chats.
 * @param {number} [chatId] - Optional chat ID to clear cache for
 */
export function clearSoundsCache(chatId) {
    if (chatId) {
        soundsCache.delete(chatId);
    } else {
        soundsCache.clear();
    }
}

/**
 * Sets the current chat ID for soundpad operations.
 * @param {number} chatId
 */
export function setCurrentChatId(chatId) {
    currentChatId = chatId;
}

/**
 * Checks if soundpad is currently open.
 * @returns {boolean}
 */
export function isSoundpadOpenState() {
    return isSoundpadOpen;
}

/**
 * Opens the soundpad panel centered on screen.
 * Use this when opening from context menu (not from video panel button).
 * @param {number} chatId - The chat ID to load sounds for
 */
export async function openSoundpadCentered(chatId) {
    if (!chatId) {
        console.warn('Cannot open soundpad: no chat ID');
        return;
    }
    
    currentChatId = chatId;
    const panel = getSoundpadPanel();
    
    // Position panel in the center of the screen
    positionPanelCentered(panel);
    
    // Show panel
    panel.classList.remove('hidden');
    isSoundpadOpen = true;
    openJustNow = true;
    
    // Show loading state
    const loadingEl = panel.querySelector('#soundpad-loading');
    const emptyEl = panel.querySelector('#soundpad-empty');
    const gridEl = panel.querySelector('#soundpad-grid');
    
    loadingEl.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    gridEl.innerHTML = '';
    
    try {
        // Check cache first
        let sounds = soundsCache.get(chatId);
        
        if (!sounds) {
            sounds = await fetchSoundsByChat(chatId);
            soundsCache.set(chatId, sounds);
        }
        
        renderSoundsList(sounds);
    } catch (error) {
        console.error('Failed to load sounds:', error);
        loadingEl.classList.add('hidden');
        emptyEl.classList.remove('hidden');
        emptyEl.querySelector('.soundpad-empty-text').textContent = t('soundpad.loadError') || 'Failed to load sounds';
    }
}
