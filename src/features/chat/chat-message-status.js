/**
 * Message status tracking system
 * Shows pending, sent, delivered, failed states for messages
 */

import { t } from '../../ui/i18n.js';
import { toast } from '../../ui/toast-notifications.js';

// Message status enum
export const MessageStatus = {
    PENDING: 'pending',
    SENDING: 'sending',
    SENT: 'sent',
    DELIVERED: 'delivered',
    FAILED: 'failed'
};

// State - stores message status by chatId -> messageId -> status
const messageStatusStore = new Map();

// Pending messages queue (not yet confirmed by server)
const pendingMessages = new Map(); // tempId -> message data

let tempIdCounter = 0;

/**
 * Generate a temporary ID for optimistic messages
 * @returns {string}
 */
export function generateTempId() {
    return `temp_${Date.now()}_${++tempIdCounter}`;
}

/**
 * Set status for a message
 * @param {number} chatId 
 * @param {string} messageId 
 * @param {string} status 
 */
export function setMessageStatus(chatId, messageId, status) {
    const chatStatuses = messageStatusStore.get(chatId) || new Map();
    chatStatuses.set(messageId, {
        status,
        timestamp: Date.now()
    });
    messageStatusStore.set(chatId, chatStatuses);
    
    updateMessageStatusUI(messageId, status);
}

/**
 * Get status for a message
 * @param {number} chatId 
 * @param {string} messageId 
 * @returns {string|null}
 */
export function getMessageStatus(chatId, messageId) {
    const chatStatuses = messageStatusStore.get(chatId);
    if (!chatStatuses) return null;
    const statusData = chatStatuses.get(messageId);
    return statusData ? statusData.status : null;
}

/**
 * Add a pending message (optimistic UI update)
 * @param {number} chatId 
 * @param {Object} messageData 
 * @returns {string} tempId
 */
export function addPendingMessage(chatId, messageData) {
    const tempId = generateTempId();
    
    pendingMessages.set(tempId, {
        chatId,
        messageData,
        status: MessageStatus.PENDING,
        createdAt: Date.now()
    });
    
    setMessageStatus(chatId, tempId, MessageStatus.PENDING);
    
    return tempId;
}

/**
 * Mark message as sending (in progress)
 * @param {string} tempId 
 */
export function markMessageSending(tempId) {
    const pending = pendingMessages.get(tempId);
    if (!pending) return;
    
    pending.status = MessageStatus.SENDING;
    setMessageStatus(pending.chatId, tempId, MessageStatus.SENDING);
}

/**
 * Confirm message was sent successfully (server responded)
 * @param {string} tempId 
 * @param {string} realMessageId 
 */
export function confirmMessageSent(tempId, realMessageId) {
    const pending = pendingMessages.get(tempId);
    if (!pending) return;
    
    const chatId = pending.chatId;
    
    // Remove from pending
    pendingMessages.delete(tempId);
    
    // Update status store with real ID
    const chatStatuses = messageStatusStore.get(chatId);
    if (chatStatuses) {
        chatStatuses.delete(tempId);
    }
    
    // Set as sent with real ID
    setMessageStatus(chatId, realMessageId, MessageStatus.SENT);
}

/**
 * Mark message as failed
 * @param {string} tempId 
 * @param {string} [errorMessage]
 */
export function markMessageFailed(tempId, errorMessage) {
    const pending = pendingMessages.get(tempId);
    if (!pending) return;
    
    pending.status = MessageStatus.FAILED;
    setMessageStatus(pending.chatId, tempId, MessageStatus.FAILED);
    
    if (errorMessage) {
        toast.error(errorMessage);
    }
}

/**
 * Update UI for message status
 * @param {string} messageId 
 * @param {string} status 
 */
function updateMessageStatusUI(messageId, status) {
    const messageEl = document.querySelector(`[data-message-id="${messageId}"]`);
    if (!messageEl) return;
    
    // Remove old status class
    messageEl.classList.remove('message-pending', 'message-sending', 'message-sent', 'message-delivered', 'message-failed');
    
    // Add new status class
    messageEl.classList.add(`message-${status}`);
    
    // Update or create status indicator
    let statusIndicator = messageEl.querySelector('.message-status-indicator');
    if (!statusIndicator) {
        statusIndicator = document.createElement('span');
        statusIndicator.className = 'message-status-indicator';
        const meta = messageEl.querySelector('.chat-message-meta');
        if (meta) {
            meta.appendChild(statusIndicator);
        }
    }
    
    // Update status indicator content
    const statusIcons = {
        [MessageStatus.PENDING]: '⏳',
        [MessageStatus.SENDING]: '📤',
        [MessageStatus.SENT]: '✓',
        [MessageStatus.DELIVERED]: '✓✓',
        [MessageStatus.FAILED]: '⚠'
    };
    
    statusIndicator.textContent = statusIcons[status] || '';
    statusIndicator.title = t(`chat.status.${status}`) || status;
    
    // Add retry button for failed messages
    if (status === MessageStatus.FAILED) {
        const retryBtn = messageEl.querySelector('.message-retry-btn');
        if (!retryBtn) {
            const btn = document.createElement('button');
            btn.className = 'message-retry-btn';
            btn.textContent = t('chat.retry') || 'Retry';
            btn.onclick = () => {
                // Dispatch custom event for retry
                messageEl.dispatchEvent(new CustomEvent('message-retry', {
                    detail: { messageId },
                    bubbles: true
                }));
            };
            messageEl.appendChild(btn);
        }
    } else {
        const retryBtn = messageEl.querySelector('.message-retry-btn');
        if (retryBtn) retryBtn.remove();
    }
}

/**
 * Get all pending messages for a chat
 * @param {number} chatId 
 * @returns {Array}
 */
export function getPendingMessages(chatId) {
    const messages = [];
    for (const [tempId, data] of pendingMessages) {
        if (data.chatId === chatId) {
            messages.push({ tempId, ...data });
        }
    }
    return messages;
}

/**
 * Clear all pending messages (e.g., on chat switch)
 * @param {number} chatId 
 */
export function clearPendingMessages(chatId) {
    for (const [tempId, data] of pendingMessages) {
        if (data.chatId === chatId) {
            pendingMessages.delete(tempId);
        }
    }
}

/**
 * Get pending message by temp ID
 * @param {string} tempId 
 * @returns {Object|null}
 */
export function getPendingMessage(tempId) {
    return pendingMessages.get(tempId) || null;
}

export default {
    MessageStatus,
    generateTempId,
    setMessageStatus,
    getMessageStatus,
    addPendingMessage,
    markMessageSending,
    confirmMessageSent,
    markMessageFailed,
    getPendingMessages,
    clearPendingMessages,
    getPendingMessage
};