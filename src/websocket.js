var socket
var test
var StreamToShare = new MediaStream()
var Caller
var Callee
var sender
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

var incomingCallData = null;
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
    json = JSON.stringify({
        type: type,
        from: Caller,
        to: to,
        data: data,
        token: apiKey
    });
    socket.send(json);
}

/**
 * Creates signaling WebSocket and subscribes to server events.
 *
 * @returns {Promise<void>}
 */
async function connectWS() {
    socket = new WebSocket("ws://81.23.153.140:8080/ws");
    initIncomingCallUI();

    socket.addEventListener("open", () => {
        Register()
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
        value = jsObject.data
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
}
