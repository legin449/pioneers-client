import { Track } from 'livekit-client';
import {resetCallSession, handleWebSocketReconnected, pc, turn_config, setTurnConfig, videoManager} from './webrtc.js';
import {wsReconnectButton} from './ui/dom-elements.js';
import {Caller, Callee, apiKey, setCallee} from './auth-state.js';
import {initIncomingCallUI} from './incoming.js';
import {GetOnliners} from './usersPanel.js';
import {getWsUrl} from './config/server-config.js';
import { leaveLiveKitCall, hasActiveLiveKitCall } from './livekit.js';
import { handleIncomingCall } from './incoming.js';
import { logger, updateWebSocketStatus } from './ui/app-status.js';
import { setRemoteCameraEnabled } from './media/avatar.js';
const WS_RECONNECT_BASE_DELAY_MS = 1000;
const WS_RECONNECT_MAX_DELAY_MS = 10000;
const WS_AUTO_RECONNECT_TIMEOUT_MS = 30000;
const WS_PING_CHECK_INTERVAL_MS = 5000;
const WS_HEARTBEAT_TIMEOUT_MS = 15000;
const WS_CONNECTING_STALE_TIMEOUT_MS = 10000;
if (typeof wsReconnectTimeoutId === 'undefined') wsReconnectTimeoutId = null;
if (typeof wsReconnectAttempts === 'undefined') wsReconnectAttempts = 0;
if (typeof wsShouldReconnect === 'undefined') wsShouldReconnect = false;
if (typeof wsReconnectStartedAt === 'undefined') wsReconnectStartedAt = null;
if (typeof wsManualReconnectRequired === 'undefined') wsManualReconnectRequired = false;
if (typeof wsReconnectButtonBound === 'undefined') wsReconnectButtonBound = false;
if (typeof wsPingCheckIntervalId === 'undefined') wsPingCheckIntervalId = null;
if (typeof wsConnectingSince === 'undefined') wsConnectingSince = null;
if (typeof wsLastHeartbeatAt === 'undefined') wsLastHeartbeatAt = null;
if (typeof wsLastPingSentAt === 'undefined') wsLastPingSentAt = null;
if (typeof wsDisconnectedDuringCall === 'undefined') wsDisconnectedDuringCall = false;
if (typeof activeCall === 'undefined') activeCall = false;
if (typeof incomingCallContainer === 'undefined') incomingCallContainer = null;
if (typeof incomingCallerName === 'undefined') incomingCallerName = null;
if (typeof acceptCallButton === 'undefined') acceptCallButton = null;
if (typeof rejectCallButton === 'undefined') rejectCallButton = null;
if (typeof pendingOffer === 'undefined') pendingOffer = null;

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
 * @param {string} type - Signal type (offer/answer/candidate/connect/reject).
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
    if (!wsReconnectTimeoutId) {
        return;
    }

    clearTimeout(wsReconnectTimeoutId);
    wsReconnectTimeoutId = null;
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
    if (!wsReconnectButton || wsReconnectButtonBound) {
        return;
    }

    wsReconnectButton.addEventListener('click', () => {
        wsManualReconnectRequired = false;
        wsReconnectStartedAt = null;
        wsReconnectAttempts = 0;
        wsShouldReconnect = true;
        setManualWsReconnectVisibility(false);
        connectWS();
    });
    wsReconnectButtonBound = true;
}

/**
 * Resets heartbeat timestamps for current websocket session.
 *
 * @returns {void}
 */
function resetWsHeartbeatState() {
    wsLastHeartbeatAt = null;
    wsLastPingSentAt = null;
}

/**
 * Marks websocket heartbeat as received.
 *
 * @returns {void}
 */
function markWsHeartbeatReceived() {
    wsLastHeartbeatAt = Date.now();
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
    if (!wsShouldReconnect || !Caller || wsManualReconnectRequired) {
        return;
    }

    if (!socket) {
        scheduleWsReconnect();
        return;
    }

    if (socket.readyState === WebSocket.OPEN) {
        wsConnectingSince = null;
        if (!wsLastHeartbeatAt) {
            markWsHeartbeatReceived();
        }

        const now = Date.now();
        if (now - wsLastHeartbeatAt >= WS_HEARTBEAT_TIMEOUT_MS) {
            logger(`WebSocket heartbeat timeout (${Math.round(WS_HEARTBEAT_TIMEOUT_MS / 1000)}s), reconnecting`);
            try {
                socket.close();
            } catch (error) {
                console.warn('Failed to close heartbeat-timeout websocket connection:', error);
                socket = null;
                scheduleWsReconnect();
            }
            return;
        }

        if (!wsLastPingSentAt || now - wsLastPingSentAt >= WS_PING_CHECK_INTERVAL_MS) {
            if (sendWsHeartbeat(socket, "ping", { ts: now })) {
                wsLastPingSentAt = now;
            }
        }
        return;
    }

    if (socket.readyState === WebSocket.CONNECTING) {
        if (!wsConnectingSince) {
            wsConnectingSince = Date.now();
            return;
        }

        if (Date.now() - wsConnectingSince >= WS_CONNECTING_STALE_TIMEOUT_MS) {
            logger(`WebSocket stuck in connecting for ${Math.round(WS_CONNECTING_STALE_TIMEOUT_MS / 1000)}s, forcing reconnect`);
            try {
                socket.close();
            } catch (error) {
                console.warn('Failed to close stale websocket connection:', error);
            }
            socket = null;
            wsConnectingSince = null;
            scheduleWsReconnect();
        }
        return;
    }

    wsConnectingSince = null;
    scheduleWsReconnect();
}

