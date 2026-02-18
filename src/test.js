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

// class Message{
//     constructor(type, from, to, data){
//         this.type = type;
//         this.from = from;
//         this.to = to;
//         this.data = data;
//     }
// }

displayVideo.addEventListener("click", () =>{
    displayVideo.requestFullscreen()
})

async function Register() {
    sendCallSignal("login", role.value)
}

function sendCallSignal(type, data, to) {
    // mes = new Message({
    //     type: type,
    //     from: role.value,
    //     to: to,
    //     data: data
    // })
    // json = JSON.stringify(mes)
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
            if (pc == null) {
                pc = new RTCPeerConnection({
                    iceServers: [
                        { urls: 'stun:stun.l.google.com:19302' }
                    ]
                });
                initListenersPeerConn()
            }
            Callee = jsObject.from
            getOffer(jsObject.data, Callee)
            logger("offer")
            break;
        case "candidate":
            const value = jsObject.data
            pc.addIceCandidate(value)
            break;
      }
      logger(jsObject.data);
    });
    initListenersPeerConn()
}

callButton.addEventListener('click', () => {
    if (pc == null) {
    pc = new RTCPeerConnection({
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' }
        ]
    });
    initListenersPeerConn()
    }
    Callee = callTo.value
    createOffer()
})

registerButton.addEventListener('click', () => {
    Caller = role.value
    Register()
})

streamButton.addEventListener('click', async () => {
    // const { ipcRenderer } = require('electron');
    // ipcRenderer.send('enable-loopback-audio');
    // const devices = await navigator.mediaDevices.enumerateDevices();
    // const device = devices.find(({ label }) => label === 'Navi 48 HDMI/DP Audio Controller Digital Stereo (HDMI)');
    // looking for solution. audio is not working on linux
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
    audio: false,
    video: {
      width: 2560,
      height: 1440,
      frameRate: {ideal: 120}
    }
  }).then(displayStream => {
    displayStream.getTracks().forEach((track) => {
        if (!displayStream) return;
        displaySender = pc.addTrack(track, StreamToShare)
        displayVideo.srcObject = displayStream
        displayVideo.hidden = false
        // displayVideo.onloadedmetadata = (e) => displayVideo.play()
    })
  }).catch(e => console.log(e))
    // await ipcRenderer.send('disable-loopback-audio');
})

micButton.addEventListener('click', () =>{
    toggleMic()
})

cameraButton.addEventListener('click', () =>{
    toggleCam()
})

endCall.addEventListener("click", () =>{
    pc.close()
    emptyStreams()
    pc = null
})

async function emptyStreams(){
    StreamToShare.getTracks().forEach(track => track.stop())
    StreamToShare = new MediaStream()
    if (displayVideo.srcObject != null){
        displayVideo.srcObject.getTracks().forEach(track => track.stop())
    }
    if (cameraVideo.srcObject != null){
        cameraVideo.srcObject.getTracks().forEach(track => track.stop())
    }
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

endStreamButton.addEventListener("click", ()=>{
    displayVideo.srcObject.getTracks().forEach(track => track.stop())
    displayStream = null
    displayVideo.srcObject = null
    displayVideo.hidden = true
    pc.removeTrack(displaySender)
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

fullscreenButton.addEventListener("click", () =>{
    if (leftPanel.hidden){
        leftPanel.hidden = false
        messenger.hidden = false
        root.style.setProperty('--size', 'auto')
        hoverMenu.className = "not-hover-menu"
        document.exitFullscreen()
    }else{
        // remote.getCurrentWindow().setFullScreen(true)
        // var electron = require('electron');
        // var window = electron.remote.getCurrentWindow();
        // window.setFullScreen(true);
        const { ipcRenderer } = require('electron');
        ipcRenderer.send('toggle-fullscreen');
        document.documentElement.requestFullscreen()
        messenger.hidden = true
        leftPanel.hidden = true
        hoverMenu.className = "hover-menu"
        root.style.setProperty('--size', '94vh')
    }
})

function toggleCam(){
    haveVideo = false
    haveAudio = false
    if (cameraVideo.srcObject != null){
        cameraVideo.srcObject.getTracks().forEach((track) => {
            if (track.kind == "video"){
                haveVideo = true
            }
            if (track.kind == "audio"){
                haveAudio = true
            }
        })
        if (haveVideo && haveAudio){
            cameraVideo.srcObject.getTracks().forEach(track => track.stop())
            //ps.removeTrack(micSender)
            //ps.removeTrack(cameraSender)
            // cameraVideo.srcObject.getTracks().forEach(track => pc.removeTrack(track))
            cameraVideo.srcObject = null
            enableMic()
        }
        if (haveVideo && !haveAudio){
            cameraVideo.srcObject.getTracks().forEach(track => track.stop())
            //ps.removeTrack(micSender)
            //ps.removeTrack(cameraSender)
            cameraVideo.srcObject = null
            cameraVideo.hidden = true
        }
        if (!haveVideo){
            enableCam()
        }
    } else {
        enableCam()
    }
}

function toggleMic(){
    haveVideo = false
    haveAudio = false
    if (cameraVideo.srcObject != null){
        cameraVideo.srcObject.getTracks().forEach((track) => {
            if (track.kind == "video"){
                haveVideo = true
            }
            if (track.kind == "audio"){
                haveAudio = true
            }
        })
        if (haveVideo && haveAudio){
            cameraVideo.srcObject.getTracks().forEach(track => track.stop())
            ps.removeTrack(cameraSender)
            ps.removeTrack(micSender)
            cameraVideo.srcObject = null
            enableCam()
        }
        if (!haveVideo && haveAudio){
            cameraVideo.srcObject.getTracks().forEach(track => track.stop())
            ps.removeTrack(cameraSender)
            ps.removeTrack(micSender)
            cameraVideo.srcObject = null
            cameraVideo.hidden = true
        }
        if (!haveAudio){
            enableMic()
        }
    } else {
        enableMic()
    }
}

function enableMic(){
    videoWanted = false
    logger(cameraStream)
    if (cameraVideo.srcObject != null){
        videoWanted = true
        cameraVideo.srcObject.getTracks().forEach(track => track.stop())
        pc.removeTrack(cameraSender)
        cameraStream = null
        micStream = null
    }
    navigator.mediaDevices.getUserMedia({
      video: videoWanted,
      audio: {
        echoCancellation: true,
        noiseSuppression: true
      }
    }).then(micStream => {
        micStream.getTracks().forEach((track) => {
            StreamToShare.addTrack(track)
            if (!micStream) return;
            cameraSender = pc.addTrack(track, StreamToShare)
            cameraVideo.srcObject = micStream
            cameraVideo.hidden = false
            cameraVideo.muted = true
            cameraVideo.onloadedmetadata = (e) => displayVideo.play()
        })
    })
    .catch(err => {
    console.error("Error accessing camera: ", err);
    });
}

function enableCam(){
    audioWanted = false
    if (cameraVideo.srcObject != null){
        cameraVideo.srcObject.getTracks().forEach(track => track.stop())
        pc.removeTrack(cameraSender)
        audioWanted = true
        cameraStream = null
        micStream = null
    }
    navigator.mediaDevices.getUserMedia({
      video: true,
      audio: audioWanted ? {
        echoCancellation: true,
        noiseSuppression: true
      } : false
    }).then(cameraStream => {
        cameraStream.getTracks().forEach((track) => {
            StreamToShare.addTrack(track)
            if (!cameraStream) return;
            cameraSender = pc.addTrack(track, StreamToShare)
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
}