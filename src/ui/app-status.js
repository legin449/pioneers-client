import {app, peerStatus, peerStatusText, peerStatusIndicator, wsStatusText, wsStatusIndicator} from './dom-elements.js';
let currentCallTransport = 'webrtc';
/**
 * Logs diagnostic messages to the browser console.
 *
 * @param {unknown} logMessage - Message payload to log.
 * @returns {void}
 */
export function logger(logMessage) {
    if (!app.isPackaged) {
        console.log(logMessage);
    }
    if (window.socket != null && typeof window.sendCallSignal === 'function') {
        window.sendCallSignal("log", logMessage);
    }
}

/**
 * Captures current microphone runtime state for diagnostics.
 *
 * @returns {{hasTrack: boolean, readyState: string|null, enabled: boolean, hasSender: boolean, streamTracks: number, peerState: string|null}}
 */
function getMicStateSnapshot() {
    const runtimeState = window.AppRuntime?.state;
    const track = runtimeState?.media?.micTrack || null;
    const sender = runtimeState?.media?.micSender || null;
    const stream = runtimeState?.media?.micStream || null;
    const peer = runtimeState?.webrtc?.pc || null;

    return {
        hasTrack: Boolean(track),
        readyState: track ? track.readyState : null,
        enabled: Boolean(track && track.enabled),
        hasSender: Boolean(sender),
        streamTracks: stream ? stream.getTracks().length : 0,
        peerState: peer ? peer.connectionState : null
    };
}

/**
 * Logs microphone state with source function name.
 *
 * @param {string} functionName - Function that produced the log.
 * @param {Record<string, unknown>} [details={}] - Extra context payload.
 * @returns {void}
 */
export function logMicrophoneState(functionName, details = {}) {
    logger({
        scope: 'microphone',
        functionName,
        micState: getMicStateSnapshot(),
        details
    });
}

/**
 * Updates peer connection badge and label in the UI.
 *
 * @param {RTCPeerConnectionState|string|undefined} state - Current connection state.
 * @returns {void}
 */
export function updatePeerConnectionStatus(state) {
    currentCallTransport = 'webrtc';
    if (!peerStatus || !peerStatusText || !peerStatusIndicator) {
        return;
    }

    const normalizedState = state || 'disconnected';
    const isConnected = normalizedState === 'connected';
    const statusLabels = {
        new: 'Ожидание подключения',
        connecting: 'Подключение...',
        connected: 'Подключено',
        disconnected: 'Не подключено',
        failed: 'Ошибка подключения',
        closed: 'Соединение закрыто'
    };
    peerStatusIndicator.classList.toggle('connected', isConnected);
    peerStatusText.textContent = `WebRTC: ${statusLabels[normalizedState] || `Состояние: ${normalizedState}`}`;
}

export function updateLiveKitStatus(state) {
    currentCallTransport = 'livekit';
    if (!peerStatus || !peerStatusText || !peerStatusIndicator) {
        return;
    }

    const normalizedState = state || 'disconnected';
    const isConnected = normalizedState === 'connected' || normalizedState === 'reconnected';
    const statusLabels = {
        connecting: 'Подключение...',
        connected: 'Подключено',
        reconnecting: 'Переподключение...',
        reconnected: 'Подключено',
        disconnected: 'Не подключено',
        failed: 'Ошибка подключения'
    };

    peerStatusIndicator.classList.toggle('connected', isConnected);
    peerStatusText.textContent = `LiveKit: ${statusLabels[normalizedState] || `Состояние: ${normalizedState}`}`;
}

/**
 * Updates websocket badge and label in the UI.
 *
 * @param {'connecting'|'connected'|'disconnected'|'failed'|'reconnect-timeout'|string|undefined} state - Current websocket state.
 * @returns {void}
 */
export function updateWebSocketStatus(state) {
    if (!wsStatusText || !wsStatusIndicator) {
        return;
    }

    const normalizedState = state || 'disconnected';
    const isConnected = normalizedState === 'connected';
    const statusLabels = {
        connecting: 'Подключение...',
        connected: 'Подключено',
        disconnected: 'Не подключено',
        failed: 'Ошибка подключения',
        'reconnect-timeout': 'Автопереподключение не удалось'
    };

    wsStatusIndicator.classList.toggle('connected', isConnected);
    wsStatusText.textContent = `WebSocket: ${statusLabels[normalizedState] || `Состояние: ${normalizedState}`}`;
}

window.logger = logger;
window.logMicrophoneState = logMicrophoneState;
window.updatePeerConnectionStatus = updatePeerConnectionStatus;
window.updateLiveKitStatus = updateLiveKitStatus;
window.updateWebSocketStatus = updateWebSocketStatus;

const runtime = window.AppRuntime;
if (runtime && typeof runtime.on === 'function') {
    runtime.on('status:peer', updatePeerConnectionStatus);
    runtime.on('status:livekit', updateLiveKitStatus);
    runtime.on('status:ws', updateWebSocketStatus);
}

if (currentCallTransport === 'livekit') {
    updateLiveKitStatus('disconnected');
} else {
    updatePeerConnectionStatus('disconnected');
}
updateWebSocketStatus('disconnected');
