import {updateMicButtonState, updateCameraButtonState} from './button-state.js';
import {attachCameraTrackToPeer, attachMicTrackToPeer, ensureLocalCameraTile, ensureVideoTrackForCameraTile, recreateLocalCameraStream, stopAvatarVideoTrack, syncLocalAvatarTile} from './avatar.js';
import { logMicrophoneState } from '../ui/app-status.js';
import { syncLiveKitLocalAudioTrack, syncLiveKitLocalVideoTrack } from '../features/call/livekit.js';
const DEFAULT_MIC_CONSTRAINTS = {
    echoCancellation: true,
    noiseSuppression: true
};

const DEFAULT_CAMERA_CONSTRAINTS = {
    width: 1920,
    height: 1080,
    frameRate: { ideal: 60 }
};

const mediaDeviceState = {
    preferredMicDeviceId: '',
    preferredCameraDeviceId: ''
};

/**
 * Returns active microphone device id from current track settings.
 *
 * @returns {string}
 */
export function getCurrentMicDeviceId() {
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
export function getCurrentCameraDeviceId() {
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
export function getPreferredMicDeviceId() {
    return mediaDeviceState.preferredMicDeviceId;
}

/**
 * Returns preferred camera device selected in UI.
 *
 * @returns {string}
 */
export function getPreferredCameraDeviceId() {
    return mediaDeviceState.preferredCameraDeviceId;
}

/**
 * Triggers UI refresh for media device dropdowns if controls are mounted.
 *
 * @returns {void}
 */
function notifyMediaDeviceDropdownsUpdated() {
    if (typeof window !== 'undefined' && typeof window.refreshMediaDeviceDropdowns === 'function') {
        window.refreshMediaDeviceDropdowns().catch(() => {});
    }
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
        void syncLiveKitLocalAudioTrack(null);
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

    if (mediaDeviceState.preferredMicDeviceId) {
        audioConstraints.deviceId = { exact: mediaDeviceState.preferredMicDeviceId };
    }

    try {
        return await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: audioConstraints
        });
    } catch (error) {
        const canFallback = Boolean(mediaDeviceState.preferredMicDeviceId)
            && (error.name === 'OverconstrainedError' || error.name === 'NotFoundError');

        if (!canFallback) {
            throw error;
        }

        mediaDeviceState.preferredMicDeviceId = '';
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

    if (mediaDeviceState.preferredCameraDeviceId) {
        videoConstraints.deviceId = { exact: mediaDeviceState.preferredCameraDeviceId };
    }

    try {
        return await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false
        });
    } catch (error) {
        const canFallback = Boolean(mediaDeviceState.preferredCameraDeviceId)
            && (error.name === 'OverconstrainedError' || error.name === 'NotFoundError');

        if (!canFallback) {
            throw error;
        }

        mediaDeviceState.preferredCameraDeviceId = '';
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
export async function ensureMicTrack(startMuted = true) {
    logMicrophoneState('ensureMicTrack', { stage: 'start', startMuted });
    if (micTrack && micTrack.readyState === 'live') {
        if (startMuted) {
            micTrack.enabled = false;
        }
        attachMicTrackToPeer();
        updateMicButtonState();
        await syncLiveKitLocalAudioTrack(micTrack);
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
    mediaDeviceState.preferredMicDeviceId = getCurrentMicDeviceId() || mediaDeviceState.preferredMicDeviceId;
    attachMicTrackToPeer();
    updateMicButtonState();
    notifyMediaDeviceDropdownsUpdated();
    await syncLiveKitLocalAudioTrack(micTrack);
    logMicrophoneState('ensureMicTrack', { stage: 'acquired-track', startMuted });

    bindMicTrackEnded(micTrack);

    return micTrack;
}

/**
 * Forces current microphone track into muted state and syncs it to LiveKit/UI.
 *
 * @returns {Promise<void>}
 */
export async function ensureMicStartsMuted() {
    if (!micTrack || micTrack.readyState !== 'live') {
        return;
    }

    micTrack.enabled = false;
    attachMicTrackToPeer();
    updateMicButtonState();
    syncLocalAvatarTile();
    await syncLiveKitLocalAudioTrack(micTrack);
    logMicrophoneState('ensureMicStartsMuted', { stage: 'done' });
}

/**
 * Starts local camera track and binds it to the local tile and LiveKit sync.
 *
 * @returns {Promise<void>}
 */
export async function startCameraTrack(forceRestart = false) {
    if (!forceRestart && cameraTrack && cameraTrack.readyState === 'live') {
        updateCameraButtonState();
        return;
    }

    const previousTrack = cameraTrack;
    const stream = await acquireCameraStream();

    const [track] = stream.getVideoTracks();
    cameraTrack = track;
    mediaDeviceState.preferredCameraDeviceId = getCurrentCameraDeviceId() || mediaDeviceState.preferredCameraDeviceId;
    ensureLocalCameraTile();
    recreateLocalCameraStream();
    attachMicTrackToPeer();
    stopAvatarVideoTrack();
    ensureVideoTrackForCameraTile();
    attachCameraTrackToPeer();
    updateCameraButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();
    await syncLiveKitLocalVideoTrack(cameraTrack);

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
    cameraSender = null;

    if (cameraTrack && cameraTrack.readyState === 'live') {
        cameraTrack.stop();
    }
    cameraTrack = null;
    recreateLocalCameraStream();
    attachMicTrackToPeer();
    ensureVideoTrackForCameraTile();
    updateCameraButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();
    void syncLiveKitLocalVideoTrack(null);
}

/**
 * Stops and cleans up all local media resources and senders.
 *
 * @returns {void}
 */
export function cleanupLocalMedia() {
    logMicrophoneState('cleanupLocalMedia', { stage: 'start' });
    if (cameraTrack) {
        cameraTrack.stop();
        cameraTrack = null;
    }
    if (micTrack) {
        micTrack.stop();
        micTrack = null;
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
    void syncLiveKitLocalAudioTrack(null);
    void syncLiveKitLocalVideoTrack(null);
    logMicrophoneState('cleanupLocalMedia', { stage: 'done' });
}

/**
 * Toggles local camera track on/off.
 *
 * @returns {Promise<void>}
 */
export async function toggleCam() {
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
export async function toggleMic() {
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
        await syncLiveKitLocalAudioTrack(micTrack);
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
export async function listInputDevices() {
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
export async function setPreferredMicDevice(deviceId) {
    mediaDeviceState.preferredMicDeviceId = deviceId || '';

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
    mediaDeviceState.preferredMicDeviceId = getCurrentMicDeviceId() || mediaDeviceState.preferredMicDeviceId;
    bindMicTrackEnded(micTrack);
    attachMicTrackToPeer();
    updateMicButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();
    await syncLiveKitLocalAudioTrack(micTrack);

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
export async function setPreferredCameraDevice(deviceId) {
    mediaDeviceState.preferredCameraDeviceId = deviceId || '';

    if (!cameraTrack || cameraTrack.readyState !== 'live') {
        return;
    }

    await startCameraTrack(true);
}
