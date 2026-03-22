import {updateMicButtonState, updateCameraButtonState} from './button-state.js';
import {syncCameraTrackToLocalTile, syncMicTrackToLocalTile, ensureLocalCameraTile, ensureVideoTrackForCameraTile, recreateLocalCameraStream, stopAvatarVideoTrack, syncLocalAvatarTile} from './avatar.js';
import { logMicrophoneState } from '../ui/app-status.js';
import { syncLiveKitLocalAudioTrack, syncLiveKitLocalVideoTrack } from '../features/call/livekit.js';
import { videoManager } from '../core/video-manager-runtime.js';
import { t } from '../ui/i18n.js';
import {
    clearLocalCameraBackground,
    disposeLocalCameraTrackPipeline,
    getLocalCameraBackgroundFileName,
    getLiveKitLocalCameraTrack,
    hasLocalCameraBackground,
    setLocalCameraBackgroundImage,
    supportsLocalCameraBackground,
    syncLocalCameraTrackPipeline
} from './camera-background.js';
import {
    getCameraStream,
    getCameraTrack,
    getMicStream,
    getMicTrack,
    setCameraTrack,
    setMicStream,
    setMicTrack
} from './media-runtime.js';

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

let cameraBackgroundMenu = null;
let cameraBackgroundFileInput = null;
let cameraTrack = getCameraTrack();
let micTrack = getMicTrack();
let cameraStream = getCameraStream();
let micStream = getMicStream();

function setCameraTrackRef(track) {
    cameraTrack = track || null;
    setCameraTrack(cameraTrack);
}

function setMicTrackRef(track) {
    micTrack = track || null;
    setMicTrack(micTrack);
}

function setMicStreamRef(stream) {
    micStream = stream || null;
    setMicStream(micStream);
}

function closeCameraBackgroundMenu() {
    if (!cameraBackgroundMenu) {
        return;
    }

    cameraBackgroundMenu.classList.remove('show');
}

function ensureCameraBackgroundMenu() {
    if (cameraBackgroundMenu) {
        return cameraBackgroundMenu;
    }

    const menu = document.createElement('div');
    menu.className = 'video-tile-context-menu';

    const meta = document.createElement('div');
    meta.className = 'video-tile-context-meta';
    menu.appendChild(meta);

    const chooseButton = document.createElement('button');
    chooseButton.type = 'button';
    chooseButton.className = 'video-tile-context-item';
    chooseButton.dataset.action = 'choose-background';
    chooseButton.textContent = t('video.chooseBackground');
    chooseButton.addEventListener('click', () => {
        closeCameraBackgroundMenu();
        ensureCameraBackgroundFileInput().click();
    });
    menu.appendChild(chooseButton);

    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.className = 'video-tile-context-item';
    clearButton.dataset.action = 'clear-background';
    clearButton.textContent = t('video.clearBackground');
    clearButton.addEventListener('click', async () => {
        closeCameraBackgroundMenu();
        await removeLocalCameraBackground();
    });
    menu.appendChild(clearButton);

    document.body.appendChild(menu);

    document.addEventListener('pointerdown', (event) => {
        if (!menu.classList.contains('show')) {
            return;
        }

        if (menu.contains(event.target)) {
            return;
        }

        closeCameraBackgroundMenu();
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeCameraBackgroundMenu();
        }
    });

    window.addEventListener('blur', closeCameraBackgroundMenu);
    window.addEventListener('resize', closeCameraBackgroundMenu);
    document.addEventListener('scroll', closeCameraBackgroundMenu, true);

    cameraBackgroundMenu = menu;
    return menu;
}

