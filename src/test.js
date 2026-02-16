const callButton = document.getElementById('call')
const role = document.getElementById('role')
const callTo = document.getElementById('callTo')
const registerButton = document.getElementById('register')
const streamButton = document.getElementById('streamButton')
const streamVideo = document.getElementById('streamVideo')
const displayVideo = document.getElementById('displayVideo')
const cameraButton = document.getElementById('camera')
const cameraVideo = document.getElementById('cameraVideo')
const calleeVideo = document.getElementById('calleeVideo')
const endCall = document.getElementById('endCall')

var test
var StreamToShare = new MediaStream()
var Caller
var Callee
var sender
let displayStream
let cameraStream

const socket = new WebSocket("ws://81.23.153.140:8080/");
pc = new RTCPeerConnection({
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

async function getOffer(offer) {
    const value = JSON.parse(offer)
    await pc.setRemoteDescription(
	    new RTCSessionDescription(value),
    );
    // Создаём answer — ответ с нашими параметрами
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    // Отправляем ANSWER SDP собеседнику
    sendCallSignal('answer', JSON.stringify(answer), Callee); 
}

async function iceCandidate() {
    pc.addEventListener('icecandidate', event => {
    if (event.candidate) {
        // Отправляем ICE кандидата собеседнику через сигналинг
        sendCallSignal('candidate', JSON.stringify(event.candidate), Callee);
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
            if (pc.connectionState == "closed") {
                pc = new RTCPeerConnection({
                    iceServers: [
                        { urls: 'stun:stun.l.google.com:19302' }
                    ]
                });
            }
            Callee = jsObject.from
            getOffer(jsObject.data, Callee)
            logger("offer")
            break;
        case "candidate":
            const value = JSON.parse(jsObject.data)
            pc.addIceCandidate(value)
            break;
      }
      logger(jsObject.data);
    });
    iceCandidate()
}

function logger(logMessage) {
    console.log(logMessage);
}

callButton.addEventListener('click', () => {
    if (pc.connectionState == "closed") {
    pc = new RTCPeerConnection({
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' }
        ]
    });
    }
    Callee = callTo.value
    createOffer()
})

registerButton.addEventListener('click', () => {
    Caller = role.value
    Register()
})

streamButton.addEventListener('click', async () => {
    // const devices = await navigator.mediaDevices.enumerateDevices();
    // const device = devices.find(({ label }) => label === 'virtmic');
    //  looking for solution. audio is not working on linux
    // navigator.mediaDevices.getUserMedia({
    //   video: false,
    //   audio: 
    //   {
    //     deviceId: {
    //         exact: device.deviceId
    //     }
    //   }
    // }).then(stream => {
    //     stream.getTracks().forEach((track) => {
    //     pc.addTrack(track, StreamToShare)})
    // })
    navigator.mediaDevices.getDisplayMedia({
    audio: true,
    video: {
      width: 2560,
      height: 1440,
      frameRate: {ideal: 120}
    }
  }).then(displayStream => {
    displayStream.getTracks().forEach((track) => {
        if (!displayStream) return;
        pc.addTrack(track, StreamToShare)
        displayVideo.srcObject = displayStream
        displayVideo.onloadedmetadata = (e) => displayVideo.play()
    })
  }).catch(e => console.log(e))
})

cameraButton.addEventListener('click', () =>{
    navigator.mediaDevices.getUserMedia({
      video: {
        width: 1920,
        height: 1080,
        frameRate: 30,
      },
      audio: {
        echoCancellation: true,
        noiseSuppression: true
      }
    }).then(cameraStream => {
        cameraStream.getTracks().forEach((track) => {
            StreamToShare.addTrack(track)
            if (!cameraStream) return;
            pc.addTrack(track, StreamToShare)
            cameraVideo.srcObject = cameraStream
            cameraVideo.muted = true
            cameraVideo.onloadedmetadata = (e) => displayVideo.play()
        })
    })
    .catch(err => {
    console.error("Error accessing camera: ", err);
    // Handle permission denied or no camera available
    });
})

endCall.addEventListener("click", () =>{
    pc.close()
    emptyStreams()
})

pc.onconnectionstatechange = async (ev) => {
    logger(pc.connectionState)
    if (pc.connectionState == 'disconnected') {
    console.log('Peer connection disconnected.');
    emptyStreams()
    // Perform cleanup tasks here
  }
};

async function emptyStreams(){
    StreamToShare.getTracks().forEach(track => track.stop())
    StreamToShare = new MediaStream()
    displayVideo.srcObject.getTracks().forEach(track => track.stop())
    cameraVideo.srcObject.getTracks().forEach(track => track.stop())
    streamVideo.srcObject.getTracks().forEach(track => track.stop())
    calleeVideo.srcObject.getTracks().forEach(track => track.stop())
    cameraStream = null
    displayStream = null
    displayVideo.srcObject = null
    cameraVideo.srcObject = null
    streamVideo.srcObject = null
    calleeVideo.srcObject = null
}

function changeCodec(){
    const transceiver = pc.getTransceivers().find(t => t.sender.track.kind === 'video');
    const codecs = RTCRtpSender.getCapabilities('video').codecs;
    // Filter for VP9
    const vp9Codecs = codecs.filter(c => c.mimeType === 'video/H264');
    // Set the preference
    if (transceiver.setCodecPreferences) {
    transceiver.setCodecPreferences(vp9Codecs);
    }
}

function changeDegradation(){
    sender = pc.getSenders()[1];
    const params = sender.getParameters();
    params.degradationPreference = "maintain-framerate"
    params.priority = "high"
    // Set the preference
    if (sender.setParameters) {
    sender.setParameters(params)
    }
}

pc.ontrack = (ev) => {
    test = ev.streams
    logger(ev.streams)
    const fmediaStream = new MediaStream()
    const smediaStream = new MediaStream()
    if (ev.streams[0].getTracks()[2] != null){
        fmediaStream.addTrack(ev.streams[0].getTracks()[0])
        fmediaStream.addTrack(ev.streams[0].getTracks()[2])
        calleeVideo.srcObject = fmediaStream;
        calleeVideo.play()
        smediaStream.addTrack(ev.streams[0].getTracks()[1])
        smediaStream.addTrack(ev.streams[0].getTracks()[3])
        streamVideo.srcObject = smediaStream;
        streamVideo.play()
    }else{
        fmediaStream.addTrack(ev.streams[0].getTracks()[0])
        fmediaStream.addTrack(ev.streams[0].getTracks()[1])
        calleeVideo.srcObject = fmediaStream;
        calleeVideo.play()
    }
}

function sortByMimeTypes(codecs, preferredOrder) {
  return codecs.sort((a, b) => {
    const indexA = preferredOrder.indexOf(a.mimeType);
    const indexB = preferredOrder.indexOf(b.mimeType);
    const orderA = indexA >= 0 ? indexA : Number.MAX_VALUE;
    const orderB = indexB >= 0 ? indexB : Number.MAX_VALUE;
    return orderA - orderB;
  });
}

