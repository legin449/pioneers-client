import { wsReconnectButton } from '../../ui/dom-elements.js';
import { getApiKey, getCaller } from '../auth/auth-state.js';
import { handleIncomingCall, initIncomingCallUI } from '../call/incoming.js';
import { leaveLiveKitCall } from '../call/livekit.js';
import { getWsUrl } from '../../config/server-config.js';
import { logger, updateWebSocketStatus } from '../../ui/app-status.js';
import { sendSignalPayload, requestUnreadMessages } from './signal-transport.js';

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
    disconnectedDuringCall: false,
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
        ...partial,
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
        wsDisconnectedDuringCall: wsState.disconnectedDuringCall,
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
    // Loaded on demand to keep websocket bootstrap independent from auth module init order.
    const module = await import('../auth/login.js');
    if (typeof module.refreshAuthToken !== 'function') {
        return false;
    }

    return module.refreshAuthToken(options);
}

async function callPerformLogout(options = {}) {
    // Loaded on demand to keep websocket close handling out of the login module's startup path.
    const module = await import('../auth/login.js');
    if (typeof module.performLogout !== 'function') {
        return false;
    }

    return module.performLogout(options);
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

/**
 * Registers current user in signaling backend after WebSocket connection opens.
 *
 * @returns {Promise<void>}
 */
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

/**
 * Sends signaling payload through active WebSocket connection.
 *
 * @param {string} type - App-level signal type (`call`, `reject`, `call_ended`, `connect`, `log`).
 * @param {unknown} data - Signal data payload.
 * @param {string|undefined} to - Target username.
 * @returns {void}
 */
export function sendCallSignal(type, data, to) {
    return sendSignalPayload(type, data, to);
}

function buildWebSocketUrl() {
    return `${getWsUrl()}?token=${getApiKey()}`;
}

async function handlePeerCallTermination(reason, peerUsername) {
    const logMessage =
        reason === 'rejected-by-peer'
            ? `Вызов отклонен пользователем ${peerUsername}`
            : `Звонок завершен пользователем ${peerUsername}`;

    logger(logMessage);

    if (hasActiveLiveKitSession()) {
        await leaveLiveKitCall(reason);
        return;
    }

    await resetCallSessionRuntime('ended-by-peer');
}

/**
 * Clears pending websocket reconnect timer.
 *
 * @returns {void}
 */
export function clearWsReconnectTimer() {
    if (!wsState.reconnectTimeoutId) {
        return;
    }

    clearTimeout(wsState.reconnectTimeoutId);
    wsState.reconnectTimeoutId = null;
    syncWsStateRuntime();
}

/**
 * Shows/hides manual websocket reconnect button.
 *
 * @param {boolean} visible - Whether button should be visible.
 * @returns {void}
 */
export function setManualWsReconnectVisibility(visible) {
    if (!wsReconnectButton) {
        return;
    }

    wsReconnectButton.hidden = !visible;
}

/**
 * Binds manual websocket reconnect click handler once.
 *
 * @returns {void}
 */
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

/**
 * Resets heartbeat timestamps for current websocket session.
 *
 * @returns {void}
 */
function resetWsHeartbeatState() {
    wsState.lastHeartbeatAt = null;
    wsState.lastPingSentAt = null;
    syncWsStateRuntime();
}

/**
 * Marks websocket heartbeat as received.
 *
 * @returns {void}
 */
function markWsHeartbeatReceived() {
    wsState.lastHeartbeatAt = Date.now();
    syncWsStateRuntime();
}

/**
 * Sends heartbeat event to signaling backend.
 *
 * @param {WebSocket} targetSocket - Socket that should send heartbeat.
 * @param {"ping"|"pong"} type - Heartbeat message type.
 * @param {unknown} data - Optional heartbeat payload.
 * @returns {boolean}
 */
function sendWsHeartbeat(targetSocket, type, data) {
    if (!targetSocket || targetSocket.readyState !== WebSocket.OPEN) {
        return false;
    }

    const payload = JSON.stringify({
        type,
        from: getCaller(),
        data,
        token: getApiKey(),
    });

    try {
        targetSocket.send(payload);
        return true;
    } catch (error) {
        console.warn(`Failed to send websocket ${type}:`, error);
        return false;
    }
}

/**
 * Runs periodic websocket heartbeat check and triggers reconnect when socket is unavailable.
 *
 * @returns {void}
 */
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
            logger(
                `WebSocket heartbeat timeout (${Math.round(WS_HEARTBEAT_TIMEOUT_MS / 1000)}s), reconnecting`
            );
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
            if (sendWsHeartbeat(socket, 'ping', { ts: now })) {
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
            logger(
                `WebSocket stuck in connecting for ${Math.round(WS_CONNECTING_STALE_TIMEOUT_MS / 1000)}s, forcing reconnect`
            );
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

/**
 * Starts websocket heartbeat loop once.
 *
 * @returns {void}
 */
function ensureWsPingCheck() {
    if (wsState.pingCheckIntervalId) {
        return;
    }

    wsState.pingCheckIntervalId = setInterval(runWsPingCheck, WS_PING_CHECK_INTERVAL_MS);
    syncWsStateRuntime();
}

/**
 * Schedules websocket reconnect with exponential backoff.
 *
 * @returns {void}
 */
function scheduleWsReconnect() {
    if (
        !wsState.shouldReconnect ||
        !getCaller() ||
        wsState.reconnectTimeoutId ||
        wsState.manualReconnectRequired
    ) {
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
        logger(
            `WebSocket reconnect timed out after ${Math.round(WS_AUTO_RECONNECT_TIMEOUT_MS / 1000)}s`
        );
        return;
    }

    const delay = Math.min(
        WS_RECONNECT_BASE_DELAY_MS * Math.pow(2, wsState.reconnectAttempts),
        WS_RECONNECT_MAX_DELAY_MS,
        remaining
    );
    wsState.reconnectAttempts += 1;
    syncWsStateRuntime();

    logger(
        `WebSocket disconnected, reconnect in ${Math.round(delay / 1000)}s (attempt ${wsState.reconnectAttempts})`
    );
    wsState.reconnectTimeoutId = setTimeout(() => {
        wsState.reconnectTimeoutId = null;
        syncWsStateRuntime();
        connectWS();
    }, delay);
    syncWsStateRuntime();
}

/**
 * Detects websocket close caused by authentication/token problems.
 *
 * @param {CloseEvent} event
 * @returns {boolean}
 */
function isWebSocketAuthFailure(event) {
    const authCodes = [4001, 4003, 4401, 4403];
    const reason = String(event?.reason || '').toLowerCase();
    const hasAuthReason =
        reason.includes('auth') || reason.includes('token') || reason.includes('unauthor');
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

    console.log('Received WebSocket message:', message.type, message);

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
        case 'leave_room':
            await handlePeerCallTermination('ended-by-peer', message.from);
            break;
        case 'system_message':
            handleSystemMessage(message.data);
            break;
        // Group chat handlers
        case 'group_created':
            handleGroupCreated(message.data);
            break;
        case 'group_chats':
            handleGroupChats(message.data);
            break;
        case 'group_chat_message':
            handleGroupChatMessage(message);
            break;
        case 'group_chat_history':
            handleGroupChatHistory(message.data);
            break;
        case 'group_member_added':
            handleGroupMemberAdded(message.data);
            break;
        case 'group_member_removed':
            handleGroupMemberRemoved(message.data);
            break;
        case 'group_members':
            handleGroupMembers(message.data);
            break;
        case 'group_call_started':
            handleGroupCallStarted(message.data);
            break;
        case 'group_call_participant_joined':
            handleGroupCallParticipantJoined(message.data);
            break;
        case 'group_call_participant_left':
            handleGroupCallParticipantLeft(message.data);
            break;
        case 'group_call_ended':
            handleGroupCallEnded(message.data);
            break;
        case 'active_group_calls':
            handleActiveGroupCalls(message.data);
            break;
        case 'error':
            console.error('Server error:', message.data);
            break;
        default:
            console.warn('Unknown websocket message type:', message.type);
    }
}

/**
 * Creates signaling WebSocket and subscribes to server events.
 *
 * @returns {Promise<void>}
 */
export async function connectWS() {
    if (
        socket &&
        (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
    ) {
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
        void notifyCallSessionSignalingReconnected({
            recoveredAfterWebSocketBlink: shouldRecoverCallAfterWsReconnect,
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

/**
 * Handles incoming chat message from server.
 *
 * @param {Object} message - WebSocket message with chat data.
 * @returns {Promise<void>}
 */
async function handleIncomingChatMessage(message) {
    try {
        const chatModule = await import('../chat/chat.js');
        if (typeof chatModule.handleIncomingChatMessage === 'function') {
            chatModule.handleIncomingChatMessage(message);
        }
    } catch (error) {
        console.error('Failed to handle incoming chat message:', error);
    }
}

/**
 * Handles chat history response from server.
 *
 * @param {Object} data - Chat history data.
 * @returns {void}
 */
function handleChatHistoryResponse(data) {
    import('../chat/chat.js')
        .then((chatModule) => {
            if (typeof chatModule.handleChatHistoryResponse === 'function') {
                chatModule.handleChatHistoryResponse(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle chat history response:', error);
        });
}

/**
 * Handles unread messages response from server.
 *
 * @param {Object} data - Unread messages data.
 * @returns {void}
 */
function handleUnreadMessagesResponse(data) {
    import('../chat/chat.js')
        .then((chatModule) => {
            if (typeof chatModule.handleUnreadMessagesResponse === 'function') {
                chatModule.handleUnreadMessagesResponse(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle unread messages response:', error);
        });
}

/**
 * Loads unread messages after WebSocket connection is established.
 *
 * @returns {void}
 */
function loadUnreadMessagesOnConnect() {
    requestUnreadMessages();
    // Also request active group calls to sync participants
    requestActiveGroupCalls();
}

/**
 * Requests active group calls from server.
 */
function requestActiveGroupCalls() {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.getActiveGroupCalls === 'function') {
                // Request sync of active group calls from server
                sendSignalPayload('get_active_group_calls', {}, null);
            }
        })
        .catch((error) => {
            console.error('Failed to request active group calls:', error);
        });
}

export { handleIncomingChatMessage, handleChatHistoryResponse, handleUnreadMessagesResponse };

function handleMessageEdited(data) {
    import('../chat/chat.js')
        .then((chatModule) => {
            if (typeof chatModule.handleMessageEdited === 'function') {
                chatModule.handleMessageEdited(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle message edited:', error);
        });
}

function handleMessageDeleted(data) {
    import('../chat/chat.js')
        .then((chatModule) => {
            if (typeof chatModule.handleMessageDeleted === 'function') {
                chatModule.handleMessageDeleted(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle message deleted:', error);
        });
}

function handleSystemMessage(data) {
    import('../chat/chat.js')
        .then((chatModule) => {
            if (typeof chatModule.handleSystemMessage === 'function') {
                chatModule.handleSystemMessage(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle system message:', error);
        });
}

// Group chat handlers

/**
 * Handles group_created message from server.
 * @param {Object} data - Group chat data
 */
function handleGroupCreated(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupCreated === 'function') {
                groupChatModule.handleGroupCreated(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group created:', error);
        });
}

/**
 * Handles group_chats message from server.
 * @param {Array} data - Array of group chats
 */
function handleGroupChats(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupChats === 'function') {
                groupChatModule.handleGroupChats(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group chats:', error);
        });
}

/**
 * Handles group_chat_message from server.
 * @param {Object} message - Message data
 */
function handleGroupChatMessage(message) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupChatMessage === 'function') {
                groupChatModule.handleGroupChatMessage(message);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group chat message:', error);
        });
}

/**
 * Handles group_chat_history from server.
 * @param {Object} data - History data
 */
function handleGroupChatHistory(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupChatHistory === 'function') {
                groupChatModule.handleGroupChatHistory(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group chat history:', error);
        });
}

/**
 * Handles group_member_added from server.
 * @param {Object} data - Event data
 */
function handleGroupMemberAdded(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupMemberAdded === 'function') {
                groupChatModule.handleGroupMemberAdded(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group member added:', error);
        });
}

/**
 * Handles group_member_removed from server.
 * @param {Object} data - Event data
 */
function handleGroupMemberRemoved(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupMemberRemoved === 'function') {
                groupChatModule.handleGroupMemberRemoved(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group member removed:', error);
        });
}

/**
 * Handles group_members from server.
 * @param {Array} data - Members data
 */
function handleGroupMembers(data) {
    // This is handled internally in group-chat module when requested
    console.log('Group members received:', data);
}

/**
 * Handles group_call_started from server.
 * @param {Object} data - Call data
 */
function handleGroupCallStarted(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupCallStarted === 'function') {
                groupChatModule.handleGroupCallStarted(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group call started:', error);
        });
}

/**
 * Handles group_call_participant_joined from server.
 * @param {Object} data - Participant data
 */
function handleGroupCallParticipantJoined(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupCallParticipantJoined === 'function') {
                groupChatModule.handleGroupCallParticipantJoined(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group call participant joined:', error);
        });
}

/**
 * Handles group_call_participant_left from server.
 * @param {Object} data - Participant data
 */
function handleGroupCallParticipantLeft(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupCallParticipantLeft === 'function') {
                groupChatModule.handleGroupCallParticipantLeft(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group call participant left:', error);
        });
}

/**
 * Handles group_call_ended from server.
 * @param {Object} data - Call ended data
 */
function handleGroupCallEnded(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleGroupCallEnded === 'function') {
                groupChatModule.handleGroupCallEnded(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle group call ended:', error);
        });
}

/**
 * Requests group chats on connect.
 */
export function requestGroupChatsOnConnect() {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.getGroupChats === 'function') {
                groupChatModule.getGroupChats();
            }
        })
        .catch((error) => {
            console.error('Failed to request group chats:', error);
        });
}

/**
 * Handles active_group_calls from server.
 * @param {Object} data - Active group calls data
 */
function handleActiveGroupCalls(data) {
    import('../group-chat/group-chat.js')
        .then((groupChatModule) => {
            if (typeof groupChatModule.handleActiveGroupCalls === 'function') {
                groupChatModule.handleActiveGroupCalls(data);
            }
        })
        .catch((error) => {
            console.error('Failed to handle active group calls:', error);
        });
}
