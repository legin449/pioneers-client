import {wsReconnectButton} from './ui/dom-elements.js';
import {Caller, Callee, apiKey, setCallee} from './auth-state.js';
import {handleIncomingCall, initIncomingCallUI} from './incoming.js';
import {getWsUrl} from './config/server-config.js';
import { logger, updateWebSocketStatus } from './ui/app-status.js';
import { setRemoteCameraEnabled } from './media/avatar.js';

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
    return Boolean(window.AppRuntime?.state?.livekit?.room || window.livekitRoom);
}

function hasActiveCallRuntime() {
    return Boolean(window.AppRuntime?.state?.call?.activeCall || window.activeCall);
}

function callLiveKitApi(methodName, ...args) {
    if (typeof window !== 'undefined' && typeof window[methodName] === 'function') {
        return window[methodName](...args);
    }

    return undefined;
}

function callCallSessionApi(methodName, ...args) {
    if (typeof window !== 'undefined' && typeof window[methodName] === 'function') {
        return window[methodName](...args);
    }

    return undefined;
}

function refreshOnlineUsers() {
    if (typeof window !== 'undefined' && typeof window.GetOnliners === 'function') {
        return window.GetOnliners();
    }

    return undefined;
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

    if (typeof window !== 'undefined') {
        window.socket = socket;
    }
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

function getRefreshAuthToken() {
    return typeof window !== 'undefined' && typeof window.refreshAuthToken === 'function'
        ? window.refreshAuthToken
        : null;
}

function getPerformLogout() {
    return typeof window !== 'undefined' && typeof window.performLogout === 'function'
        ? window.performLogout
        : null;
}

function publishWebSocketStatus(state) {
    if (window.AppRuntime && typeof window.AppRuntime.emit === 'function') {
        window.AppRuntime.emit('status:ws', state);
    }
    if (typeof updateWebSocketStatus === 'function') {
        updateWebSocketStatus(state);
    }
}

/**
 * Registers current user in signaling backend after WebSocket connection opens.
 *
 * @returns {Promise<void>}
 */
async function Register() {
    try {
        sendCallSignal("connect", Caller);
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
 * @param {string} type - App-level signal type (`call`, `reject`, `call_ended`, `media_state`, `connect`).
 * @param {unknown} data - Signal data payload.
 * @param {string|undefined} to - Target username.
 * @returns {void}
 */
export function sendCallSignal(type, data, to) {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
        console.warn(`Skip signaling "${type}": WebSocket is not connected`);
        return false;
    }

    try {
        const json = JSON.stringify({
            type: type,
            from: Caller,
            to: to,
            data: data,
            token: apiKey
        });
        socket.send(json);
        return true;
    } catch (error) {
        console.error(`Failed to send signaling "${type}":`, error);
        return false;
    }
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
        from: Caller,
        data,
        token: apiKey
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
    if (!wsState.shouldReconnect || !Caller || wsState.manualReconnectRequired) {
        return;
    }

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
    if (!wsState.shouldReconnect || !Caller || wsState.reconnectTimeoutId || wsState.manualReconnectRequired) {
        return;
    }

    if (!wsState.reconnectStartedAt) {
        wsState.reconnectStartedAt = Date.now();
    }

    const elapsed = Date.now() - wsState.reconnectStartedAt;
    const remaining = WS_AUTO_RECONNECT_TIMEOUT_MS - elapsed;
    if (remaining <= 0) {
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

/**
 * Detects websocket close caused by authentication/token problems.
 *
 * @param {CloseEvent} event
 * @returns {boolean}
 */
function isWebSocketAuthFailure(event) {
    const authCodes = [4001, 4003, 4401, 4403];
    const reason = String(event?.reason || '').toLowerCase();
    const hasAuthReason = reason.includes('auth') || reason.includes('token') || reason.includes('unauthor');
    return authCodes.includes(event?.code) || hasAuthReason;
}

/**
 * Creates signaling WebSocket and subscribes to server events.
 *
 * @returns {Promise<void>}
 */
export async function connectWS() {
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        return true;
    }

    const refreshAuthToken = getRefreshAuthToken();
    if (!apiKey && refreshAuthToken) {
        try {
            const refreshed = await refreshAuthToken({ silent: true });
            if (!refreshed) {
                return false;
            }
        } catch (error) {
            console.error('Failed to refresh auth token before websocket connect:', error);
            return false;
        }
    }

    if (!apiKey) {
        console.warn('Skip websocket connect: auth token is missing');
        return false;
    }

    wsState.shouldReconnect = true;
    syncWsStateRuntime();
    clearWsReconnectTimer();
    initManualWsReconnectButton();
    ensureWsPingCheck();
    setManualWsReconnectVisibility(false);
    publishWebSocketStatus('connecting');
    let currentSocket = null;
    try {
        currentSocket = new WebSocket(getWsUrl() + "?token=" + apiKey);
    } catch (error) {
        console.error('Failed to create websocket instance:', error);
        publishWebSocketStatus('failed');
        return false;
    }
    setSocket(currentSocket);
    resetWsHeartbeatState();
    initIncomingCallUI();

    currentSocket.addEventListener("open", () => {
        if (socket !== currentSocket) {
            return;
        }

        const shouldRecoverWebRtcAfterWsReconnect = wsState.disconnectedDuringCall;
        wsState.disconnectedDuringCall = false;
        wsState.reconnectAttempts = 0;
        wsState.reconnectStartedAt = null;
        wsState.manualReconnectRequired = false;
        wsState.connectingSince = null;
        wsState.shouldReconnect = true;
        markWsHeartbeatReceived();
        wsState.lastPingSentAt = null;
        syncWsStateRuntime();
        setManualWsReconnectVisibility(false);
        publishWebSocketStatus('connected');
        Register();
        callCallSessionApi('handleCallSessionSignalingReconnected', {
            recoveredAfterWebSocketBlink: shouldRecoverWebRtcAfterWsReconnect
        });
    });

    currentSocket.addEventListener("message", async (event) => {
      if (socket !== currentSocket) {
          return;
      }
      try {
          console.log("Message from server ", event.data);
          markWsHeartbeatReceived();
          let jsObject = null;
          if (typeof event.data === 'string') {
              try {
                  jsObject = JSON.parse(event.data);
              } catch (error) {
                  if (event.data === 'ping') {
                      sendWsHeartbeat(currentSocket, "pong", { ts: Date.now() });
                      return;
                  }
                  if (event.data === 'pong' || event.data === 'pingpong') {
                      return;
                  }
                  console.warn('Unexpected non-JSON websocket message:', event.data);
                  return;
              }
          }
          if (!jsObject || typeof jsObject !== 'object') {
              return;
          }
          switch (jsObject.type) {
          case "ping":
              sendWsHeartbeat(currentSocket, "pong", jsObject.data);
              break;
          case "pong":
          case "pingpong":
              break;
          case "call":
              handleIncomingCall(jsObject.from, jsObject.data);
              break;
          case "update":
              if (jsObject.data === "onliners") {
                  refreshOnlineUsers();
              }
              break;
          case "reject":
              logger("Вызов отклонен пользователем " + jsObject.from);
              if (hasActiveLiveKitSession()) {
                  await callLiveKitApi('leaveLiveKitCall', 'rejected-by-peer');
              } else {
                  callCallSessionApi('resetCallSession', 'ended-by-peer');
              }
              break;
          case "call_ended":
              logger("Звонок завершен пользователем " + jsObject.from);
              if (hasActiveLiveKitSession()) {
                  await callLiveKitApi('leaveLiveKitCall', 'ended-by-peer');
              } else {
                  callCallSessionApi('resetCallSession', 'ended-by-peer');
              }
              break;
         case "media_state":
             if (jsObject.from && !Callee) {
                  setCallee(jsObject.from);
             }
              if (jsObject.data) {
                  setRemoteCameraEnabled(Boolean(jsObject.data.cameraEnabled));
              }
              break;
         case "offer":
         case "answer":
         case "candidate":
         case "turn_secret":
              logger({
                  scope: 'websocket',
                  action: 'ignore-deprecated-signal',
                  type: jsObject.type
              });
              break;
          default:
              console.warn('Unknown websocket message type:', jsObject.type);
          }
      } catch (error) {
          console.error('Unhandled websocket message processing error:', error, event.data);
          if (typeof logger === 'function') {
              logger({ scope: 'websocket', action: 'message-handler', error: String(error) });
          }
      }
    });

    currentSocket.addEventListener("error", (event) => {
        if (socket !== currentSocket) {
            return;
        }

        resetWsHeartbeatState();
        publishWebSocketStatus('failed');
        console.error("WebSocket error:", event);
    });

    currentSocket.addEventListener("close", async (event) => {
        if (socket !== currentSocket) {
            return;
        }

        if (hasActiveLiveKitSession() || hasActiveCallRuntime()) {
            wsState.disconnectedDuringCall = true;
            syncWsStateRuntime();
        }

        publishWebSocketStatus('disconnected');
        resetWsHeartbeatState();
        setSocket(null);
        wsState.connectingSince = null;
        syncWsStateRuntime();

        const refreshAuthToken = getRefreshAuthToken();
        if (isWebSocketAuthFailure(event) && refreshAuthToken) {
            logger('WebSocket closed because of auth error, refreshing token');
            try {
                const refreshed = await refreshAuthToken({ silent: true });
                if (refreshed) {
                    connectWS();
                    return;
                }
            } catch (error) {
                console.error('Failed to refresh token after websocket close:', error);
            }

            const performLogout = getPerformLogout();
            if (performLogout) {
                try {
                    await performLogout({ clearStoredSession: false });
                } catch (error) {
                    console.error('Failed to perform logout after auth websocket close:', error);
                }
            }
            return;
        }

        scheduleWsReconnect();
    });

    return true;
}

if (typeof window !== 'undefined') {
    window.sendCallSignal = sendCallSignal;
    setSocket(window.socket || null);
}
