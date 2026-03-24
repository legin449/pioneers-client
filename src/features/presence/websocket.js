import {wsReconnectButton} from '../../ui/dom-elements.js';
import {getApiKey, getCaller} from '../auth/auth-state.js';
import {handleIncomingCall, initIncomingCallUI} from '../call/incoming.js';
import { leaveLiveKitCall } from '../call/livekit.js';
import {getWsUrl} from '../../config/server-config.js';
import { logger, updateWebSocketStatus } from '../../ui/app-status.js';
import { sendSignalPayload, requestUnreadMessages } from './signal-transport.js';
import { loadChatsList } from '../chat/chat-api.js';

const WS_RECONNECT_BASE_DELAY_MS = 1000;
const WS_RECONNECT_MAX_DELAY_MS = 10000;
const WS_AUTO_RECONNECT_TIMEOUT_MS = 30000;
const WS_PING_CHECK_INTERVAL_MS = 5000;
const WS_HEARTBEAT_TIMEOUT_MS = 15000;
const WS_CONNECTING_STALE_TIMEOUT_MS = 10000;

const wsState = {
    reconnectTimeoutId: null,
    reconnectAttempts: 0,
    shouldReconnect: false,
    reconnectStartedAt: null,
    manualReconnectRequired: false,
    reconnectButtonBound: false,
    pingCheckIntervalId: null,
    connectingSince: null,
    lastHeartbeatAt: null,
    lastPingSentAt: null,
    disconnectedDuringCall: false
};

let socket = null;

function getRuntimeState() {
    return window.AppRuntime?.state || null;
}

function hasActiveLiveKitSession() {
    return Boolean(window.AppRuntime?.state?.livekit?.room);
}

function hasActiveCallRuntime() {
    return Boolean(window.AppRuntime?.state?.call?.activeCall);
}

function hasDisconnectedActiveCall() {
    return hasActiveLiveKitSession() || hasActiveCallRuntime();
}

function refreshOnlineUsers() {
    // Lazy import keeps presence updates from reintroducing a login/websocket cycle.
    return import('./usersPanel.js')
        .then((module) => {
            if (typeof module.GetOnliners === 'function') {
                return module.GetOnliners();
            }

            return undefined;
        })
        .catch(() => undefined);
}

function syncWebSocketRuntime(partial = {}) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.ws) {
        return;
    }

    runtimeState.ws = {
        ...runtimeState.ws,
        ...partial
    };
}

function setSocket(nextSocket) {
    socket = nextSocket || null;
    syncWebSocketRuntime({ socket });
}

function syncWsStateRuntime() {
    syncWebSocketRuntime({
        wsReconnectTimeoutId: wsState.reconnectTimeoutId,
        wsReconnectAttempts: wsState.reconnectAttempts,
        wsShouldReconnect: wsState.shouldReconnect,
        wsReconnectStartedAt: wsState.reconnectStartedAt,
        wsManualReconnectRequired: wsState.manualReconnectRequired,
        wsReconnectButtonBound: wsState.reconnectButtonBound,
        wsPingCheckIntervalId: wsState.pingCheckIntervalId,
        wsConnectingSince: wsState.connectingSince,
        wsLastHeartbeatAt: wsState.lastHeartbeatAt,
        wsLastPingSentAt: wsState.lastPingSentAt,
        wsDisconnectedDuringCall: wsState.disconnectedDuringCall
    });
}

function resetReconnectStateAfterOpen() {
    const recoveredAfterWebSocketBlink = wsState.disconnectedDuringCall;

    wsState.disconnectedDuringCall = false;
    wsState.reconnectAttempts = 0;
    wsState.reconnectStartedAt = null;
    wsState.manualReconnectRequired = false;
    wsState.connectingSince = null;
    wsState.shouldReconnect = true;
    wsState.lastPingSentAt = null;
    syncWsStateRuntime();

    return recoveredAfterWebSocketBlink;
}

function markCallDisconnectedIfNeeded() {
    if (!hasDisconnectedActiveCall()) {
        return;
    }

    wsState.disconnectedDuringCall = true;
    syncWsStateRuntime();
}

function prepareWebSocketConnectAttempt() {
    wsState.shouldReconnect = true;
    syncWsStateRuntime();
    clearWsReconnectTimer();
    initManualWsReconnectButton();
    ensureWsPingCheck();
    setManualWsReconnectVisibility(false);
    publishWebSocketStatus('connecting');
}

function publishWebSocketStatus(state) {
    if (window.AppRuntime && typeof window.AppRuntime.emit === 'function') {
        window.AppRuntime.emit('status:ws', state);
    }
    if (typeof updateWebSocketStatus === 'function') {
        updateWebSocketStatus(state);
    }
}