function ensureCameraBackgroundFileInput() {
    if (cameraBackgroundFileInput) {
        return cameraBackgroundFileInput;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.hidden = true;
    input.addEventListener('change', async () => {
        const [file] = Array.from(input.files || []);
        input.value = '';
        if (!file) {
            return;
        }

        try {
            await applyLocalCameraBackground(file);
        } catch (error) {
            console.error('Failed to apply local camera background:', error);
        }
    });

    document.body.appendChild(input);
    cameraBackgroundFileInput = input;
    return input;
}

async function syncLocalCameraOutput() {
    const liveCameraTrack = cameraTrack && cameraTrack.readyState === 'live' ? cameraTrack : null;
    await syncLocalCameraTrackPipeline(liveCameraTrack);
    recreateLocalCameraStream();
    syncMicTrackToLocalTile();
    ensureVideoTrackForCameraTile();
    syncCameraTrackToLocalTile();
    syncLocalAvatarTile();
}

async function applyLocalCameraBackground(file) {
    await setLocalCameraBackgroundImage(file);
    await syncLocalCameraOutput();
    await syncLiveKitLocalVideoTrack(getLiveKitLocalCameraTrack(cameraTrack));
}

async function removeLocalCameraBackground() {
    await clearLocalCameraBackground();
    await syncLocalCameraOutput();
    await syncLiveKitLocalVideoTrack(getLiveKitLocalCameraTrack(cameraTrack));
}

function openLocalCameraContextMenu(x, y) {
    const menu = ensureCameraBackgroundMenu();
    const supportsBackground = supportsLocalCameraBackground();
    const hasBackground = hasLocalCameraBackground();
    const backgroundName = getLocalCameraBackgroundFileName();
    const meta = menu.querySelector('.video-tile-context-meta');
    const chooseButton = menu.querySelector('[data-action="choose-background"]');
    const clearButton = menu.querySelector('[data-action="clear-background"]');

    if (meta) {
        meta.textContent = hasBackground && backgroundName
            ? backgroundName
            : t('video.backgroundNotSelected');
    }

    if (chooseButton) {
        chooseButton.disabled = !supportsBackground;
    }

    if (clearButton) {
        clearButton.disabled = !hasBackground;
    }

    menu.style.left = '0px';
    menu.style.top = '0px';
    menu.classList.add('show');

    const rect = menu.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    menu.style.left = `${Math.min(x, maxLeft)}px`;
    menu.style.top = `${Math.min(y, maxTop)}px`;
}

export function getCurrentMicDeviceId() {
    if (!micTrack || micTrack.readyState !== 'live') {
        return '';
    }

    const settings = micTrack.getSettings();
    return settings && settings.deviceId ? settings.deviceId : '';
}

export function getCurrentCameraDeviceId() {
    if (!cameraTrack || cameraTrack.readyState !== 'live') {
        return '';
    }

    const settings = cameraTrack.getSettings();
    return settings && settings.deviceId ? settings.deviceId : '';
}

export function getPreferredMicDeviceId() {
    return mediaDeviceState.preferredMicDeviceId;
}

export function getPreferredCameraDeviceId() {
    return mediaDeviceState.preferredCameraDeviceId;
}

function notifyMediaDeviceDropdownsUpdated() {
    const runtime = window.AppRuntime;
    if (!runtime || typeof runtime.emit !== 'function') {
        return;
    }

    runtime.emit('media:devices-changed', {
        updatedAt: Date.now()
    });
}

function bindMicTrackEnded(track) {
    track.addEventListener('ended', () => {
        if (micTrack !== track) {
            return;
        }

        if (cameraStream && cameraStream.getAudioTracks().includes(track)) {
            cameraStream.removeTrack(track);
        }

        setMicTrackRef(null);
        updateMicButtonState();
        notifyMediaDeviceDropdownsUpdated();
        void syncLiveKitLocalAudioTrack(null);
        logMicrophoneState('ensureMicTrack', { stage: 'track-ended' });
    });
}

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

export async function ensureMicTrack(startMuted = true) {
    logMicrophoneState('ensureMicTrack', { stage: 'start', startMuted });
    if (micTrack && micTrack.readyState === 'live') {
        if (startMuted) {
            micTrack.enabled = false;
        }
        syncMicTrackToLocalTile();
        updateMicButtonState();
        await syncLiveKitLocalAudioTrack(micTrack);
        logMicrophoneState('ensureMicTrack', { stage: 'reuse-live-track', startMuted });
        return micTrack;
    }

    const stream = await acquireMicStream();

    if (micStream && micStream !== stream) {
        micStream.getTracks().forEach((track) => track.stop());
    }
    setMicStreamRef(stream);
    setMicTrackRef(stream.getAudioTracks()[0]);
    micTrack.enabled = !startMuted;
    mediaDeviceState.preferredMicDeviceId = getCurrentMicDeviceId() || mediaDeviceState.preferredMicDeviceId;
    syncMicTrackToLocalTile();
    updateMicButtonState();
    notifyMediaDeviceDropdownsUpdated();
    await syncLiveKitLocalAudioTrack(micTrack);
    logMicrophoneState('ensureMicTrack', { stage: 'acquired-track', startMuted });

    bindMicTrackEnded(micTrack);

    return micTrack;
}

export async function ensureMicStartsMuted() {
    if (!micTrack || micTrack.readyState !== 'live') {
        return;
    }

    micTrack.enabled = false;
    syncMicTrackToLocalTile();
    updateMicButtonState();
    syncLocalAvatarTile();
    await syncLiveKitLocalAudioTrack(micTrack);
    logMicrophoneState('ensureMicStartsMuted', { stage: 'done' });
}

export async function startCameraTrack(forceRestart = false) {
    if (!forceRestart && cameraTrack && cameraTrack.readyState === 'live') {
        updateCameraButtonState();
        return;
    }

    const previousTrack = cameraTrack;
    const stream = await acquireCameraStream();

    const [track] = stream.getVideoTracks();
    setCameraTrackRef(track);
    mediaDeviceState.preferredCameraDeviceId = getCurrentCameraDeviceId() || mediaDeviceState.preferredCameraDeviceId;
    const liveKitCameraTrack = await syncLocalCameraTrackPipeline(cameraTrack);
    ensureLocalCameraTile();
    recreateLocalCameraStream();
    syncMicTrackToLocalTile();
    stopAvatarVideoTrack();
    ensureVideoTrackForCameraTile();
    syncCameraTrackToLocalTile();
    updateCameraButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();
    await syncLiveKitLocalVideoTrack(liveKitCameraTrack);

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

export function stopCameraTrack() {
    if (cameraTrack && cameraTrack.readyState === 'live') {
        cameraTrack.stop();
    }
    setCameraTrackRef(null);
    void disposeLocalCameraTrackPipeline();
    recreateLocalCameraStream();
    syncMicTrackToLocalTile();
    ensureVideoTrackForCameraTile();
    updateCameraButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();
    void syncLiveKitLocalVideoTrack(null);
}

export function cleanupLocalMedia() {
    logMicrophoneState('cleanupLocalMedia', { stage: 'start' });
    if (cameraTrack) {
        cameraTrack.stop();
        setCameraTrackRef(null);
    }
    if (micTrack) {
        micTrack.stop();
        setMicTrackRef(null);
    }

    stopAvatarVideoTrack();
    void disposeLocalCameraTrackPipeline();

    if (cameraStream) {
        cameraStream.getTracks().forEach((track) => cameraStream.removeTrack(track));
    }
    if (micStream) {
        micStream.getTracks().forEach((track) => track.stop());
        setMicStreamRef(null);
    }

    updateMicButtonState();
    updateCameraButtonState();
    syncLocalAvatarTile();
    notifyMediaDeviceDropdownsUpdated();
    void syncLiveKitLocalAudioTrack(null);
    void syncLiveKitLocalVideoTrack(null);
    logMicrophoneState('cleanupLocalMedia', { stage: 'done' });
}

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

    setMicStreamRef(stream);
    setMicTrackRef(track);
    micTrack.enabled = wasEnabled;
    mediaDeviceState.preferredMicDeviceId = getCurrentMicDeviceId() || mediaDeviceState.preferredMicDeviceId;
    bindMicTrackEnded(micTrack);
    syncMicTrackToLocalTile();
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

export async function setPreferredCameraDevice(deviceId) {
    mediaDeviceState.preferredCameraDeviceId = deviceId || '';

    if (!cameraTrack || cameraTrack.readyState !== 'live') {
        return;
    }

    await startCameraTrack(true);
}

videoManager.registerStreamContextMenuHandler('cameraVideo', ({ clientX, clientY }) => {
    openLocalCameraContextMenu(clientX, clientY);
});
