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

    videoManager.setStreamAvatar(
        "cameraVideo",
        getAvatarInitial(),
        getAvatarColor(name || "user"),
        false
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

const DEFAULT_SCREEN_SHARE_SETTINGS = {
    width: 2560,
    height: 1440,
    fps: 120
}

function readPositiveNumber(input, fallback) {
    if (!input || input.value.trim() === '') {
        return fallback
    }

    const parsed = Number(input.value)
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return fallback
    }

    return Math.round(parsed)
}

function getScreenShareSettings() {
    const width = readPositiveNumber(streamWidthInput, DEFAULT_SCREEN_SHARE_SETTINGS.width)
    const height = readPositiveNumber(streamHeightInput, DEFAULT_SCREEN_SHARE_SETTINGS.height)
    const fps = readPositiveNumber(streamFpsInput, DEFAULT_SCREEN_SHARE_SETTINGS.fps)

    return {
        width,
        height,
        fps
    }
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

callButton.addEventListener('click', async () => {
    if (!Callee || !String(Callee).trim()) {
        return;
    }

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
        const settings = getScreenShareSettings()
        navigator.mediaDevices.getDisplayMedia({
    audio: false,
    video: {
      width: settings.width,
      height: settings.height,
      frameRate: {ideal: settings.fps}
    }
  }).then(displayStream => {
    videoManager.addStream(displayStream, "displayVideo")
    console.log(displayStream)
        displayStream.addEventListener('removetrack', () => {
            videoManager.removeStream("displayVideo");
            pc.removeTrack(displaySender)
            displaySender = null
            updateStreamButtonState()
        });
    displayStream.getTracks().forEach((track) => {
        if (!displayStream) return;
        displaySender = pc.addTrack(track, displayStream)
    })
    updateStreamButtonState()
  }).catch(e => console.log(e))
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
    const vp9Codecs = codecs.filter(c => c.mimeType === 'video/H264');
    if (transceiver.setCodecPreferences) {
    transceiver.setCodecPreferences(vp9Codecs);
    }
}

function changeDegradation(){
    sender = pc.getSenders()[1];
    const params = sender.getParameters();
    params.degradationPreference = "maintain-framerate"
    params.priority = "high"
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

updateMicButtonState();
updateCameraButtonState();
updateStreamButtonState();
