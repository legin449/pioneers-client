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
        updatePeerConnectionStatus(pc.connectionState);
        initListenersPeerConn();
    }
    ensureLocalCameraTile();
    try {
        await ensureMicTrack(true);
    } catch (error) {
        console.error('Microphone access failed:', error);
    }
    createOffer();
    buttons.hidden = true;
    callButton2.hidden = true;
    activeCall = false;
    updateMicButtonState();
    updateCameraButtonState();
    updateStreamButtonState();
    syncLocalAvatarTile();
});

streamButton.addEventListener('click', async () => {
    if (videoManager.streams.has("displayVideo")) {
        pc.removeTrack(displaySender);
        videoManager.removeStream("displayVideo");
        displaySender = null;
        updateStreamButtonState();
    } else {
        const settings = getScreenShareSettings();
        navigator.mediaDevices.getDisplayMedia({
            audio: false,
            video: {
                width: settings.width,
                height: settings.height,
                frameRate: { ideal: settings.fps }
            }
        }).then((nextDisplayStream) => {
            displayStream = nextDisplayStream;
            videoManager.addStream(displayStream, "displayVideo");
            displayStream.addEventListener('removetrack', () => {
                videoManager.removeStream("displayVideo");
                pc.removeTrack(displaySender);
                displaySender = null;
                updateStreamButtonState();
            });
            displayStream.getTracks().forEach((track) => {
                if (!displayStream) return;
                displaySender = pc.addTrack(track, displayStream);
            });
            updateStreamButtonState();
        }).catch((error) => console.log(error));
    }
});

micButton.addEventListener('click', () => {
    toggleMic();
});

cameraButton.addEventListener('click', () => {
    toggleCam();
});

endCall.addEventListener("click", () => {
    resetCallSession('ended-by-user');
});

/**
 * Clears all streams from video manager and updates call-related UI flags.
 *
 * @returns {Promise<void>}
 */
async function emptyStreams() {
    videoManager.removeAllStreams();
    activeCall = false;
    updateStreamButtonState();
    syncLocalAvatarTile();
}

/**
 * Sets preferred outgoing video codec order on current video transceiver.
 *
 * @returns {void}
 */
function changeCodec() {
    const transceiver = pc.getTransceivers().find((t) => t.sender.track.kind === 'video');
    const codecs = RTCRtpSender.getCapabilities('video').codecs;
    const vp9Codecs = codecs.filter((c) => c.mimeType === 'video/H264');
    if (transceiver.setCodecPreferences) {
        transceiver.setCodecPreferences(vp9Codecs);
    }
}

/**
 * Adjusts sender degradation preference for better frame rate stability.
 *
 * @returns {void}
 */
function changeDegradation() {
    sender = pc.getSenders()[1];
    const params = sender.getParameters();
    params.degradationPreference = "maintain-framerate";
    params.priority = "high";
    if (sender.setParameters) {
        sender.setParameters(params);
    }
}

updateMicButtonState();
updateCameraButtonState();
updateStreamButtonState();
