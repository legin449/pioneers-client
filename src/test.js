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
const fullscreenButton = document.getElementById('fullscreen')
const leftPanel = document.getElementById('left-panel')
const messenger = document.getElementById('messenger')

var test
var StreamToShare = new MediaStream()
var Caller
var Callee
var sender
let displayStream
let cameraStream

displayVideo.addEventListener("click", () =>{
    displayVideo.requestFullscreen()
})

async function Register() {
    sendCallSignal("login", role.value)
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
    //  looking for solution. audio is not working on linux
    // const devices = await navigator.mediaDevices.enumerateDevices();
    // const device = devices.find(({ label }) => label === 'virtmic');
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
        displayVideo.hidden = false
        // displayVideo.onloadedmetadata = (e) => displayVideo.play()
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
            cameraVideo.hidden = false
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
    cameraStream = null
    displayStream = null
    displayVideo.srcObject = null
    cameraVideo.srcObject = null
    streamVideo.srcObject = null
    calleeVideo.srcObject = null
    displayVideo.hidden = true
    streamVideo.hidden = true
    cameraVideo.hidden = true
    calleeVideo.hidden = true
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

fullscreenButton.addEventListener("click", () =>{
    if (leftPanel.hidden){
        leftPanel.hidden = false
        messenger.hidden = false
    }else{
        messenger.hidden = true
        leftPanel.hidden = true
    }
})