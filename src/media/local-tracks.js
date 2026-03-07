const DEFAULT_MIC_CONSTRAINTS = {
    echoCancellation: true,
    noiseSuppression: true
};

const DEFAULT_CAMERA_CONSTRAINTS = {
    width: 1920,
    height: 1080,
    frameRate: { ideal: 60 }
};

var preferredMicDeviceId = '';
var preferredCameraDeviceId = '';

/**
 * Returns active microphone device id from current track settings.
 *
 * @returns {string}
 */
function getCurrentMicDeviceId() {
    if (!micTrack || micTrack.readyState !== 'live') {
        return '';
    }

    const settings = micTrack.getSettings();
    return settings && settings.deviceId ? settings.deviceId : '';
}

/**
 * Returns active camera device id from current track settings.
 *
 * @returns {string}
 */
function getCurrentCameraDeviceId() {
    if (!cameraTrack || cameraTrack.readyState !== 'live') {
        return '';
    }

    const settings = cameraTrack.getSettings();
    return settings && settings.deviceId ? settings.deviceId : '';
}

/**
 * Returns preferred microphone device selected in UI.
 *
 * @returns {string}
 */
function getPreferredMicDeviceId() {
    return preferredMicDeviceId;
}

/**
 * Returns preferred camera device selected in UI.
 *
 * @returns {string}
 */
function getPreferredCameraDeviceId() {
    return preferredCameraDeviceId;
}

/**
 * Triggers UI refresh for media device dropdowns if controls are mounted.
 *
 * @returns {void}
 */
function notifyMediaDeviceDropdownsUpdated() {
    if (typeof refreshMediaDeviceDropdowns !== 'function') {
        return;
    }

    refreshMediaDeviceDropdowns().catch(() => {});
}

/**
 * Binds mic track end event and updates state when track is disposed.
 *
 * @param {MediaStreamTrack} track
 * @returns {void}
 */
function bindMicTrackEnded(track) {
    track.addEventListener('ended', () => {
        if (micTrack !== track) {
            return;
        }

        if (cameraStream && cameraStream.getAudioTracks().includes(track)) {
            cameraStream.removeTrack(track);
        }

        micTrack = null;
        micSender = null;
        updateMicButtonState();
        notifyMediaDeviceDropdownsUpdated();
        logMicrophoneState('ensureMicTrack', { stage: 'track-ended' });
    });
}

/**
 * Acquires microphone stream honoring preferred device and fallback.
 *
 * @returns {Promise<MediaStream>}
 */
async function acquireMicStream() {
    const audioConstraints = {
        ...DEFAULT_MIC_CONSTRAINTS
    };

    if (preferredMicDeviceId) {
        audioConstraints.deviceId = { exact: preferredMicDeviceId };
    }

    try {
        return await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: audioConstraints
        });
    } catch (error) {
        const canFallback = Boolean(preferredMicDeviceId)
            && (error.name === 'OverconstrainedError' || error.name === 'NotFoundError');

        if (!canFallback) {
            throw error;
        }

        preferredMicDeviceId = '';
        return navigator.mediaDevices.getUserMedia({
            video: false,
            audio: { ...DEFAULT_MIC_CONSTRAINTS }
        });
    }
}

/**
 * Acquires camera stream honoring preferred device and fallback.
 *
 * @returns {Promise<MediaStream>}
 */
async function acquireCameraStream() {
    const videoConstraints = {
        ...DEFAULT_CAMERA_CONSTRAINTS
    };

    if (preferredCameraDeviceId) {
        videoConstraints.deviceId = { exact: preferredCameraDeviceId };
    }

    try {
        return await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false
        });
    } catch (error) {
        const canFallback = Boolean(preferredCameraDeviceId)
            && (error.name === 'OverconstrainedError' || error.name === 'NotFoundError');

        if (!canFallback) {
            throw error;
        }

        preferredCameraDeviceId = '';
        return navigator.mediaDevices.getUserMedia({
            video: { ...DEFAULT_CAMERA_CONSTRAINTS },
            audio: false
        });
    }
}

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

    const stream = await acquireMicStream();

    if (micStream && micStream !== stream) {
        micStream.getTracks().forEach((track) => track.stop());
    }
    micStream = stream;
    micTrack = stream.getAudioTracks()[0];
    micTrack.enabled = !startMuted;
    preferredMicDeviceId = getCurrentMicDeviceId() || preferredMicDeviceId;
    attachMicTrackToPeer();
    updateMicButtonState();
    notifyMediaDeviceDropdownsUpdated();
    logMicrophoneState('ensureMicTrack', { stage: 'acquired-track', startMuted });

    bindMicTrackEnded(micTrack);

    return micTrack;
}

