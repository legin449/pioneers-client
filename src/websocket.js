var socket
const WS_RECONNECT_BASE_DELAY_MS = 1000;
const WS_RECONNECT_MAX_DELAY_MS = 10000;
const WS_AUTO_RECONNECT_TIMEOUT_MS = 30000;
const WS_PING_CHECK_INTERVAL_MS = 5000;
const WS_CONNECTING_STALE_TIMEOUT_MS = 10000;
const DEFAULT_WS_URL = "ws://81.23.153.140:8080/ws";
var wsReconnectTimeoutId = null;
var wsReconnectAttempts = 0;
var wsShouldReconnect = false;
var wsReconnectStartedAt = null;
var wsManualReconnectRequired = false;
var wsReconnectButtonBound = false;
var wsPingCheckIntervalId = null;
var wsConnectingSince = null;
var Caller
var Callee
var displaySender
var displayStream
var cameraSender
var cameraStream
var micSender
var micStream
var cameraTrack
var micTrack
var quickMuteSnapshot
var avatarVideoTrack
var avatarCanvas
var avatarCanvasCtx
var avatarRenderHandle

var activeCall = false;
var incomingCallContainer = null;
var incomingCallerName = null;
var acceptCallButton = null;
var rejectCallButton = null;
var pendingOffer = null;

/**
 * Resolves current websocket URL from login settings.
 *
 * @returns {string}
 */
function resolveWsUrl() {
    if (typeof getWsUrl === 'function') {
        try {
            return getWsUrl();
        } catch (error) {
            console.warn('Failed to build WebSocket URL from server URL, fallback to default:', error);
        }
    }
    return DEFAULT_WS_URL;
}

/**
 * Registers current user in signaling backend after WebSocket connection opens.
 *
 * @returns {Promise<void>}
 */
async function Register() {
    sendCallSignal("connect", Caller)
}

/**
 * Sends signaling payload through active WebSocket connection.
 *
 * @param {string} type - Signal type (offer/answer/candidate/connect/reject).
 * @param {unknown} data - Signal data payload.
 * @param {string|undefined} to - Target username.
 * @returns {void}
 */
function sendCallSignal(type, data, to) {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
        console.warn(`Skip signaling "${type}": WebSocket is not connected`);
        return false;
    }

    const json = JSON.stringify({
        type: type,
        from: Caller,
        to: to,
        data: data,
        token: apiKey
    });
    socket.send(json);
    return true;
}

/**
 * Clears pending websocket reconnect timer.
 *
 * @returns {void}
 */
function clearWsReconnectTimer() {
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
function setManualWsReconnectVisibility(visible) {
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
        if (typeof updateWebSocketStatus === 'function') {
            updateWebSocketStatus('reconnect-timeout');
        }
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
 * Creates signaling WebSocket and subscribes to server events.
 *
 * @returns {Promise<void>}
 */
async function connectWS() {
<<<<<<< HEAD
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        return;
    }

    wsShouldReconnect = true;
    clearWsReconnectTimer();
    initManualWsReconnectButton();
    ensureWsPingCheck();
    setManualWsReconnectVisibility(false);
    if (typeof updateWebSocketStatus === 'function') {
        updateWebSocketStatus('connecting');
    }
    const currentSocket = new WebSocket(resolveWsUrl());
    socket = currentSocket;
=======
    socket = new WebSocket("ws://" + url + ":8085/ws");
>>>>>>> 7c15f138f56ef2994f3ce6c4456814560acb6bf0
    initIncomingCallUI();

    currentSocket.addEventListener("open", () => {
        if (socket !== currentSocket) {
            return;
        }

        wsReconnectAttempts = 0;
        wsReconnectStartedAt = null;
        wsManualReconnectRequired = false;
        wsConnectingSince = null;
        wsShouldReconnect = true;
        setManualWsReconnectVisibility(false);
        if (typeof updateWebSocketStatus === 'function') {
            updateWebSocketStatus('connected');
        }
        Register()
        if (typeof handleWebSocketReconnected === 'function') {
            handleWebSocketReconnected();
        }
    });

    currentSocket.addEventListener("message", (event) => {
      if (socket !== currentSocket) {
          return;
      }
      console.log("Message from server ", event.data);
      const jsObject = JSON.parse(event.data);
      switch (jsObject.type){
    case "answer":
        getAnswer(jsObject.data)
        logger("answer")
        break;
    case "offer":
        handleIncomingOffer(jsObject.from, jsObject.data);
        logger("offer получен от: " + jsObject.from);
        break;
    case "candidate":
        if (pc) {
            pc.addIceCandidate(jsObject.data);
        }
        break;
    case "update":
        const value = jsObject.data
        if (value === "onliners"){
            GetOnliners()
        }
        break;
    case "reject":
        logger("Вызов отклонен пользователем " + jsObject.from);
        resetCallSession('ended-by-peer');
        break;
<<<<<<< HEAD
    case "call_ended":
        logger("Звонок завершен пользователем " + jsObject.from);
        resetCallSession('ended-by-peer');
        break;
    case "turn_secret":
        turn_user = jsObject.data.username
        turn_password = jsObject.data.password
        turn_urls = jsObject.data.urls
=======
    case "turn_secret":
        turn_user = jsObject.data.username
        turn_password = jsObject.data.password

>>>>>>> 7c15f138f56ef2994f3ce6c4456814560acb6bf0
}
      logger(jsObject.data);
    });

    currentSocket.addEventListener("error", (event) => {
        if (socket !== currentSocket) {
            return;
        }

        if (typeof updateWebSocketStatus === 'function') {
            updateWebSocketStatus('failed');
        }
        console.error("WebSocket error:", event);
    });

    currentSocket.addEventListener("close", () => {
        if (socket !== currentSocket) {
            return;
        }

        if (typeof updateWebSocketStatus === 'function') {
            updateWebSocketStatus('disconnected');
        }
        socket = null;
        wsConnectingSince = null;
        scheduleWsReconnect();
    });
}
