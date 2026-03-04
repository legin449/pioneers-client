/**
 * Returns first letter for current local user avatar.
 *
 * @returns {string}
 */
function getAvatarInitial() {
    const source = (Caller || "").trim();
    if (!source) return "?";
    return source[0].toUpperCase();
}

/**
 * Deterministically picks avatar color from a palette by name hash.
 *
 * @param {string} name - Seed string.
 * @returns {string}
 */
function getAvatarColor(name) {
    const palette = ["#EE6A59", "#F9AC67", "#4CAF50", "#3F51B5", "#009688", "#795548"];
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) {
        hash = (hash * 31 + name.charCodeAt(i)) | 0;
    }
    return palette[Math.abs(hash) % palette.length];
}

/**
 * Updates local camera tile avatar/video representation based on call state.
 *
 * @returns {void}
 */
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

/**
 * Ensures local camera tile exists in the video manager.
 *
 * @returns {void}
 */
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

/**
 * Checks whether there is an active or in-progress call session.
 *
 * @returns {boolean}
 */
function hasCallSessionNow() {
    return Boolean(activeCall || (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState)));
}

/**
 * Returns currently active local video track (camera first, avatar fallback).
 *
 * @returns {MediaStreamTrack|null}
 */
function getActiveVideoTrack() {
    if (cameraTrack && cameraTrack.readyState === 'live') return cameraTrack;
    if (avatarVideoTrack && avatarVideoTrack.readyState === 'live') return avatarVideoTrack;
    return null;
}

/**
 * Renders a generated avatar frame to the offscreen canvas.
 *
 * @returns {void}
 */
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

/**
 * Starts synthetic avatar video track from canvas rendering.
 *
 * @returns {MediaStreamTrack|undefined}
 */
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

/**
 * Stops and disposes synthetic avatar video rendering resources.
 *
 * @returns {void}
 */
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

/**
 * Ensures local camera stream contains the desired video track and is sent to peer.
 *
 * @returns {void}
 */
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

/**
 * Attaches local microphone track to peer connection sender.
 *
 * @returns {void}
 */
function attachMicTrackToPeer() {
    if (!pc || !micTrack || micTrack.readyState !== 'live') {
        logMicrophoneState('attachMicTrackToPeer', { stage: 'skip-no-live-track-or-pc' });
        return;
    }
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
                logMicrophoneState('attachMicTrackToPeer', { stage: 'replace-failed', message: error && error.message ? error.message : String(error) });
            });
            logMicrophoneState('attachMicTrackToPeer', { stage: 'replace-track' });
        }
        logMicrophoneState('attachMicTrackToPeer', { stage: 'reuse-sender' });
        return;
    }

    micSender = pc.addTrack(micTrack, cameraStream);
    logMicrophoneState('attachMicTrackToPeer', { stage: 'add-sender' });
}

/**
 * Attaches currently active local video track to peer connection sender.
 *
 * @returns {void}
 */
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
