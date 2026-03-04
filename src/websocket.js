var socket
const WS_URL = "ws://81.23.153.140:8080/ws";
const WS_RECONNECT_BASE_DELAY_MS = 1000;
const WS_RECONNECT_MAX_DELAY_MS = 10000;
var wsReconnectTimeoutId = null;
var wsReconnectAttempts = 0;
var wsShouldReconnect = false;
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
 * Schedules websocket reconnect with exponential backoff.
 *
 * @returns {void}
 */
function scheduleWsReconnect() {
    if (!wsShouldReconnect || !Caller || wsReconnectTimeoutId) {
        return;
    }

    const delay = Math.min(
        WS_RECONNECT_BASE_DELAY_MS * Math.pow(2, wsReconnectAttempts),
        WS_RECONNECT_MAX_DELAY_MS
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
    wsShouldReconnect = true;
    clearWsReconnectTimer();
    if (typeof updateWebSocketStatus === 'function') {
        updateWebSocketStatus('connecting');
    }
    socket = new WebSocket(WS_URL);
    initIncomingCallUI();

    socket.addEventListener("open", () => {
        wsReconnectAttempts = 0;
        if (typeof updateWebSocketStatus === 'function') {
            updateWebSocketStatus('connected');
        }
        Register()
        if (typeof handleWebSocketReconnected === 'function') {
            handleWebSocketReconnected();
        }
    });

    socket.addEventListener("message", (event) => {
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
        emptyStreams()
        break;
}
      logger(jsObject.data);
    });

    socket.addEventListener("error", (event) => {
        if (typeof updateWebSocketStatus === 'function') {
            updateWebSocketStatus('failed');
        }
        console.error("WebSocket error:", event);
    });

    socket.addEventListener("close", () => {
        if (typeof updateWebSocketStatus === 'function') {
            updateWebSocketStatus('disconnected');
        }
        scheduleWsReconnect();
    });
}
