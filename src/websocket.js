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
const userSearchInput = document.getElementById('user-search');
let onlineUsersCache = [];

function getAvatarInitial() {
    const source = (Caller || "").trim();
    if (!source) return "?";
    return source[0].toUpperCase();
}

function getAvatarColor(name) {
    const palette = ["#EE6A59", "#F9AC67", "#4CAF50", "#3F51B5", "#009688", "#795548"];
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) {
        hash = (hash * 31 + name.charCodeAt(i)) | 0;
    }
    return palette[Math.abs(hash) % palette.length];
}

function syncLocalAvatarTile() {
    const hasCallSession = Boolean(
        activeCall ||
        (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState))
    );

    if (hasCallSession) {
        ensureLocalCameraTile();
        ensureVideoTrackForCameraTile();
    } else {
        stopAvatarVideoTrack();
    }

    const name = (Caller || "").trim();
    const showAvatar = false;

    videoManager.setStreamAvatar(
        "cameraVideo",
        getAvatarInitial(),
        getAvatarColor(name || "user"),
        showAvatar
    );
}

function ensureLocalCameraTile() {
    if (!cameraStream) {
        cameraStream = new MediaStream();
    }

    if (!videoManager.streams.has("cameraVideo")) {
        videoManager.addStream(cameraStream, "cameraVideo", {
            muted: true
        });
    }
}

function hasCallSessionNow() {
    return Boolean(activeCall || (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState)));
}

function getActiveVideoTrack() {
    if (cameraTrack && cameraTrack.readyState === 'live') return cameraTrack;
    if (avatarVideoTrack && avatarVideoTrack.readyState === 'live') return avatarVideoTrack;
    return null;
}

function renderAvatarFrame() {
    if (!avatarCanvasCtx || !avatarCanvas) return;

    const width = avatarCanvas.width;
    const height = avatarCanvas.height;
    const color = getAvatarColor((Caller || "user").trim() || "user");
    const initial = getAvatarInitial();
    const gradient = avatarCanvasCtx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#1f2433');
    gradient.addColorStop(1, '#141821');

    avatarCanvasCtx.fillStyle = gradient;
    avatarCanvasCtx.fillRect(0, 0, width, height);

    const circleSize = Math.min(width, height) * 0.32;
    avatarCanvasCtx.fillStyle = color;
    avatarCanvasCtx.beginPath();
    avatarCanvasCtx.arc(width / 2, height / 2, circleSize / 2, 0, Math.PI * 2);
    avatarCanvasCtx.fill();

    avatarCanvasCtx.fillStyle = '#ffffff';
    avatarCanvasCtx.font = `700 ${Math.floor(circleSize * 0.46)}px system-ui, sans-serif`;
    avatarCanvasCtx.textAlign = 'center';
    avatarCanvasCtx.textBaseline = 'middle';
    avatarCanvasCtx.fillText(initial, width / 2, height / 2 + 2);
}

function startAvatarVideoTrack() {
    if (avatarVideoTrack && avatarVideoTrack.readyState === 'live') {
        return avatarVideoTrack;
    }

    avatarCanvas = document.createElement('canvas');
    avatarCanvas.width = 1920;
    avatarCanvas.height = 1080;
    avatarCanvasCtx = avatarCanvas.getContext('2d');

    renderAvatarFrame();

    const stream = avatarCanvas.captureStream(15);
    avatarVideoTrack = stream.getVideoTracks()[0];

    const renderLoop = () => {
        renderAvatarFrame();
        avatarRenderHandle = requestAnimationFrame(renderLoop);
    };
    avatarRenderHandle = requestAnimationFrame(renderLoop);

    avatarVideoTrack.addEventListener('ended', () => {
        stopAvatarVideoTrack();
    });

    return avatarVideoTrack;
}

function stopAvatarVideoTrack() {
    if (avatarRenderHandle) {
        cancelAnimationFrame(avatarRenderHandle);
        avatarRenderHandle = null;
    }

    if (avatarVideoTrack && avatarVideoTrack.readyState === 'live') {
        avatarVideoTrack.stop();
    }
    avatarVideoTrack = null;
    avatarCanvas = null;
    avatarCanvasCtx = null;
}

function ensureVideoTrackForCameraTile() {
    ensureLocalCameraTile();

    const shouldUseAvatar = hasCallSessionNow() && (!cameraTrack || cameraTrack.readyState !== 'live');
    const desiredTrack = shouldUseAvatar ? startAvatarVideoTrack() : getActiveVideoTrack();

    if (!desiredTrack || desiredTrack.readyState !== 'live') {
        return;
    }

    const currentTracks = cameraStream.getVideoTracks();
    currentTracks.forEach((track) => {
        if (track !== desiredTrack) {
            cameraStream.removeTrack(track);
        }
    });

    if (!currentTracks.includes(desiredTrack)) {
        cameraStream.addTrack(desiredTrack);
    }

    attachCameraTrackToPeer();
}

