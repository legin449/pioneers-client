/**
 * Ensures microphone track exists and is connected to peer/local stream.
 *
 * @param {boolean} [startMuted=true] - Whether to keep the track muted after acquisition.
 * @returns {Promise<MediaStreamTrack>}
 */
async function ensureMicTrack(startMuted = true) {
    logMicrophoneState('ensureMicTrack', { stage: 'start', startMuted });
    if (micTrack && micTrack.readyState === 'live') {
        if (startMuted) {
            micTrack.enabled = false;
        }
        attachMicTrackToPeer();
        updateMicButtonState();
        logMicrophoneState('ensureMicTrack', { stage: 'reuse-live-track', startMuted });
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
    logMicrophoneState('ensureMicTrack', { stage: 'acquired-track', startMuted });

    micTrack.addEventListener('ended', () => {
        if (cameraStream && cameraStream.getAudioTracks().includes(micTrack)) {
            cameraStream.removeTrack(micTrack);
        }
        micTrack = null;
        micSender = null;
        updateMicButtonState();
        logMicrophoneState('ensureMicTrack', { stage: 'track-ended' });
    });

    return micTrack;
}

/**
 * Starts local camera track and binds it to local tile and peer connection.
 *
 * @returns {Promise<void>}
 */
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

/**
 * Stops current camera track and switches local tile back to fallback state.
 *
 * @returns {void}
 */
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

/**
 * Stops and cleans up all local media resources and senders.
 *
 * @returns {void}
 */
function cleanupLocalMedia() {
    logMicrophoneState('cleanupLocalMedia', { stage: 'start' });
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
    logMicrophoneState('cleanupLocalMedia', { stage: 'done' });
}

/**
 * Toggles local camera track on/off.
 *
 * @returns {Promise<void>}
 */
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

/**
 * Toggles local microphone track enabled state.
 *
 * @returns {Promise<void>}
 */
async function toggleMic() {
    logMicrophoneState('toggleMic', { stage: 'start' });
    try {
        if (!micTrack || micTrack.readyState !== 'live') {
            await ensureMicTrack(false);
        } else {
            micTrack.enabled = !micTrack.enabled;
        }
        updateMicButtonState();
        syncLocalAvatarTile();
        logMicrophoneState('toggleMic', { stage: 'done' });
    } catch (error) {
        console.error("Error accessing microphone: ", error);
        logMicrophoneState('toggleMic', { stage: 'error', message: error && error.message ? error.message : String(error) });
    }
}
