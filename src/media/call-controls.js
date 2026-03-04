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
    beginOutgoingCallAttempt();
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
    if (Callee) {
        sendCallSignal('call_ended', { reason: 'ended-by-user' }, Callee);
    }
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

updateMicButtonState();
updateCameraButtonState();
updateStreamButtonState();
