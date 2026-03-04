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
        video: {
            width: 1920,
            height: 1080,
            frameRate: { ideal: 60 }
        },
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

async function toggleCam() {
    ensureLocalCameraTile();
    if (cameraTrack && cameraTrack.readyState === 'live') {
        stopCameraTrack();
        return;
    }
    try {
        await startCameraTrack();
    } catch (error) {
        console.error("Error accessing camera: ", error);
    }
}

async function toggleMic() {
    try {
        if (!micTrack || micTrack.readyState !== 'live') {
            await ensureMicTrack(false);
        } else {
            micTrack.enabled = !micTrack.enabled;
        }
        updateMicButtonState();
        syncLocalAvatarTile();
    } catch (error) {
        console.error("Error accessing microphone: ", error);
    }
}