/**
 * Starts local camera track and binds it to local tile and peer connection.
 *
 * @returns {Promise<void>}
 */
async function startCameraTrack(forceRestart = false) {
    if (!forceRestart && cameraTrack && cameraTrack.readyState === 'live') {
        updateCameraButtonState();
        return;
    }

    const previousTrack = cameraTrack;
    const stream = await acquireCameraStream();

    const [track] = stream.getVideoTracks();
    cameraTrack = track;
    preferredCameraDeviceId = getCurrentCameraDeviceId() || preferredCameraDeviceId;
    ensureLocalCameraTile();
    stopAvatarVideoTrack();
    ensureVideoTrackForCameraTile();
    attachCameraTrackToPeer();
    updateCameraButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();

    if (previousTrack && previousTrack !== track && previousTrack.readyState === 'live') {
        previousTrack.stop();
    }

    track.addEventListener('ended', () => {
        if (cameraTrack !== track) {
            return;
        }
        stopCameraTrack();
    });
}

/**
 * Stops current camera track and switches local tile back to fallback state.
 *
 * @returns {void}
 */
function stopCameraTrack() {
    if (cameraSender && pc && pc.getSenders().includes(cameraSender)) {
        cameraSender.replaceTrack(null).catch(() => {});
    }

    if (cameraStream) {
        cameraStream.getVideoTracks().forEach((track) => {
            cameraStream.removeTrack(track);
            if (track.readyState === 'live') {
                track.stop();
            }
        });
    }

    if (cameraTrack && cameraTrack.readyState === 'live') {
        cameraTrack.stop();
    }
    cameraTrack = null;
    ensureVideoTrackForCameraTile();
    updateCameraButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();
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
    notifyMediaDeviceDropdownsUpdated();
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
        notifyMediaDeviceDropdownsUpdated();
        logMicrophoneState('toggleMic', { stage: 'done' });
    } catch (error) {
        console.error("Error accessing microphone: ", error);
        logMicrophoneState('toggleMic', { stage: 'error', message: error && error.message ? error.message : String(error) });
    }
}

/**
 * Returns current audio/video input devices.
 *
 * @returns {Promise<{audioInputs: MediaDeviceInfo[], videoInputs: MediaDeviceInfo[]}>}
 */
async function listInputDevices() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
        return {
            audioInputs: [],
            videoInputs: []
        };
    }

    const devices = await navigator.mediaDevices.enumerateDevices();
    return {
        audioInputs: devices.filter((device) => device.kind === 'audioinput'),
        videoInputs: devices.filter((device) => device.kind === 'videoinput')
    };
}

/**
 * Persists preferred microphone device and applies it to live track if needed.
 *
 * @param {string} deviceId
 * @returns {Promise<void>}
 */
async function setPreferredMicDevice(deviceId) {
    preferredMicDeviceId = deviceId || '';

    if (!micTrack || micTrack.readyState !== 'live') {
        return;
    }

    const wasEnabled = micTrack.enabled;
    const previousTrack = micTrack;
    const previousStream = micStream;
    const stream = await acquireMicStream();
    const [track] = stream.getAudioTracks();

    micStream = stream;
    micTrack = track;
    micTrack.enabled = wasEnabled;
    preferredMicDeviceId = getCurrentMicDeviceId() || preferredMicDeviceId;
    bindMicTrackEnded(micTrack);
    attachMicTrackToPeer();
    updateMicButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();

    if (previousTrack && previousTrack !== track && previousTrack.readyState === 'live') {
        previousTrack.stop();
    }
    if (previousStream && previousStream !== stream) {
        previousStream.getTracks().forEach((item) => item.stop());
    }
}

/**
 * Persists preferred camera device and applies it to live track if needed.
 *
 * @param {string} deviceId
 * @returns {Promise<void>}
 */
async function setPreferredCameraDevice(deviceId) {
    preferredCameraDeviceId = deviceId || '';

    if (!cameraTrack || cameraTrack.readyState !== 'live') {
        return;
    }

    await startCameraTrack(true);
}