/**
 * Starts websocket heartbeat loop once.
 *
 * @returns {void}
 */
function ensureWsPingCheck() {
    if (wsPingCheckIntervalId) {
        return;
    }

    wsPingCheckIntervalId = setInterval(runWsPingCheck, WS_PING_CHECK_INTERVAL_MS);
}

/**
 * Schedules websocket reconnect with exponential backoff.
 *
 * @returns {void}
 */
function scheduleWsReconnect() {
    if (!wsShouldReconnect || !Caller || wsReconnectTimeoutId || wsManualReconnectRequired) {
        return;
    }

    if (!wsReconnectStartedAt) {
        wsReconnectStartedAt = Date.now();
    }

    const elapsed = Date.now() - wsReconnectStartedAt;
    const remaining = WS_AUTO_RECONNECT_TIMEOUT_MS - elapsed;
    if (remaining <= 0) {
        wsShouldReconnect = false;
        wsManualReconnectRequired = true;
        publishWebSocketStatus('reconnect-timeout');
        setManualWsReconnectVisibility(true);
        logger(`WebSocket reconnect timed out after ${Math.round(WS_AUTO_RECONNECT_TIMEOUT_MS / 1000)}s`);
        return;
    }

    const delay = Math.min(
        WS_RECONNECT_BASE_DELAY_MS * Math.pow(2, wsReconnectAttempts),
        WS_RECONNECT_MAX_DELAY_MS,
        remaining
    );
    wsReconnectAttempts += 1;

    logger(`WebSocket disconnected, reconnect in ${Math.round(delay / 1000)}s (attempt ${wsReconnectAttempts})`);
    wsReconnectTimeoutId = setTimeout(() => {
        wsReconnectTimeoutId = null;
        connectWS();
    }, delay);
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

    if (!apiKey && typeof refreshAuthToken === 'function') {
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

    wsShouldReconnect = true;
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
    socket = currentSocket;
    resetWsHeartbeatState();
    initIncomingCallUI();

    currentSocket.addEventListener("open", () => {
        if (socket !== currentSocket) {
            return;
        }

        const shouldRecoverWebRtcAfterWsReconnect = wsDisconnectedDuringCall;
        wsDisconnectedDuringCall = false;
        wsReconnectAttempts = 0;
        wsReconnectStartedAt = null;
        wsManualReconnectRequired = false;
        wsConnectingSince = null;
        wsShouldReconnect = true;
        markWsHeartbeatReceived();
        wsLastPingSentAt = null;
        setManualWsReconnectVisibility(false);
        publishWebSocketStatus('connected');
        Register();
        if (typeof handleWebSocketReconnected === 'function') {
            handleWebSocketReconnected({
                recoveredAfterWebSocketBlink: shouldRecoverWebRtcAfterWsReconnect
            });
        }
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
          case "answer":
              await getAnswer(jsObject.data);
              logger("answer");
              break;
          case "call":
              handleIncomingCall(jsObject.from, jsObject.data);
              break;
          case "candidate":
              if (pc && jsObject.data) {
                  try {
                      await pc.addIceCandidate(jsObject.data);
                  } catch (error) {
                      console.error('Failed to add remote ICE candidate:', error);
                      if (typeof logger === 'function') {
                          logger({ scope: 'webrtc', action: 'addIceCandidate', error: String(error) });
                      }
                  }
              }
              break;
          case "update":
              if (jsObject.data === "onliners") {
                  GetOnliners();
              }
              break;
          case "reject":
              logger("Вызов отклонен пользователем " + jsObject.from);
              if (hasActiveLiveKitCall()) {
                  await leaveLiveKitCall('rejected-by-peer');
              } else {
                  resetCallSession('ended-by-peer');
              }
              break;
          case "call_ended":
              logger("Звонок завершен пользователем " + jsObject.from);
              if (hasActiveLiveKitCall()) {
                  await leaveLiveKitCall('ended-by-peer');
              } else {
                  resetCallSession('ended-by-peer');
              }
              break;
         case "media_state":
             if (jsObject.from && !Callee) {
                  setCallee(jsObject.from);
             }
              if (jsObject.data && typeof setRemoteCameraEnabled === 'function') {
                  setRemoteCameraEnabled(Boolean(jsObject.data.cameraEnabled));
              }
              break;
         case "turn_secret":
             if (jsObject.data && jsObject.data.urls) {
                  setTurnConfig({
                     iceServers: [
                         {
                             urls: jsObject.data.urls,
                             username: jsObject.data.username,
                             credential: jsObject.data.password
                         }
                     ]
                  });
                 logger(turn_config);
             } else {
                 console.warn('Received invalid turn_secret payload:', jsObject.data);
              }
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

        if (pc && pc.connectionState !== 'closed') {
            wsDisconnectedDuringCall = true;
        }

        publishWebSocketStatus('disconnected');
        resetWsHeartbeatState();
        socket = null;
        wsConnectingSince = null;

        if (isWebSocketAuthFailure(event) && typeof refreshAuthToken === 'function') {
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

            if (typeof performLogout === 'function') {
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
