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

/**
 * Uploads a file to the server with optional progress callback.
 * 
 * @param {File} file - File to upload
 * @param {(progress: number) => void} [onProgress] - Progress callback (0-100)
 * @returns {Promise<{id: string, filename: string, originalName: string, mimeType: string, size: number}>}
 */
export function uploadFile(file, onProgress) {
    return new Promise((resolve, reject) => {
        const apiKey = getApiKey();
        if (!apiKey) {
            reject(new Error('Not authenticated'));
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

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

        xhr.open('POST', `${getApiBaseUrl()}/api/v1/upload`);
        xhr.setRequestHeader('Authorization', `Bearer ${apiKey}`);
        xhr.send(formData);
    });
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
