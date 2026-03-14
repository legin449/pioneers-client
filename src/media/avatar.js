import {Caller, Callee} from '../auth-state.js';
import { logMicrophoneState } from '../ui/app-status.js';
import { videoManager } from '../core/video-manager-runtime.js';

function getCurrentPeerConnection() {
    return window.AppRuntime?.state?.webrtc?.pc || window.pc || null;
}

function hasLegacyActiveCall() {
    return Boolean(window.AppRuntime?.state?.call?.activeCall || window.activeCall);
}

function hasActiveLiveKitSession() {
    return Boolean(window.AppRuntime?.state?.livekit?.room || window.livekitRoom);
}

function sendAppSignal(type, data, to) {
    if (typeof window !== 'undefined' && typeof window.sendCallSignal === 'function') {
        return window.sendCallSignal(type, data, to);
    }

    return false;
}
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
    const pc = getCurrentPeerConnection();
    const hasCallSession = Boolean(
        hasActiveLiveKitSession() ||
        hasLegacyActiveCall() ||
        (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState))
    );

    if (hasCallSession) {
        ensureLocalCameraTile();
        ensureVideoTrackForCameraTile();
    }

    const name = (Caller || "").trim();
    const isCameraEnabled = Boolean(cameraTrack && cameraTrack.readyState === 'live');

    videoManager.setStreamAvatar(
        "cameraVideo",
        getAvatarInitial(),
        getAvatarColor(name || "user"),
        hasCallSession && !isCameraEnabled
    );

    syncLocalCameraStateToPeer(hasCallSession, isCameraEnabled);
}

/**
 * Sends current local camera state to remote peer to keep avatar fallback in sync.
 *
 * @param {boolean} hasCallSession - Whether call session is active.
 * @param {boolean} isCameraEnabled - Current local camera enabled state.
 * @returns {void}
 */
function syncLocalCameraStateToPeer(hasCallSession, isCameraEnabled) {
    if (!hasCallSession || !Callee) {
        avatarState.lastSentCameraEnabledState = null;
        avatarState.lastSentCameraStatePeer = null;
        return;
    }

    if (avatarState.lastSentCameraStatePeer === Callee && avatarState.lastSentCameraEnabledState === isCameraEnabled) {
        return;
    }

    const sent = sendAppSignal('media_state', { cameraEnabled: isCameraEnabled }, Callee);
    if (sent) {
        avatarState.lastSentCameraStatePeer = Callee;
        avatarState.lastSentCameraEnabledState = isCameraEnabled;
    } else {
        avatarState.lastSentCameraStatePeer = null;
        avatarState.lastSentCameraEnabledState = null;
    }
}

/**
 * Ensures local camera tile exists in the video manager.
 *
 * @returns {void}
 */
export function ensureLocalCameraTile() {
    if (!cameraStream) {
        cameraStream = new MediaStream();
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
    const previousStream = cameraStream;
    const nextStream = new MediaStream();

    if (micTrack && micTrack.readyState === 'live') {
        nextStream.addTrack(micTrack);
    }
    if (cameraTrack && cameraTrack.readyState === 'live') {
        nextStream.addTrack(cameraTrack);
    }

    cameraStream = nextStream;

    if (previousStream && previousStream !== nextStream) {
        previousStream.getTracks().forEach((track) => {
            previousStream.removeTrack(track);
            const isActiveSharedTrack = track === micTrack || track === cameraTrack;
            if (!isActiveSharedTrack && track.readyState === 'live') {
                track.stop();
            }
        });
    }

    if (!videoManager.streams.has("cameraVideo")) {
        videoManager.addStream(cameraStream, "cameraVideo", {
            muted: true
        });
        return;
    }

    videoManager.streams.set("cameraVideo", cameraStream);
    const videoElement = videoManager.videoElements.get("cameraVideo");
    if (videoElement) {
        videoElement.srcObject = cameraStream;
        videoElement.volume = 0;
        videoElement.muted = true;
        videoElement.play().catch(() => {});
    }
}

/**
 * Checks whether there is an active or in-progress call session.
 *
 * @returns {boolean}
 */
function hasCallSessionNow() {
    const pc = getCurrentPeerConnection();
    return Boolean(
        hasActiveLiveKitSession() ||
        hasLegacyActiveCall() ||
        (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState))
    );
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
        track.readyState === 'live' && !track.muted
    ));
}

/**
 * Syncs avatar overlay state for all remote streams.
 *
 * @returns {void}
 */
function syncRemoteAvatarTiles() {
    const remoteName = (Callee || 'peer').trim() || 'peer';
    const remoteInitial = getAvatarInitialByName(remoteName);
    const remoteColor = getAvatarColor(remoteName);

    videoManager.streams.forEach((stream, streamId) => {
        if (!stream || streamId === 'cameraVideo' || streamId === 'displayVideo') return;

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

    remoteAvatarBoundStreams.add(stream);
    stream.addEventListener('addtrack', () => {
        syncRemoteAvatarTiles();
    });
    stream.addEventListener('removetrack', () => {
        syncRemoteAvatarTiles();
    });
}

/**
 * Applies remote camera state update received from signaling.
 *
 * @param {boolean} cameraEnabled - Remote camera flag.
 * @returns {void}
 */
export function setRemoteCameraEnabled(cameraEnabled) {
    avatarState.remoteCameraEnabled = Boolean(cameraEnabled);
    syncRemoteAvatarTiles();
}

/**
 * Clears cached remote camera state between call sessions.
 *
 * @returns {void}
 */
export function resetRemoteAvatarState() {
    avatarState.remoteCameraEnabled = null;
    avatarState.lastSentCameraEnabledState = null;
    avatarState.lastSentCameraStatePeer = null;
}

/**
 * Ensures local camera stream contains only live camera video track.
 *
 * @returns {void}
 */
export function ensureVideoTrackForCameraTile() {
    ensureLocalCameraTile();

    const liveCameraTrack = cameraTrack && cameraTrack.readyState === 'live' ? cameraTrack : null;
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
 * Attaches local microphone track to peer connection sender.
 *
 * @returns {void}
 */
export function attachMicTrackToPeer() {
    const pc = getCurrentPeerConnection();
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
        pc.removeTrack(micSender);
        micSender = null;
        logMicrophoneState('attachMicTrackToPeer', { stage: 'recreate-sender' });
    }

    micSender = pc.addTrack(micTrack, cameraStream);
    logMicrophoneState('attachMicTrackToPeer', { stage: 'add-sender' });
}

/**
 * Attaches currently active local video track to peer connection sender.
 *
 * @returns {void}
 */
export function attachCameraTrackToPeer() {
    const pc = getCurrentPeerConnection();
    const trackToSend = cameraTrack && cameraTrack.readyState === 'live' ? cameraTrack : null;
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
        pc.removeTrack(cameraSender);
        cameraSender = null;
    }

    cameraSender = pc.addTrack(trackToSend, cameraStream);
}

const avatarState = {
    lastSentCameraEnabledState: null,
    lastSentCameraStatePeer: null,
    remoteCameraEnabled: null
};
const remoteAvatarBoundStreams = new WeakSet();
