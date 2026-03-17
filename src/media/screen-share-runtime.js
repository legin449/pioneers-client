let screenShareAudioStream = null;
let screenShareAudioMuted = true;
let screenShareTransmissionPaused = false;

export function getScreenShareAudioStream() {
    return screenShareAudioStream;
}

export function setScreenShareAudioStream(stream) {
    screenShareAudioStream = stream || null;
}

export function isScreenShareAudioMuted() {
    return screenShareAudioMuted;
}

export function setScreenShareAudioMutedState(muted) {
    screenShareAudioMuted = Boolean(muted);
}

export function isScreenShareTransmissionPaused() {
    return screenShareTransmissionPaused;
}

export function setScreenShareTransmissionPausedState(paused) {
    screenShareTransmissionPaused = Boolean(paused);
}

export function getActiveScreenShareAudioTracks() {
    const tracks = [];
    const displayStream =
        window.AppRuntime?.state?.media?.displayStream || window.displayStream || null;

    if (displayStream && typeof displayStream.getAudioTracks === 'function') {
        tracks.push(...displayStream.getAudioTracks());
    }

    if (screenShareAudioStream && typeof screenShareAudioStream.getAudioTracks === 'function') {
        tracks.push(...screenShareAudioStream.getAudioTracks());
    }

    return Array.from(new Set(tracks.filter(Boolean)));
}

export function hasScreenShareAudioTrack() {
    return getActiveScreenShareAudioTracks().some((track) => track.readyState === 'live');
}
