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

export function sendChatMessage(to, text, fileId = null) {
    const data = { text };
    if (fileId !== null) {
        data.fileId = fileId;
    }
    return sendSignalPayload('chat_message', data, to);
}

export function requestChatHistory(partner, limit = 100, offset = 0) {
    return sendSignalPayload('chat_history_request', { limit, offset }, partner);
}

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

    console.log('Uploading file:', file.name, 'with token length:', apiKey.length);

    const response = await fetch(`${getApiBaseUrl()}/api/v1/upload`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`
        },
        body: formData
    });

    console.log('Upload response status:', response.status);

    if (!response.ok) {
        const errorText = await response.text();
        console.error('Upload failed:', errorText);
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
