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

displayVideo.addEventListener("click", () =>{
    displayVideo.requestFullscreen()
})
streamVideo.addEventListener("click", () =>{
    streamVideo.requestFullscreen()
})
calleeVideo.addEventListener("click", () =>{
    calleeVideo.requestFullscreen()
})
cameraVideo.addEventListener("click", () =>{
    cameraVideo.requestFullscreen()
})

async function Register() {
    sendCallSignal("connect", Caller)
}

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

async function connectWS() {
    socket = new WebSocket("ws://81.23.153.140:8080/ws");
    // Connection opened
    socket.addEventListener("open", (event) => {
        Register()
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
            value = jsObject.data
            pc.addIceCandidate(value)
            break;
        case "update":
            value = jsObject.data
            if (value === "onliners"){
                GetOnliners()
            }
      }
      logger(jsObject.data);
    });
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
    createOffer()
    buttons.hidden = false
    callButton2.hidden = true
})

streamButton.addEventListener('click', async () => {
    if (displayVideo.srcObject != null){
        pc.removeTrack(displaySender)
        displayVideo.srcObject.getTracks().forEach(track => track.stop())
        displayStream = null
        displayVideo.srcObject = null
        displayVideo.hidden = true
        streamButton.innerText = "Stream"
        return
    }
    // const { ipcRenderer } = require('electron');
    // ipcRenderer.send('enable-loopback-audio');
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
        displayVideo.srcObject = displayStream
        displayVideo.hidden = false
        streamButton.innerText = "End stream"
        displaySender = pc.addTrack(track, displayStream)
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
        //--template-rows: auto 80% auto
        root.style.setProperty('--template-rows', 'auto 80% auto')
        hoverMenu.className = "not-hover-menu"
        document.exitFullscreen()
    }else{
        document.documentElement.requestFullscreen()
        videoContainer.width = false
        messenger.hidden = true
        leftPanel.hidden = true
        hoverMenu.className = "hover-menu"
        root.style.setProperty('--template-rows', 'auto auto auto')
    }
})

function toggleCam(){
    haveAudio = false
    haveVideo = false
    if (cameraVideo.srcObject != null){
        cameraVideo.srcObject.getTracks().forEach((track) =>{
            if (track.kind == "audio"){
                haveAudio = true
            }
            if (track.kind == "video"){
                haveVideo = true
            }
        })
        pc.removeTrack(cameraSender)
        cameraVideo.srcObject.getTracks().forEach(track => track.stop())
        cameraVideo.srcObject.getTracks().forEach(track => cameraVideo.srcObject.removeTrack(track))
        cameraStream = null
        if (cameraVideo.srcObject.getTracks().length == 0){
        cameraVideo.srcObject = null
        cameraVideo.hidden = true
        }
    }
    enableUserMedia(haveAudio, !haveVideo)
}

function toggleMic(){
    haveAudio = false
    haveVideo = false
    if (cameraVideo.srcObject != null){
        cameraVideo.srcObject.getTracks().forEach((track) =>{
            if (track.kind == "audio"){
                haveAudio = true
            }
            if (track.kind == "video"){
                haveVideo = true
            }
        })
        pc.removeTrack(cameraSender)
        cameraVideo.srcObject.getTracks().forEach(track => track.stop())
        cameraVideo.srcObject.getTracks().forEach(track => cameraVideo.srcObject.removeTrack(track))
        cameraStream = null
        if (cameraVideo.srcObject.getTracks().length == 0){
        cameraVideo.srcObject = null
        cameraVideo.hidden = true
        }
    }
    enableUserMedia(!haveAudio, haveVideo)  
}

function enableUserMedia(audio, video){
    navigator.mediaDevices.getUserMedia({
      video: video,
      audio: audio ? {
        echoCancellation: true,
        noiseSuppression: true
      } : false
    }).then(cameraStream => {
        cameraStream.getTracks().forEach((track) => {
            if (track.kind == "audio"){
                track.contentHint = "speech"
            }
            cameraVideo.srcObject = cameraStream
            cameraVideo.hidden = false
            cameraSender = pc.addTrack(track, cameraVideo.srcObject)
            cameraVideo.muted = true
            cameraVideo.onloadedmetadata = (e) => displayVideo.play()
        })
    })
    .catch(err => {
    console.error("Error accessing camera: ", err);
    });
}

function GetOnliners(){
    fetch('http://81.23.153.140:8080/api/v1/getOnline', {
        method: 'GET', // Specify the method
        headers: {
        'Content-Type': 'application/json', // Declare the content type
        },
    })
    .then(response => response.json())
    .then(async data => {
        logger(data)
        makeUL(data)
    })
    .catch(error => console.error('Error posting data:', error));
}

function makeUL(array) {
    // Create the list element:
    var list = document.createElement('ul');

    for (var i = 0; i < array.length; i++) {
        // Create the list item:
        var item = document.createElement('li');

        // Set its contents:
        item.appendChild(document.createTextNode(array[i].username));

        // Add it to the list:
        list.appendChild(item);
    }
    userList.appendChild(list)
    
    const listItems = document.querySelectorAll('.selectable-list li');
    listItems.forEach(item => {
    item.addEventListener('click', () => {
        // Remove 'selected' class from any currently selected item
        document.querySelectorAll('.selectable-list li.selected').forEach(selectedItem => {
        selectedItem.classList.remove('selected');
        });
        // Add 'selected' class to the clicked item
        item.classList.add('selected');
        Callee = item.innerText
        logger(item.innerText)
    });
    });
}

// userList.addEventListener('click', function(event) {
//     if (event.target.tagName == "li"){
//         const currentlySelected = document.querySelector('.selectable-list li.selected');
//         if (currentlySelected) {
//             currentlySelected.classList.remove('selected');
//             logger(currentlySelected)
//         }
//         // Add 'selected' class to the clicked item
//         event.target.classList.add('selected');
//     }
// })