async function callRefreshAuthToken(options = {}) {
    const refreshAuthToken = getRuntimeState()?.auth?.actions?.refreshAuthToken;
    if (typeof refreshAuthToken !== 'function') {
        return false;
    }

    return refreshAuthToken(options);
}

async function callPerformLogout(options = {}) {
    const performLogout = getRuntimeState()?.auth?.actions?.performLogout;
    if (typeof performLogout !== 'function') {
        return false;
    }

    return performLogout(options);
}

function notifyCallSessionSignalingReconnected(context = {}) {
    return import('../../core/call-session-runtime.js')
        .then((module) => {
            if (typeof module.handleCallSessionSignalingReconnected === 'function') {
                module.handleCallSessionSignalingReconnected(context);
            }
        })
        .catch(() => {});
}

function resetCallSessionRuntime(reason) {
    // Best-effort cleanup for signaling-only failures when no active LiveKit room remains.
    return import('../../core/call-session-runtime.js')
        .then((module) => {
            if (typeof module.resetCallSession === 'function') {
                module.resetCallSession(reason);
            }
        })
        .catch(() => {});
}

async function registerWebSocketSession() {
    try {
        sendCallSignal('connect', getCaller());
    } catch (error) {
        console.error('Failed to register websocket session:', error);
        if (typeof logger === 'function') {
            logger({ scope: 'websocket', action: 'register', error: String(error) });
        }
    }
}

export function sendCallSignal(type, data, to) {
    return sendSignalPayload(type, data, to);
}

function buildWebSocketUrl() {
    return `${getWsUrl()}?token=${getApiKey()}`;
}

async function handlePeerCallTermination(reason, peerUsername) {
    const logMessage = reason === 'rejected-by-peer'
        ? `Вызов отклонен пользователем ${peerUsername}`
        : `Звонок завершен пользователем ${peerUsername}`;

    logger(logMessage);

    if (hasActiveLiveKitSession()) {
        await leaveLiveKitCall(reason);
        return;
    }

    await resetCallSessionRuntime('ended-by-peer');
}

export function clearWsReconnectTimer() {
    if (!wsState.reconnectTimeoutId) {
        return;
    }

    clearTimeout(wsState.reconnectTimeoutId);
    wsState.reconnectTimeoutId = null;
    syncWsStateRuntime();
}

export function setManualWsReconnectVisibility(visible) {
    if (!wsReconnectButton) {
        return;
    }

    wsReconnectButton.hidden = !visible;
}

function initManualWsReconnectButton() {
    if (!wsReconnectButton || wsState.reconnectButtonBound) {
        return;
    }

    wsReconnectButton.addEventListener('click', () => {
        wsState.manualReconnectRequired = false;
        wsState.reconnectStartedAt = null;
        wsState.reconnectAttempts = 0;
        wsState.shouldReconnect = true;
        syncWsStateRuntime();
        setManualWsReconnectVisibility(false);
        connectWS();
    });
    wsState.reconnectButtonBound = true;
    syncWsStateRuntime();
}

function resetWsHeartbeatState() {
    wsState.lastHeartbeatAt = null;
    wsState.lastPingSentAt = null;
    syncWsStateRuntime();
}

function markWsHeartbeatReceived() {
    wsState.lastHeartbeatAt = Date.now();
    syncWsStateRuntime();
}

function sendWsHeartbeat(targetSocket, type, data) {
    if (!targetSocket || targetSocket.readyState !== WebSocket.OPEN) {
        return false;
    }

    const payload = JSON.stringify({
        type,
        from: getCaller(),
        data,
        token: getApiKey()
    });

    try {
        targetSocket.send(payload);
        return true;
    } catch (error) {
        console.warn(`Failed to send websocket ${type}:`, error);
        return false;
    }
}

function runWsPingCheck() {
    if (!wsState.shouldReconnect || !getCaller() || wsState.manualReconnectRequired) {
        return;
    }

    // The interval handles both keepalive pings and stale-connection recovery so we do not
    // depend on browser WebSocket events alone.
    if (!socket) {
        scheduleWsReconnect();
        return;
    }

    if (socket.readyState === WebSocket.OPEN) {
        wsState.connectingSince = null;
        if (!wsState.lastHeartbeatAt) {
            markWsHeartbeatReceived();
        }

        const now = Date.now();
        if (now - wsState.lastHeartbeatAt >= WS_HEARTBEAT_TIMEOUT_MS) {
            logger(`WebSocket heartbeat timeout (${Math.round(WS_HEARTBEAT_TIMEOUT_MS / 1000)}s), reconnecting`);
            try {
                socket.close();
            } catch (error) {
                console.warn('Failed to close heartbeat-timeout websocket connection:', error);
                setSocket(null);
                scheduleWsReconnect();
            }
            return;
        }

        if (!wsState.lastPingSentAt || now - wsState.lastPingSentAt >= WS_PING_CHECK_INTERVAL_MS) {
            if (sendWsHeartbeat(socket, "ping", { ts: now })) {
                wsState.lastPingSentAt = now;
                syncWsStateRuntime();
            }
        }
        return;
    }

    if (socket.readyState === WebSocket.CONNECTING) {
        if (!wsState.connectingSince) {
            wsState.connectingSince = Date.now();
            syncWsStateRuntime();
            return;
        }

        if (Date.now() - wsState.connectingSince >= WS_CONNECTING_STALE_TIMEOUT_MS) {
            logger(`WebSocket stuck in connecting for ${Math.round(WS_CONNECTING_STALE_TIMEOUT_MS / 1000)}s, forcing reconnect`);
            try {
                socket.close();
            } catch (error) {
                console.warn('Failed to close stale websocket connection:', error);
            }
            setSocket(null);
            wsState.connectingSince = null;
            syncWsStateRuntime();
            scheduleWsReconnect();
        }
        return;
    }

    wsState.connectingSince = null;
    syncWsStateRuntime();
    scheduleWsReconnect();
}

