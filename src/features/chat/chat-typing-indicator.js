/**
 * Typing indicator system for chat
 * Shows when the other user is typing
 */

import { t } from '../../ui/i18n.js';

// State
const typingUsers = new Map(); // chatId -> Set of usernames
let typingTimeout = null;
const TYPING_DEBOUNCE_MS = 1000;
const TYPING_IDLE_MS = 3000;

// DOM elements
let chatStatus = null;

/**
 * Initialize typing indicator
 */
export function initTypingIndicator() {
    chatStatus = document.getElementById('chat-status');
}

/**
 * Notify server that current user is typing
 * @param {number} chatId 
 * @param {Function} sendCallback - Function to send typing signal
 */
export function notifyTyping(chatId, sendCallback) {
    if (typingTimeout) {
        clearTimeout(typingTimeout);
    }
    
    typingTimeout = setTimeout(() => {
        if (typeof sendCallback === 'function') {
            sendCallback(chatId);
        }
        typingTimeout = null;
    }, TYPING_DEBOUNCE_MS);
}

/**
 * Handle incoming typing signal from another user
 * @param {number} chatId 
 * @param {string} username 
 */
export function handleUserTyping(chatId, username) {
    if (!chatId || !username) return;
    
    const chatTypingUsers = typingUsers.get(chatId) || new Set();
    chatTypingUsers.add(username);
    typingUsers.set(chatId, chatTypingUsers);
    
    updateTypingDisplay(chatId);
    
    // Auto-remove after idle timeout
    setTimeout(() => {
        removeTypingUser(chatId, username);
    }, TYPING_IDLE_MS);
}

/**
 * Remove user from typing indicator
 * @param {number} chatId 
 * @param {string} username 
 */
export function removeTypingUser(chatId, username) {
    const chatTypingUsers = typingUsers.get(chatId);
    if (!chatTypingUsers) return;
    
    chatTypingUsers.delete(username);
    
    if (chatTypingUsers.size === 0) {
        typingUsers.delete(chatId);
    }
    
    updateTypingDisplay(chatId);
}

/**
 * Update the typing indicator display
 * @param {number} chatId 
 */
function updateTypingDisplay(chatId) {
    if (!chatStatus) {
        chatStatus = document.getElementById('chat-status');
    }
    if (!chatStatus) return;
    
    const chatTypingUsers = typingUsers.get(chatId);
    if (!chatTypingUsers || chatTypingUsers.size === 0) {
        // Reset to default status handled by chat module
        return;
    }
    
    const users = Array.from(chatTypingUsers);
    let message = '';
    
    if (users.length === 1) {
        message = t('chat.typing', { user: users[0] }) || `${users[0]} печатает...`;
    } else if (users.length === 2) {
        message = t('chat.typingTwo', { user1: users[0], user2: users[1] }) || 
                  `${users[0]} и ${users[1]} печатают...`;
    } else {
        message = t('chat.typingMultiple', { count: users.length }) || 
                  `${users.length} человек печатают...`;
    }
    
    chatStatus.textContent = message;
    chatStatus.classList.add('typing-indicator-active');
}

/**
 * Get typing users for a chat
 * @param {number} chatId 
 * @returns {string[]}
 */
export function getTypingUsers(chatId) {
    const users = typingUsers.get(chatId);
    return users ? Array.from(users) : [];
}

/**
 * Clear typing state for a chat
 * @param {number} chatId 
 */
export function clearTypingState(chatId) {
    typingUsers.delete(chatId);
}

// Expose globally
window.handleUserTyping = handleUserTyping;

export default {
    initTypingIndicator,
    notifyTyping,
    handleUserTyping,
    removeTypingUser,
    getTypingUsers,
    clearTypingState
};