function attachMicTrackToPeer() {
    if (!pc || !micTrack || micTrack.readyState !== 'live') return;
    ensureLocalCameraTile();

    if (!cameraStream.getAudioTracks().includes(micTrack)) {
        cameraStream.getAudioTracks().forEach((track) => {
            cameraStream.removeTrack(track);
        });
        cameraStream.addTrack(micTrack);
    }

    if (micSender && pc.getSenders().includes(micSender)) {
        if (micSender.track !== micTrack) {
            micSender.replaceTrack(micTrack).catch((error) => {
                console.error('Failed to replace mic track:', error);
            });
        }
        return;
    }

    micSender = pc.addTrack(micTrack, cameraStream);
}

function attachCameraTrackToPeer() {
    const trackToSend = getActiveVideoTrack();
    if (!pc || !trackToSend || trackToSend.readyState !== 'live') return;
    ensureLocalCameraTile();

    if (!cameraStream.getVideoTracks().includes(trackToSend)) {
        cameraStream.getVideoTracks().forEach((track) => {
            if (track !== trackToSend) {
                cameraStream.removeTrack(track);
            }
        });
        cameraStream.addTrack(trackToSend);
    }

    if (cameraSender && pc.getSenders().includes(cameraSender)) {
        if (cameraSender.track !== trackToSend) {
            cameraSender.replaceTrack(trackToSend).catch((error) => {
                console.error('Failed to replace camera track:', error);
            });
        }
        return;
    }

    cameraSender = pc.addTrack(trackToSend, cameraStream);
}

function updateMicButtonState() {
    const micEnabled = Boolean(micTrack && micTrack.readyState === 'live' && micTrack.enabled);
    micButton.classList.toggle('is-active', micEnabled);
    micButton.textContent = micEnabled ? '🎙️' : '🔇';
    micButton.title = micEnabled ? 'Mute microphone' : 'Unmute microphone';
}

function updateCameraButtonState() {
    const cameraEnabled = Boolean(cameraTrack && cameraTrack.readyState === 'live');
    cameraButton.classList.toggle('is-active', cameraEnabled);
    cameraButton.textContent = cameraEnabled ? '📸' : '📹';
    cameraButton.title = cameraEnabled ? 'Turn camera off' : 'Turn camera on';
}

function updateStreamButtonState() {
    const sharing = videoManager.streams.has("displayVideo");
    streamButton.classList.toggle('is-active', sharing);
    streamButton.textContent = sharing ? '🛑' : '🖥️';
    streamButton.title = sharing ? 'Stop screen share' : 'Start screen share';
}

async function ensureMicTrack(startMuted = true) {
    if (micTrack && micTrack.readyState === 'live') {
        if (startMuted) {
            micTrack.enabled = false;
        }
        attachMicTrackToPeer();
        updateMicButtonState();
        return micTrack;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: {
            echoCancellation: true,
            noiseSuppression: true
        }
    });

    micStream = stream;
    micTrack = stream.getAudioTracks()[0];
    micTrack.enabled = !startMuted;
    attachMicTrackToPeer();
    updateMicButtonState();

    micTrack.addEventListener('ended', () => {
        if (cameraStream && cameraStream.getAudioTracks().includes(micTrack)) {
            cameraStream.removeTrack(micTrack);
        }
        micTrack = null;
        micSender = null;
        updateMicButtonState();
    });

    return micTrack;
}

async function startCameraTrack() {
    if (cameraTrack && cameraTrack.readyState === 'live') {
        updateCameraButtonState();
        return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
    });

    const [track] = stream.getVideoTracks();
    cameraTrack = track;
    ensureLocalCameraTile();
    stopAvatarVideoTrack();
    ensureVideoTrackForCameraTile();
    attachCameraTrackToPeer();
    updateCameraButtonState();
    syncLocalAvatarTile();

    track.addEventListener('ended', () => {
        stopCameraTrack();
    });
}

function stopCameraTrack() {
    if (!cameraTrack) {
        updateCameraButtonState();
        syncLocalAvatarTile();
        return;
    }

    if (cameraSender && pc && pc.getSenders().includes(cameraSender)) {
        cameraSender.replaceTrack(null).catch(() => {});
    }

    if (cameraStream && cameraStream.getTracks().includes(cameraTrack)) {
        cameraStream.removeTrack(cameraTrack);
    }

    cameraTrack.stop();
    cameraTrack = null;
    ensureVideoTrackForCameraTile();
    updateCameraButtonState();
    syncLocalAvatarTile();
}

function cleanupLocalMedia() {
    if (cameraTrack) {
        cameraTrack.stop();
        cameraTrack = null;
    }
    if (micTrack) {
        micTrack.stop();
        micTrack = null;
    }

    if (cameraSender && pc && pc.getSenders().includes(cameraSender)) {
        pc.removeTrack(cameraSender);
    }
    cameraSender = null;
    micSender = null;
    stopAvatarVideoTrack();

    if (cameraStream) {
        cameraStream.getTracks().forEach((track) => cameraStream.removeTrack(track));
    }
    if (micStream) {
        micStream.getTracks().forEach((track) => track.stop());
        micStream = null;
    }

    updateMicButtonState();
    updateCameraButtonState();
    syncLocalAvatarTile();
}