function ensureWsPingCheck() {
    if (wsState.pingCheckIntervalId) {
        return;
    }

    wsState.pingCheckIntervalId = setInterval(runWsPingCheck, WS_PING_CHECK_INTERVAL_MS);
    syncWsStateRuntime();
}

function scheduleWsReconnect() {
    if (!wsState.shouldReconnect || !getCaller() || wsState.reconnectTimeoutId || wsState.manualReconnectRequired) {
        return;
    }

    if (!wsState.reconnectStartedAt) {
        wsState.reconnectStartedAt = Date.now();
    }

    const elapsed = Date.now() - wsState.reconnectStartedAt;
    const remaining = WS_AUTO_RECONNECT_TIMEOUT_MS - elapsed;
    if (remaining <= 0) {
        // After the auto-reconnect window expires we stop retrying and hand control to the user.
        wsState.shouldReconnect = false;
        wsState.manualReconnectRequired = true;
        syncWsStateRuntime();
        publishWebSocketStatus('reconnect-timeout');
        setManualWsReconnectVisibility(true);
        logger(`WebSocket reconnect timed out after ${Math.round(WS_AUTO_RECONNECT_TIMEOUT_MS / 1000)}s`);
        return;
    }

    const delay = Math.min(
        WS_RECONNECT_BASE_DELAY_MS * Math.pow(2, wsState.reconnectAttempts),
        WS_RECONNECT_MAX_DELAY_MS,
        remaining
    );
    wsState.reconnectAttempts += 1;
    syncWsStateRuntime();

    logger(`WebSocket disconnected, reconnect in ${Math.round(delay / 1000)}s (attempt ${wsState.reconnectAttempts})`);
    wsState.reconnectTimeoutId = setTimeout(() => {
        wsState.reconnectTimeoutId = null;
        syncWsStateRuntime();
        connectWS();
    }, delay);
    syncWsStateRuntime();
}

function isWebSocketAuthFailure(event) {
    const authCodes = [4001, 4003, 4401, 4403];
    const reason = String(event?.reason || '').toLowerCase();
    const hasAuthReason = reason.includes('auth') || reason.includes('token') || reason.includes('unauthor');
    return authCodes.includes(event?.code) || hasAuthReason;
}

function parseWebSocketMessage(eventData, currentSocket) {
    if (typeof eventData !== 'string') {
        return null;
    }

    try {
        return JSON.parse(eventData);
    } catch (_) {
        if (eventData === 'ping') {
            sendWsHeartbeat(currentSocket, 'pong', { ts: Date.now() });
            return null;
        }

        if (eventData === 'pong' || eventData === 'pingpong') {
            return null;
        }

        console.warn('Unexpected non-JSON websocket message:', eventData);
        return null;
    }
}

async function handleWebSocketAppMessage(message) {
    if (!message || typeof message !== 'object') {
        return;
    }
    switch (message.type) {
    case 'ping':
        sendWsHeartbeat(socket, 'pong', message.data);
        break;
    case 'pong':
    case 'pingpong':
        break;
    case 'call':
        handleIncomingCall(message.from, message.data);
        break;
    case 'update':
        if (message.data === 'onliners') {
            void refreshOnlineUsers();
        }
        break;
    case 'reject':
        await handlePeerCallTermination('rejected-by-peer', message.from);
        break;
    case 'call_ended':
        await handlePeerCallTermination('ended-by-peer', message.from);
        break;
    case 'new_message':
    case 'chat_message':
        await handleIncomingChatMessage(message);
        break;
    case 'chat_history':
        handleChatHistoryResponse(message.data);
        break;
    case 'chat_unread':
        handleUnreadMessagesResponse(message.data);
        break;
    case 'message_edited':
        handleMessageEdited(message.data);
        break;
    case 'message_deleted':
        handleMessageDeleted(message.data);
        break;
    case 'play_sound':
        handlePlaySoundMessage(message);
        break;
    default:
        console.warn('Unknown websocket message type:', message.type);
    }
}

