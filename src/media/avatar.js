import {getCaller, getCallee} from '../features/auth/auth-state.js';
import { logMicrophoneState } from '../ui/app-status.js';
import { videoManager } from '../core/video-manager-runtime.js';
import { getLocalCameraDisplayTrack } from './camera-background.js';
import { getCameraStream, getCameraTrack, getMicTrack, setCameraStream } from './media-runtime.js';

const remoteAvatarNamesByStreamId = new Map();

function hasActiveCallRuntime() {
    return Boolean(window.AppRuntime?.state?.call?.activeCall);
}

function hasActiveLiveKitSession() {
    return Boolean(window.AppRuntime?.state?.livekit?.room);
}
/**
 * Returns first letter for current local user avatar.
 *
 * @returns {string}
 */
function getAvatarInitial() {
    const source = (getCaller() || "").trim();
    if (!source) return "?";
    return source[0].toUpperCase();
}

/**
 * Returns first letter for provided user name.
 *
 * @param {string} name - Username.
 * @returns {string}
 */
function getAvatarInitialByName(name) {
    const source = (name || '').trim();
    if (!source) return '?';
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
export function syncLocalAvatarTile() {
    const hasCallSession = Boolean(
        hasActiveLiveKitSession() ||
        hasActiveCallRuntime()
    );

    if (hasCallSession) {
        ensureLocalCameraTile();
        ensureVideoTrackForCameraTile();
    }

    const cameraTrack = getCameraTrack();
    const name = (getCaller() || "").trim();
    const isCameraEnabled = Boolean(cameraTrack && cameraTrack.readyState === 'live');
    const hasLocalCameraTile = Boolean(
        videoManager.streams.has("cameraVideo") ||
        videoManager.videoElements.has("cameraVideo")
    );
    const shouldShowAvatar = Boolean((hasCallSession || hasLocalCameraTile) && !isCameraEnabled);

    videoManager.setStreamAvatar(
        "cameraVideo",
        getAvatarInitial(),
        getAvatarColor(name || "user"),
        shouldShowAvatar
    );

    const localCameraVideo = videoManager.videoElements.get("cameraVideo");
    if (localCameraVideo) {
        localCameraVideo.classList.toggle('avatar-only', shouldShowAvatar);
    }
}

/**
 * Ensures local camera tile exists in the video manager.
 *
 * @returns {void}
 */
export function ensureLocalCameraTile() {
    let cameraStream = getCameraStream();
    if (!cameraStream) {
        cameraStream = new MediaStream();
        setCameraStream(cameraStream);
    }

    if (!videoManager.streams.has("cameraVideo")) {
        videoManager.addStream(cameraStream, "cameraVideo", {
            muted: true
        });
    }

    const localCameraVideo = videoManager.videoElements.get("cameraVideo");
    if (localCameraVideo) {
        localCameraVideo.volume = 0;
        localCameraVideo.muted = true;
    }
}

/**
 * Recreates local camera stream and rebinds it to the local camera tile.
 *
 * @returns {void}
 */
export function recreateLocalCameraStream() {
    const cameraTrack = getCameraTrack();
    const micTrack = getMicTrack();
    const previousStream = getCameraStream();
    const nextStream = new MediaStream();
    const liveCameraTrack = getLocalCameraDisplayTrack(
        cameraTrack && cameraTrack.readyState === 'live' ? cameraTrack : null
    );

    if (micTrack && micTrack.readyState === 'live') {
        nextStream.addTrack(micTrack);
    }
    if (liveCameraTrack && liveCameraTrack.readyState === 'live') {
        nextStream.addTrack(liveCameraTrack);
    }

    setCameraStream(nextStream);

    if (previousStream && previousStream !== nextStream) {
        previousStream.getTracks().forEach((track) => {
            previousStream.removeTrack(track);
            const isActiveSharedTrack = track === micTrack || track === cameraTrack || track === liveCameraTrack;
            if (!isActiveSharedTrack && track.readyState === 'live') {
                track.stop();
            }
        });
    }

    if (!videoManager.streams.has("cameraVideo")) {
        videoManager.addStream(nextStream, "cameraVideo", {
            muted: true
        });
        return;
    }

    videoManager.streams.set("cameraVideo", nextStream);
    const videoElement = videoManager.videoElements.get("cameraVideo");
    if (videoElement) {
        videoElement.srcObject = nextStream;
        videoElement.volume = 0;
        videoElement.muted = true;
        videoElement.play().catch(() => {});
    }
}

/**
 * Stops and disposes synthetic avatar video rendering resources.
 *
 * @returns {void}
 */
export function stopAvatarVideoTrack() {
    // Avatar fallback is now rendered as DOM overlay only.
}

/**
 * Returns whether a stream currently has at least one live video track.
 *
 * @param {MediaStream} stream
 * @returns {boolean}
 */
function hasLiveVideoTrack(stream) {
    return stream.getVideoTracks().some((track) => (
        track.readyState === 'live' && !track.muted && track.enabled !== false
    ));
}

function isCameraAvatarEligibleStreamId(streamId) {
    if (!streamId || streamId === 'cameraVideo' || streamId === 'displayVideo') {
        return false;
    }

    return streamId.endsWith('-camera');
}

function getRemoteAvatarNameForStream(streamId) {
    return remoteAvatarNamesByStreamId.get(streamId) || (getCallee() || 'peer').trim() || 'peer';
}

/**
 * Syncs avatar overlay state for all remote streams.
 *
 * @returns {void}
 */
function syncRemoteAvatarTiles() {
    videoManager.streams.forEach((stream, streamId) => {
        if (!stream || streamId === 'cameraVideo' || streamId === 'displayVideo') return;

        const remoteName = getRemoteAvatarNameForStream(streamId);
        const remoteInitial = getAvatarInitialByName(remoteName);
        const remoteColor = getAvatarColor(remoteName);

        if (!isCameraAvatarEligibleStreamId(streamId)) {
            videoManager.setStreamAvatar(streamId, remoteInitial, remoteColor, false);
            return;
        }

        const hasVideo = hasLiveVideoTrack(stream);
        const shouldShowAvatar = !hasVideo;

        videoManager.setStreamAvatar(streamId, remoteInitial, remoteColor, shouldShowAvatar);
    });
}

/**
 * Binds listeners that keep avatar state in sync for remote stream track changes.
 *
 * @param {MediaStream} stream - Remote media stream.
 * @returns {void}
 */
export function bindRemoteAvatarSync(stream) {
    if (!stream || remoteAvatarBoundStreams.has(stream)) {
        return;
    }

    const bindTrackEvents = (track) => {
        if (!track || remoteAvatarBoundTracks.has(track)) {
            return;
        }

        remoteAvatarBoundTracks.add(track);
        track.addEventListener('mute', syncRemoteAvatarTiles);
        track.addEventListener('unmute', syncRemoteAvatarTiles);
        track.addEventListener('ended', syncRemoteAvatarTiles);
    };

    remoteAvatarBoundStreams.add(stream);
    stream.getVideoTracks().forEach(bindTrackEvents);
    stream.addEventListener('addtrack', () => {
        stream.getVideoTracks().forEach(bindTrackEvents);
        syncRemoteAvatarTiles();
    });
    stream.addEventListener('removetrack', () => {
        syncRemoteAvatarTiles();
    });
    syncRemoteAvatarTiles();
}

/**
 * Clears cached remote camera state between call sessions.
 *
 * @returns {void}
 */
export function resetRemoteAvatarState() {
    remoteAvatarNamesByStreamId.clear();
    syncRemoteAvatarTiles();
}

export function setRemoteAvatarParticipant(streamId, participantIdentity) {
    if (!streamId) {
        return;
    }

    const normalizedIdentity = String(participantIdentity || '').trim();
    if (!normalizedIdentity) {
        remoteAvatarNamesByStreamId.delete(streamId);
    } else {
        remoteAvatarNamesByStreamId.set(streamId, normalizedIdentity);
    }

    syncRemoteAvatarTiles();
}

export function clearRemoteAvatarParticipant(streamId) {
    if (!streamId) {
        return;
    }

    remoteAvatarNamesByStreamId.delete(streamId);
    syncRemoteAvatarTiles();
}

/**
 * Ensures local camera stream contains only live camera video track.
 *
 * @returns {void}
 */
export function ensureVideoTrackForCameraTile() {
    ensureLocalCameraTile();

    const cameraTrack = getCameraTrack();
    const cameraStream = getCameraStream();
    if (!cameraStream) {
        return;
    }

    const liveCameraTrack = getLocalCameraDisplayTrack(
        cameraTrack && cameraTrack.readyState === 'live' ? cameraTrack : null
    );
    cameraStream.getVideoTracks().forEach((track) => {
        if (track !== liveCameraTrack) {
            cameraStream.removeTrack(track);
        }
    });

    if (liveCameraTrack && !cameraStream.getVideoTracks().includes(liveCameraTrack)) {
        cameraStream.addTrack(liveCameraTrack);
    }
}

/**
 * Keeps local microphone track attached to the local camera tile stream.
 *
 * @returns {void}
 */
export function syncMicTrackToLocalTile() {
    const micTrack = getMicTrack();
    const cameraStream = getCameraStream();
    if (!micTrack || micTrack.readyState !== 'live') {
        logMicrophoneState('syncMicTrackToLocalTile', { stage: 'skip-no-live-track' });
        return;
    }

    ensureLocalCameraTile();
    if (!cameraStream) {
        return;
    }

    if (!cameraStream.getAudioTracks().includes(micTrack)) {
        cameraStream.getAudioTracks().forEach((track) => {
            cameraStream.removeTrack(track);
        });
        cameraStream.addTrack(micTrack);
    }

    logMicrophoneState('syncMicTrackToLocalTile', { stage: 'sync-local-stream-only' });
}

/**
 * Keeps current local camera track attached to the local camera tile stream.
 *
 * @returns {void}
 */
export function syncCameraTrackToLocalTile() {
    const cameraTrack = getCameraTrack();
    const cameraStream = getCameraStream();
    if (!cameraStream) {
        return;
    }

    const trackToSend = getLocalCameraDisplayTrack(
        cameraTrack && cameraTrack.readyState === 'live' ? cameraTrack : null
    );
    if (!trackToSend || trackToSend.readyState !== 'live') {
        return;
    }

    ensureLocalCameraTile();

    if (!cameraStream.getVideoTracks().includes(trackToSend)) {
        cameraStream.getVideoTracks().forEach((track) => {
            if (track !== trackToSend) {
                cameraStream.removeTrack(track);
            }
        });
        cameraStream.addTrack(trackToSend);
    }
}

const remoteAvatarBoundStreams = new WeakSet();
const remoteAvatarBoundTracks = new WeakSet();
