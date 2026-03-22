function getRuntimeMediaState() {
    return window.AppRuntime?.state?.media || null;
}

export function getMicTrack() {
    return getRuntimeMediaState()?.micTrack || null;
}

export function setMicTrack(track) {
    const mediaState = getRuntimeMediaState();
    if (!mediaState) {
        return;
    }
    mediaState.micTrack = track || null;
}

export function getCameraTrack() {
    return getRuntimeMediaState()?.cameraTrack || null;
}

export function setCameraTrack(track) {
    const mediaState = getRuntimeMediaState();
    if (!mediaState) {
        return;
    }
    mediaState.cameraTrack = track || null;
}

export function getMicStream() {
    return getRuntimeMediaState()?.micStream || null;
}

export function setMicStream(stream) {
    const mediaState = getRuntimeMediaState();
    if (!mediaState) {
        return;
    }
    mediaState.micStream = stream || null;
}

export function getCameraStream() {
    return getRuntimeMediaState()?.cameraStream || null;
}

export function setCameraStream(stream) {
    const mediaState = getRuntimeMediaState();
    if (!mediaState) {
        return;
    }
    mediaState.cameraStream = stream || null;
}

export function getDisplayStream() {
    return getRuntimeMediaState()?.displayStream || null;
}

export function setDisplayStream(stream) {
    const mediaState = getRuntimeMediaState();
    if (!mediaState) {
        return;
    }
    mediaState.displayStream = stream || null;
}

export function getQuickMuteSnapshot() {
    return getRuntimeMediaState()?.quickMuteSnapshot || null;
}

export function setQuickMuteSnapshot(snapshot) {
    const mediaState = getRuntimeMediaState();
    if (!mediaState) {
        return;
    }
    mediaState.quickMuteSnapshot = snapshot || null;
}
