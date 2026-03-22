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

export function requestChatHistory(chatId, limit = 100, offset = 0) {
    const payload = { 
        chat_id: chatId,
        limit, 
        offset 
    };
    return sendSignalPayload('chat_history_request', payload, null);
}

export function requestUnreadMessages() {
    return sendSignalPayload('chat_unread_request', null, null);
}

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

export function getFileUrl(filename) {
    const apiKey = getApiKey();
    return `${getApiBaseUrl()}/api/v1/files?filename=${encodeURIComponent(filename)}&token=${apiKey}`;
}

export async function getFileInfoById(fileId) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }

    const response = await fetch(`${getApiBaseUrl()}/api/v1/file?id=${fileId}`, {
        method: 'GET',
        headers: {
            'Authorization': `Bearer ${apiKey}`
        }
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to get file info: ${errorText}`);
    }

    return response.json();
}

export function editMessage(messageId, text, chatId) {
    return sendSignalPayload('edit_message', { messageId, text, chat_id: chatId }, null);
}

export function deleteMessage(messageId, chatId) {
    return sendSignalPayload('delete_message', { messageId, chat_id: chatId }, null);
}
