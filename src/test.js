const callButton = document.getElementById('call')
const role = document.getElementById('role')
const callTo = document.getElementById('callTo')
const registerButton = document.getElementById('register')

const socket = new WebSocket("ws://192.168.77.54:8080");
const pc = new RTCPeerConnection({
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
    ]
});

async function createOffer() {
    const offer = await pc.createOffer({
	mandatory: {
		OfferToReceiveAudio: true,
		OfferToReceiveVideo: true,
		VoiceActivityDetection: true
        }
    });
    await pc.setLocalDescription(offer);
    sendCallSignal('offer', JSON.stringify(offer), callTo.value);
}

async function Register() {
    sendCallSignal("login", role.value)
}

async function getAnswer(answer) {
    const value = JSON.parse(answer)
    await pc.setRemoteDescription(
        new RTCSessionDescription(value),
    );
}

async function getOffer(offer, offerFrom) {
    const value = JSON.parse(offer)
    await pc.setRemoteDescription(
	    new RTCSessionDescription(value),
    );

    // Создаём answer — ответ с нашими параметрами
    const answer = await pc.createAnswer();

    await pc.setLocalDescription(answer);

    pc.onicecandidate = (event) => {
        event.candidate ? sendCallSignal("candidate", event.candidate, offerFrom) : null;
    };

    // Отправляем ANSWER SDP собеседнику
    sendCallSignal('answer', JSON.stringify(answer), offerFrom); 
}

async function iceCandidate() {
    pc.addEventListener('icecandidate', event => {
    if (event.candidate) {
        // Отправляем ICE кандидата собеседнику через сигналинг
        sendCallSignal('candidate', JSON.stringify(event.candidate));
    }
    });
    const iceCandidate = new RTCIceCandidate(candidate);
    await pc.addIceCandidate(iceCandidate);
}

function sendCallSignal(type, data, to) {
    json = JSON.stringify({
        type: type,
        from: role.value,
        to: to,
        data: data
    });
    socket.send(json);
}

function connectWS() {
    // Connection opened
    socket.addEventListener("open", (event) => {
    });
    // Listen for messages
    socket.addEventListener("message", (event) => {
      console.log("Message from server ", event.data);
      const jsObject = JSON.parse(event.data);
      switch (jsObject.type){
        case "answer":
            getAnswer(jsObject.data)
            logger("answer")
            break;
        case "offer":
            getOffer(jsObject.data, jsObject.from)
            logger("offer")
            break;
        case "candidate":
            const value = JSON.parse(jsObject.data)
            pc.addIceCandidate(value)
            break;
      }
      logger(jsObject.data);
    });
}

function logger(logMessage) {
    console.log(logMessage);
}

callButton.addEventListener('click', () => {
    pc.onicecandidate = (event) => {
        event.candidate ? sendCallSignal("candidate", event.candidate, callTo.value) : null;
    };
    createOffer()
})

registerButton.addEventListener('click', () => {
  Register()
})