export async function connectWS() {
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        return true;
    }

    if (!getApiKey()) {
        try {
            const refreshed = await callRefreshAuthToken({ silent: true });
            if (!refreshed) {
                return false;
            }
        } catch (error) {
            console.error('Failed to refresh auth token before websocket connect:', error);
            return false;
        }
    }

    if (!getApiKey()) {
        console.warn('Skip websocket connect: auth token is missing');
        return false;
    }

    prepareWebSocketConnectAttempt();
    let currentSocket = null;
    try {
        currentSocket = new WebSocket(buildWebSocketUrl());
    } catch (error) {
        console.error('Failed to create websocket instance:', error);
        publishWebSocketStatus('failed');
        return false;
    }
    setSocket(currentSocket);
    resetWsHeartbeatState();
    initIncomingCallUI();

    currentSocket.addEventListener('open', () => {
        if (socket !== currentSocket) {
            return;
        }

        const shouldRecoverCallAfterWsReconnect = resetReconnectStateAfterOpen();
        markWsHeartbeatReceived();
        setManualWsReconnectVisibility(false);
        publishWebSocketStatus('connected');
        registerWebSocketSession();
        loadUnreadMessagesOnConnect();
        loadChatsList().catch(err => console.error('Failed to load chats:', err));
        void notifyCallSessionSignalingReconnected({
            recoveredAfterWebSocketBlink: shouldRecoverCallAfterWsReconnect
        });
    });

    currentSocket.addEventListener('message', async (event) => {
        if (socket !== currentSocket) {
            return;
        }

        try {
            markWsHeartbeatReceived();
            const message = parseWebSocketMessage(event.data, currentSocket);
            if (!message) {
                return;
            }

            await handleWebSocketAppMessage(message);
        } catch (error) {
            console.error('Unhandled websocket message processing error:', error, event.data);
            if (typeof logger === 'function') {
                logger({ scope: 'websocket', action: 'message-handler', error: String(error) });
            }
        }
    });

    currentSocket.addEventListener('error', (event) => {
        if (socket !== currentSocket) {
            return;
        }

        resetWsHeartbeatState();
        publishWebSocketStatus('failed');
        console.error('WebSocket error:', event);
    });

    currentSocket.addEventListener('close', async (event) => {
        if (socket !== currentSocket) {
            return;
        }

        markCallDisconnectedIfNeeded();

        publishWebSocketStatus('disconnected');
        resetWsHeartbeatState();
        setSocket(null);
        wsState.connectingSince = null;
        syncWsStateRuntime();

        if (isWebSocketAuthFailure(event)) {
            logger('WebSocket closed because of auth error, refreshing token');
            try {
                const refreshed = await callRefreshAuthToken({ silent: true });
                if (refreshed) {
                    connectWS();
                    return;
                }
            } catch (error) {
                console.error('Failed to refresh token after websocket close:', error);
            }

            try {
                await callPerformLogout({ clearStoredSession: false });
            } catch (error) {
                console.error('Failed to perform logout after auth websocket close:', error);
            }
            return;
        }

        scheduleWsReconnect();
    });

    return true;
}

setSocket(null);

async function relayToChatModule(handlerName, payload, errorLabel) {
    try {
        const chatModule = await import('../chat/chat.js');
        if (typeof chatModule[handlerName] === 'function') {
            chatModule[handlerName](payload);
        }
    } catch (error) {
        console.error(errorLabel, error);
    }
}

function handleIncomingChatMessage(message) {
    return relayToChatModule('handleIncomingChatMessage', message, 'Failed to handle incoming chat message:');
}

function handleChatHistoryResponse(data) {
    return relayToChatModule('handleChatHistoryResponse', data, 'Failed to handle chat history response:');
}

function handleUnreadMessagesResponse(data) {
    return relayToChatModule('handleUnreadMessagesResponse', data, 'Failed to handle unread messages response:');
}

function loadUnreadMessagesOnConnect() {
    requestUnreadMessages();
}

export { handleIncomingChatMessage, handleChatHistoryResponse, handleUnreadMessagesResponse };

function handleMessageEdited(data) {
    return relayToChatModule('handleMessageEdited', data, 'Failed to handle message edited:');
}

function handleMessageDeleted(data) {
    return relayToChatModule('handleMessageDeleted', data, 'Failed to handle message deleted:');
}

function handlePlaySoundMessage(message) {
    import('../call/soundpad.js')
        .then((module) => {
            if (typeof module.handlePlaySound === 'function') {
                module.handlePlaySound(message);
            }
        })
        .catch((error) => {
            console.error('Failed to handle play_sound message:', error);
        });
}
