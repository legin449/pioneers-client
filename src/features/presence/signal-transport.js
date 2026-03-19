import { getApiKey, getCaller } from '../auth/auth-state.js';
import { getApiBaseUrl } from '../../config/server-config.js';



export function sendSignalPayload(type, data, to) {
    // All signaling writes go through runtime state so feature modules do not keep their own socket globals.
    const socket = window.AppRuntime?.state?.ws?.socket || null;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
        console.warn(`Skip signaling "${type}": WebSocket is not connected`);
        return false;
    }

    try {
        socket.send(JSON.stringify({
            type,
            from: getCaller(),
            to,
            data,
            token: getApiKey()
        }));
        return true;
    } catch (error) {
        console.error(`Failed to send signaling "${type}":`, error);
        return false;
    }
}

/**
 * Sends a chat message to a chat by chat_id.
 * 
 * @param {number} chatId - Chat ID.
 * @param {string} text - Message text.
 * @param {number|null} fileId - Optional file ID.
 * @returns {boolean}
 */
export function sendChatMessage(chatId, text, fileId = null) {
    const data = { 
        chat_id: chatId,
        sender_id: null, // Will be determined by server from JWT
        text 
    };
    if (fileId !== null) {
        data.file_id = fileId;
    }
    return sendSignalPayload('chat_message', data, null);
}

/**
 * Requests chat history for a specific chat.
 * 
 * @param {number} chatId - Chat ID.
 * @param {number} limit - Number of messages.
 * @param {number} offset - Pagination offset.
 * @returns {boolean}
 */
export function requestChatHistory(chatId, limit = 100, offset = 0) {
    const payload = { 
        chat_id: chatId,
        limit, 
        offset 
    };
    console.log('Sending chat_history_request:', { payload });
    const result = sendSignalPayload('chat_history_request', payload, null);
    console.log('sendSignalPayload result:', result);
    return result;
}

/**
 * Requests unread messages across all chats.
 * 
 * @returns {boolean}
 */
export function requestUnreadMessages() {
    return sendSignalPayload('chat_unread_request', null, null);
}

/**
 * Uploads a file to the server.
 *
 * @param {File} file - The file to upload.
 * @returns {Promise<{id: number, filename: string, originalName: string, mimeType: string, size: number, url: string}>}
 */
export async function uploadFile(file) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }

    const formData = new FormData();
    formData.append('file', file);

    

    const response = await fetch(`${getApiBaseUrl()}/api/v1/upload`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`
        },
        body: formData
    });

    

    if (!response.ok) {
        const errorText = await response.text();
        
        throw new Error(`Upload failed: ${errorText}`);
    }

    return response.json();
}

/**
 * Gets the URL for downloading a file.
 *
 * @param {string} filename - The stored filename.
 * @param {string} apiKey - The API key for authentication.
 * @returns {string}
 */
export function getFileUrl(filename) {
    const apiKey = getApiKey();
    return `${getApiBaseUrl()}/api/v1/files?filename=${encodeURIComponent(filename)}&token=${apiKey}`;
}

/**
 * Edits a message in a chat.
 * 
 * @param {number} messageId - Message ID to edit.
 * @param {string} text - New message text.
 * @param {number} chatId - Chat ID.
 * @returns {boolean}
 */
export function editMessage(messageId, text, chatId) {
    return sendSignalPayload('edit_message', { messageId, text, chat_id: chatId }, null);
}

/**
 * Deletes a message from a chat.
 * 
 * @param {number} messageId - Message ID to delete.
 * @param {number} chatId - Chat ID.
 * @returns {boolean}
 */
export function deleteMessage(messageId, chatId) {
    return sendSignalPayload('delete_message', { messageId, chat_id: chatId }, null);
}