updateMicButtonState();
updateCameraButtonState();
updateStreamButtonState();

if (userSearchInput) {
    userSearchInput.addEventListener('input', () => {
        renderUsersList();
    });
}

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
    initIncomingCallUI();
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
        // Используем новую функцию вместо прямой обработки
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
    case "reject": // Опционально: обработка отклонения вызова
        logger("Вызов отклонен пользователем " + jsObject.from);
        // Показать уведомление об отклонении
        break;
}
      logger(jsObject.data);
    });
}

callButton.addEventListener('click', async () => {
    if (pc == null) {
    pc = new RTCPeerConnection({
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' }
        ]
    });
    initListenersPeerConn()
    }
    ensureLocalCameraTile()
    try {
        await ensureMicTrack(true)
    } catch (error) {
        console.error('Microphone access failed:', error);
    }
    createOffer()
    buttons.hidden = true
    callButton2.hidden = true
    activeCall = false
    updateMicButtonState()
    updateCameraButtonState()
    updateStreamButtonState()
    syncLocalAvatarTile()
})

streamButton.addEventListener('click', async () => {
    if (videoManager.streams.has("displayVideo")){
        pc.removeTrack(displaySender)
        videoManager.removeStream("displayVideo")
        displaySender = null
        updateStreamButtonState()
    }else{
        navigator.mediaDevices.getDisplayMedia({
    audio: false,
    video: {
      width: 2560,
      height: 1440,
      frameRate: {ideal: 120}
    }
  }).then(displayStream => {
    videoManager.addStream(displayStream, "displayVideo")
    console.log(displayStream)
        displayStream.addEventListener('removetrack', () => {
            videoManager.removeStream("displayVideo");
            displaySender = null
            updateStreamButtonState()
        });
    displayStream.getTracks().forEach((track) => {
        if (!displayStream) return;
        displaySender = pc.addTrack(track, displayStream)
        // displayVideo.onloadedmetadata = (e) => displayVideo.play()
    })
    updateStreamButtonState()
  }).catch(e => console.log(e))
    // await ipcRenderer.send('disable-loopback-audio');
    }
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
    cleanupLocalMedia()
    buttons.hidden = true
    callButton2.hidden = false
    activeCall = false;
    syncLocalAvatarTile()
    
    // Скрываем плашку если она была показана
    if (incomingCallContainer) {
        incomingCallContainer.classList.add('hidden');
    }
    pendingOffer = null;
})

async function emptyStreams(){
    videoManager.removeAllStreams()
    activeCall = false;
    updateStreamButtonState()
    syncLocalAvatarTile()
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

async function toggleCam(){
    ensureLocalCameraTile()
    if (cameraTrack && cameraTrack.readyState === 'live') {
        stopCameraTrack()
        return
    }
    try {
        await startCameraTrack()
    } catch (error) {
        console.error("Error accessing camera: ", error);
    }
}

async function toggleMic(){
    try {
        if (!micTrack || micTrack.readyState !== 'live') {
            await ensureMicTrack(false)
        } else {
            micTrack.enabled = !micTrack.enabled
        }
        updateMicButtonState()
        syncLocalAvatarTile()
    } catch (error) {
        console.error("Error accessing microphone: ", error);
    }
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
        onlineUsersCache = normalizeUsers(data);
        renderUsersList();
    })
    .catch(error => console.error('Error posting data:', error));
}

function normalizeUsers(data) {
    if (!Array.isArray(data)) {
        return [];
    }

    return data
        .map((entry) => {
            if (typeof entry === 'string') {
                return { username: entry, online: true };
            }

            if (entry && typeof entry === 'object') {
                return {
                    username: entry.username || entry.name || '',
                    online: entry.online !== false
                };
            }

            return { username: '', online: false };
        })
        .filter((user) => user.username && user.username !== Caller);
}

function renderUsersList() {
    userList.innerHTML = '';
    const query = (userSearchInput?.value || '').trim().toLowerCase();
    const filtered = onlineUsersCache.filter((user) =>
        user.username.toLowerCase().includes(query)
    );

    filtered.forEach((user) => {
        const item = document.createElement('li');
        item.className = 'user-item';
        item.dataset.username = user.username;

        const left = document.createElement('div');
        left.className = 'user-item-main';

        const status = document.createElement('span');
        status.className = `user-status-dot ${user.online ? 'online' : 'offline'}`;
        status.title = user.online ? 'Online' : 'Offline';

        const name = document.createElement('span');
        name.className = 'user-name';
        name.textContent = user.username;

        left.appendChild(status);
        left.appendChild(name);

        const state = document.createElement('span');
        state.className = 'user-presence';
        state.textContent = user.online ? 'online' : 'offline';

        item.appendChild(left);
        item.appendChild(state);

        if (Callee === user.username) {
            item.classList.add('selected');
        }

        item.addEventListener('click', () => {
            Callee = user.username;
            renderUsersList();
            logger(user.username);
        });

        userList.appendChild(item);
    });
}
