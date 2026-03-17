/**
 * Room participants panel management.
 * Shows list of participants in the current call with their status.
 */

import { getCaller } from '../auth/auth-state.js';

let participantsPanel = null;
let participantsList = null;
let participantsCount = null;
let localParticipant = null;

const participantStates = new Map();

/**
 * Gets avatar color for a username.
 * @param {string} name - Username
 * @returns {string} Color hex string
 */
function getAvatarColor(name) {
    const palette = ["#EE6A59", "#F9AC67", "#4CAF50", "#3F51B5", "#009688", "#795548"];
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) {
        hash = (hash * 31 + name.charCodeAt(i)) | 0;
    }
    return palette[Math.abs(hash) % palette.length];
}

/**
 * Gets avatar initial for a username.
 * @param {string} name - Username
 * @returns {string} First letter uppercase
 */
function getAvatarInitial(name) {
    const source = (name || '').trim();
    if (!source) return '?';
    return source[0].toUpperCase();
}

/**
 * Initializes the room participants panel.
 */
export function initRoomParticipants() {
    participantsPanel = document.getElementById('room-participants');
    participantsList = document.getElementById('room-participants-list');
    participantsCount = document.getElementById('room-participants-count');
    
    if (!participantsPanel || !participantsList || !participantsCount) {
        console.warn('Room participants elements not found');
        return;
    }
    
    console.log('Room participants panel initialized');
}

/**
 * Shows the participants panel.
 */
export function showRoomParticipants() {
    if (participantsPanel) {
        participantsPanel.classList.remove('hidden');
    }
}

/**
 * Hides the participants panel.
 */
export function hideRoomParticipants() {
    if (participantsPanel) {
        participantsPanel.classList.add('hidden');
    }
}

/**
 * Sets the local participant info.
 * @param {string} username - Local user's username
 */
export function setLocalParticipant(username) {
    localParticipant = username;
    
    if (localParticipant) {
        participantStates.set(localParticipant, {
            username: localParticipant,
            isSpeaking: false,
            isCameraOff: true,
            isMuted: false,
            isLocal: true
        });
    }
    
    renderParticipants();
}

/**
 * Updates participant speaking state.
 * @param {string} streamId - Stream ID (e.g., 'cameraVideo' for local, 'livekit-identity-camera' for remote)
 * @param {boolean} speaking - Whether participant is speaking
 * @param {number} intensity - Speaking intensity (0-1)
 */
export function updateParticipantSpeaking(streamId, speaking, intensity = 0) {
    const username = streamIdToUsername(streamId);
    if (!username) return;
    
    const state = participantStates.get(username);
    if (state) {
        state.isSpeaking = speaking;
        renderParticipants();
    }
}

/**
 * Updates participant camera state.
 * @param {string} username - Participant username
 * @param {boolean} isOff - Whether camera is off
 */
export function updateParticipantCameraState(username, isOff) {
    if (!username) return;
    
    let state = participantStates.get(username);
    if (!state) {
        state = {
            username,
            isSpeaking: false,
            isCameraOff: isOff,
            isMuted: false,
            isLocal: username === localParticipant
        };
        participantStates.set(username, state);
    } else {
        state.isCameraOff = isOff;
    }
    
    renderParticipants();
}

/**
 * Updates participant mute state.
 * @param {string} username - Participant username
 * @param {boolean} isMuted - Whether microphone is muted
 */
export function updateParticipantMuteState(username, isMuted) {
    if (!username) return;
    
    let state = participantStates.get(username);
    if (!state) {
        state = {
            username,
            isSpeaking: false,
            isCameraOff: false,
            isMuted,
            isLocal: username === localParticipant
        };
        participantStates.set(username, state);
    } else {
        state.isMuted = isMuted;
    }
    
    renderParticipants();
}

/**
 * Adds a participant to the panel.
 * @param {string} username - Participant username
 * @param {Object} options - Additional options
 */
export function addParticipant(username, options = {}) {
    if (!username) return;
    
    participantStates.set(username, {
        username,
        isSpeaking: false,
        isCameraOff: options.isCameraOff !== undefined ? options.isCameraOff : true,
        isMuted: options.isMuted !== undefined ? options.isMuted : false,
        isLocal: username === localParticipant
    });
    
    renderParticipants();
}

/**
 * Removes a participant from the panel.
 * @param {string} username - Participant username
 */
export function removeParticipant(username) {
    if (!username) return;
    
    participantStates.delete(username);
    renderParticipants();
}

/**
 * Clears all participants (except local).
 */
export function clearParticipants() {
    participantStates.clear();
    
    if (localParticipant) {
        participantStates.set(localParticipant, {
            username: localParticipant,
            isSpeaking: false,
            isCameraOff: true,
            isMuted: false,
            isLocal: true
        });
    }
    
    renderParticipants();
}

/**
 * Converts stream ID to username.
 * @param {string} streamId - Stream ID
 * @returns {string|null} Username
 */
function streamIdToUsername(streamId) {
    if (streamId === 'cameraVideo') {
        return localParticipant;
    }
    
    if (streamId === 'displayVideo') {
        return localParticipant; // screen share from local
    }
    
    // Remote stream format: livekit-identity-source
    if (streamId.startsWith('livekit-')) {
        const parts = streamId.split('-');
        if (parts.length >= 2) {
            return parts[1]; // identity is the second part
        }
    }
    
    return null;
}

/**
 * Renders the participants list.
 */
function renderParticipants() {
    if (!participantsList || !participantsCount) return;
    
    const participants = Array.from(participantStates.values());
    
    // Sort: local first, then alphabetically
    participants.sort((a, b) => {
        if (a.isLocal && !b.isLocal) return -1;
        if (!a.isLocal && b.isLocal) return 1;
        return (a.username || '').localeCompare(b.username || '');
    });
    
    participantsCount.textContent = participants.length.toString();
    
    participantsList.innerHTML = participants.map(p => {
        const avatarColor = getAvatarColor(p.username || 'user');
        const avatarInitial = getAvatarInitial(p.username);
        
        let statusText = '';
        let statusClass = '';
        
        if (p.isSpeaking) {
            statusText = '🗣️';
            statusClass = 'speaking';
        } else if (p.isMuted && p.isCameraOff) {
            statusText = '🔇📷';
            statusClass = 'muted camera-off';
        } else if (p.isMuted) {
            statusText = '🔇';
            statusClass = 'muted';
        } else if (p.isCameraOff) {
            statusText = '📷';
            statusClass = 'camera-off';
        }
        
        const localBadge = p.isLocal ? ' (вы)' : '';
        
        return `
            <li class="${p.isSpeaking ? 'is-speaking' : ''}" data-username="${p.username}">
                <div class="participant-avatar" style="background: ${avatarColor}">${avatarInitial}</div>
                <span class="participant-name">${p.username}${localBadge}</span>
                <span class="participant-status ${statusClass}">${statusText}</span>
            </li>
        `;
    }).join('');
}

// Re-export for use in LiveKit integration
export { participantStates };

/**
 * Gets all participants for display.
 * @returns {Array}
 */
export function getAllParticipants() {
    return Array.from(participantStates.values());
}

/**
 * Gets the count of participants.
 * @returns {number}
 */
export function getParticipantCount() {
    return participantStates.size;
}
