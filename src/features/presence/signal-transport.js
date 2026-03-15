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
