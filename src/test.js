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

async function starttest(){
    displayVideo.srcObject = await getLoopbackAudioMediaStream()
    displayVideo.play
}

async function getLoopbackAudioMediaStream() {
    // Tell the main process to enable system audio loopback.
    // This will override the default `getDisplayMedia` behavior.
    await window.electronAPI.enableLoopbackAudio();

    // Get a MediaStream with system audio loopback.
    // `getDisplayMedia` will fail if you don't request `video: true`.
    const stream = await navigator.mediaDevices.getDisplayMedia({ 
      video: true,
      audio: true,
    });
    
    // Remove video tracks that we don't need.
    // Note: You may find bugs if you don't remove video tracks.
    const videoTracks = stream.getVideoTracks();

    videoTracks.forEach(track => {
        track.stop();
        stream.removeTrack(track);
    });

    // Tell the main process to disable system audio loopback.
    // This will restore full `getDisplayMedia` functionality.
    // Do this if you need to use `getDisplayMedia` for other
    // purposes elsewhere in your app.
    await window.electronAPI.disableLoopbackAudio();
    
    // Boom! You've got a MediaStream with system audio loopback.
    // Use it with an audio element or Web Audio API.
    return stream;
}

var test
var StreamToShare = new MediaStream()
var Caller
var Callee
var sender

const socket = new WebSocket("ws://81.23.153.140:8080/");
const pc = new RTCPeerConnection({
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
    ]
});
const supportedCodecs = RTCRtpReceiver.getCapabilities("video").codecs;
const preferredCodecs = ["video/H264","video/AV1","video/H264"];
const sortedCodecs = sortByMimeTypes(supportedCodecs, preferredCodecs);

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

async function startCapture() {
  try {
    // Get a MediaStream with system audio loopback
    const stream = await getLoopbackAudioMediaStream();
    const audioTracks = stream.getAudioTracks();
    console.log('Audio tracks:', audioTracks);

    // Use the stream with Web Audio API or MediaRecorder
    // ...
  } catch (err) {
    console.error('Error capturing audio:', err);
  }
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
    Callee = callTo.value
    createOffer()
})

registerButton.addEventListener('click', () => {
    Caller = role.value
    Register()
})

streamButton.addEventListener('click', async () => {
    await window.electronAPI.enableLoopbackAudio();
    navigator.mediaDevices.getDisplayMedia({
    audio: true,
    systemAudio: "include",
    displaySurface: "screen",
    video: {
      width: 2560,
      height: 1440,
      frameRate: {ideal: 120}
    }
  }).then(stream => {
    stream.getTracks().forEach((track) => {
        if (!stream) return;
        pc.addTrack(track, StreamToShare)
        displayVideo.srcObject = stream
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
    }).then(stream => {
        stream.getTracks().forEach((track) => {
            StreamToShare.addTrack(track)
            if (!stream) return;
            pc.addTrack(track, StreamToShare)
            cameraVideo.srcObject = stream
            cameraVideo.muted = true
            cameraVideo.onloadedmetadata = (e) => displayVideo.play()
        })
    })
    .catch(err => {
    console.error("Error accessing camera: ", err);
    // Handle permission denied or no camera available
    });
})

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

