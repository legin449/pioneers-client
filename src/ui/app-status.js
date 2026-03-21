import {
    peerStatus,
    peerStatusText,
    peerStatusIndicator,
    serverBadge,
    serverBadgeText,
    wsStatusText,
    wsStatusIndicator
} from './dom-elements.js';
import { getApiBaseUrl } from '../config/server-config.js';
import { sendSignalPayload } from '../features/presence/signal-transport.js';
import { t } from './i18n.js';

let isPackagedApp = true;

async function resolveAppMeta() {
    if (
        typeof window === 'undefined' ||
        !window.appBridge ||
        typeof window.appBridge.invoke !== 'function'
    ) {
        return;
    }

    try {
        const meta = await window.appBridge.invoke('app-meta:get');
        isPackagedApp = Boolean(meta && meta.isPackaged);
    } catch (_) {
        // Keep production-safe default when app meta is unavailable.
    }
}
/**
 * Logs diagnostic messages to the browser console.
 *
 * @param {unknown} logMessage - Message payload to log.
 * @returns {void}
 */
export function logger(logMessage) {
    if (!isPackagedApp) {
        console.log(logMessage);
    }
    if (window.AppRuntime?.state?.ws?.socket != null) {
        sendSignalPayload("log", logMessage);
    }
}

/**
 * Captures current microphone runtime state for diagnostics.
 *
 * @returns {{hasTrack: boolean, readyState: string|null, enabled: boolean, streamTracks: number}}
 */
function getMicStateSnapshot() {
    const runtimeState = window.AppRuntime?.state;
    const track = runtimeState?.media?.micTrack || null;
    const stream = runtimeState?.media?.micStream || null;

    return {
        hasTrack: Boolean(track),
        readyState: track ? track.readyState : null,
        enabled: Boolean(track && track.enabled),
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

/**
 * Updates current server URL badge in the UI.
 *
 * @param {string|undefined} serverUrl
 * @returns {void}
 */
export function updateServerBadge(serverUrl) {
    if (!serverBadge || !serverBadgeText) {
        return;
    }

    const normalizedServerUrl = String(serverUrl || getApiBaseUrl() || '').trim();
    serverBadgeText.textContent = normalizedServerUrl;
    serverBadge.title = normalizedServerUrl;
}

window.logger = logger;
window.logMicrophoneState = logMicrophoneState;
window.updateLiveKitStatus = updateLiveKitStatus;
window.updateWebSocketStatus = updateWebSocketStatus;
window.updateServerBadge = updateServerBadge;

const runtime = window.AppRuntime;
if (runtime && typeof runtime.on === 'function') {
    runtime.on('config:server-url', updateServerBadge);
    runtime.on('status:livekit', updateLiveKitStatus);
    runtime.on('status:ws', updateWebSocketStatus);
}

updateServerBadge(getApiBaseUrl());
updateLiveKitStatus('disconnected');
updateWebSocketStatus('disconnected');
void resolveAppMeta();
