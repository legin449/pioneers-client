import { getApiKey, getCaller } from '../auth/auth-state.js';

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

export function sendChatMessage(to, text) {
    return sendSignalPayload('chat_message', { text }, to);
}

export function requestChatHistory(partner, limit = 100, offset = 0) {
    return sendSignalPayload('chat_history_request', { limit, offset }, partner);
}

export function requestUnreadMessages() {
    return sendSignalPayload('chat_unread_request', null, null);
}
