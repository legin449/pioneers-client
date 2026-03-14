import {app, peerStatus, peerStatusText, peerStatusIndicator, wsStatusText, wsStatusIndicator} from './dom-elements.js';
import { t } from './i18n.js';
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
 * @returns {{hasTrack: boolean, readyState: string|null, enabled: boolean, hasSender: boolean, streamTracks: number}}
 */
function getMicStateSnapshot() {
    const runtimeState = window.AppRuntime?.state;
    const track = runtimeState?.media?.micTrack || null;
    const sender = runtimeState?.media?.micSender || null;
    const stream = runtimeState?.media?.micStream || null;

    return {
        hasTrack: Boolean(track),
        readyState: track ? track.readyState : null,
        enabled: Boolean(track && track.enabled),
        hasSender: Boolean(sender),
        streamTracks: stream ? stream.getTracks().length : 0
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
 * Updates LiveKit badge and label in the UI.
 *
 * @param {string|undefined} state - Current LiveKit room connection state.
 * @returns {void}
 */
export function updateLiveKitStatus(state) {
    if (!peerStatus || !peerStatusText || !peerStatusIndicator) {
        return;
    }

    const normalizedState = state || 'disconnected';
    const isConnected = normalizedState === 'connected' || normalizedState === 'reconnected';
    const statusLabels = {
        connecting: t('status.connecting'),
        connected: t('status.connected'),
        reconnecting: t('status.reconnecting'),
        reconnected: t('status.connected'),
        disconnected: t('status.disconnected'),
        failed: t('status.failed')
    };

    peerStatusIndicator.classList.toggle('connected', isConnected);
    peerStatusText.textContent = t('status.livekit', {
        status: statusLabels[normalizedState] || `${t('common.state')}: ${normalizedState}`
    });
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
        connecting: t('status.connecting'),
        connected: t('status.connected'),
        disconnected: t('status.disconnected'),
        failed: t('status.failed'),
        'reconnect-timeout': t('status.reconnectTimeout')
    };

    wsStatusIndicator.classList.toggle('connected', isConnected);
    wsStatusText.textContent = t('status.websocket', {
        status: statusLabels[normalizedState] || `${t('common.state')}: ${normalizedState}`
    });
}

window.logger = logger;
window.logMicrophoneState = logMicrophoneState;
window.updateLiveKitStatus = updateLiveKitStatus;
window.updateWebSocketStatus = updateWebSocketStatus;

const runtime = window.AppRuntime;
if (runtime && typeof runtime.on === 'function') {
    runtime.on('status:livekit', updateLiveKitStatus);
    runtime.on('status:ws', updateWebSocketStatus);
}

updateLiveKitStatus('disconnected');
updateWebSocketStatus('disconnected');
