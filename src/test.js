const callButton = document.getElementById('call')
const role = document.getElementById('role')
const callTo = document.getElementById('callTo')
const registerButton = document.getElementById('register')
const streamButton = document.getElementById('streamButton')
const streamVideo = document.getElementById('streamVideo')

const socket = new WebSocket("ws://81.23.153.140:8080/");
const pc = new RTCPeerConnection({
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
    ]
});

pc.addEventListener('icecandidate', event => {
    if (event.candidate) {
        // Отправляем ICE кандидата собеседнику через сигналинг
        sendCallSignal('candidate', JSON.stringify(event.candidate));
    }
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

    iceCandidate(offerFrom)

    // Отправляем ANSWER SDP собеседнику
    sendCallSignal('answer', JSON.stringify(answer), offerFrom); 
}

async function iceCandidate(to) {
    pc.addEventListener('icecandidate', event => {
    if (event.candidate) {
        // Отправляем ICE кандидата собеседнику через сигналинг
        sendCallSignal('candidate', JSON.stringify(event.candidate), to);
    }
    });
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
    createOffer()
    iceCandidate(callTo)
})

registerButton.addEventListener('click', () => {
  Register()
})

streamButton.addEventListener('click', () => {
    navigator.mediaDevices.getDisplayMedia({
    audio: true,
    video: {
      width: 3840,
      height: 2160,
      frameRate: 120
    }
  }).then(stream => {
    // navigator.mediaDevices.getUserMedia({
    //   video: {
    //     width: 640,
    //     height: 480,
    //     frameRate: 30
    //   },
    //   audio: true
    // })
    // .then(stream => {
    stream.getTracks().forEach((track) => {
        if (!stream) return;
        pc.addTrack(track, stream)
    })
  }).catch(e => console.log(e))
})

pc.ontrack = (ev) => {
    if (ev.streams && ev.streams[0]) {
        streamVideo.srcObject = ev.streams[0];
        streamVideo.play
    }
}