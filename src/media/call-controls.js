import {
    callButton,
    streamButton,
    cameraButton,
    endCall,
    quickMuteAllButton,
    micButton,
    screenShareAudioMuteButton,
    buttons,
    streamProfileTrigger,
    streamProfileDropdown,
    streamPresetTrigger,
    streamPresetDropdown,
    streamFpsTrigger,
    streamFpsDropdown,
    micDeviceTrigger,
    micDeviceDropdown,
    cameraDeviceTrigger,
    cameraDeviceDropdown,
} from '../ui/dom-elements.js';
import { setVideoPanelVisible } from '../ui/dom-elements.js';
import {
    beginScreenShareStartPending,
    finishScreenShareStartPending,
    isCurrentScreenShareStartAttempt,
    updateMicButtonState,
    updateCameraButtonState,
    updateStreamButtonState,
    updateScreenShareAudioMuteButtonState,
    updateQuickMuteAllButtonState,
} from './button-state.js';
import { syncLocalAvatarTile, ensureLocalCameraTile } from './avatar.js';
import {
    listInputDevices,
    getCurrentMicDeviceId,
    getCurrentCameraDeviceId,
    getPreferredMicDeviceId,
    getPreferredCameraDeviceId,
    ensureMicTrack,
    ensureMicStartsMuted,
    setPreferredMicDevice,
    setPreferredCameraDevice,
    toggleMic,
    toggleCam,
    startCameraTrack,
    stopCameraTrack,
} from './local-tracks.js';
import {
    getScreenShareResolutionPresets,
    getScreenShareFpsPresets,
    getScreenShareQualityProfiles,
    getSelectedScreenShareQualityProfileId,
    getSelectedScreenShareQualityProfileLabel,
    getSelectedScreenShareResolutionId,
    getSelectedScreenShareFps,
    getScreenShareSettings,
    setSelectedScreenShareQualityProfileId,
    setSelectedScreenShareResolutionId,
    setSelectedScreenShareFps,
} from './button-state.js';
import { logMicrophoneState } from '../ui/app-status.js';
import {
    getActiveScreenShareAudioTracks,
    getScreenShareAudioStream,
    hasScreenShareAudioTrack,
    isScreenShareAudioMuted,
    setScreenShareAudioMutedState,
    setScreenShareAudioStream,
    setScreenShareTransmissionPausedState,
} from './screen-share-runtime.js';
import { VIDEO_MANAGER_LAYOUT_EVENT_NAME } from '../features/call/videoManager.js';
import { getCallee } from '../features/auth/auth-state.js';
import { sendSignalPayload } from '../features/presence/signal-transport.js';
import {
    leaveLiveKitCall,
    publishLiveKitScreenShareStream,
    startLiveKitScreenShare,
    startOutgoingLiveKitCall,
    stopLiveKitScreenShare,
    syncLiveKitScreenShareAudioMuted,
    getActiveLiveKitRoom,
} from '../features/call/livekit.js';
import { t } from '../ui/i18n.js';

const APP_NAME = 'pioneers-client';
const LIVEKIT_SCREEN_SHARE_EVENT_NAME = 'livekit:screen-share-preview-updated';
const SCREENSHARE_SINK_LABEL = `${APP_NAME}_stream_sink`;
const SCREENSHARE_SOURCE_LABEL = `${APP_NAME}_stream_source`;
const SCREENSHARE_AUDIO_DEVICE_LOOKUP_ATTEMPTS = 12;
const SCREENSHARE_AUDIO_DEVICE_LOOKUP_RETRY_DELAY_MS = 200;
let screenShareFocusSyncPromise = Promise.resolve();

function isLinuxPlatform() {
    const platform =
        (navigator.userAgentData && navigator.userAgentData.platform) ||
        navigator.platform ||
        navigator.userAgent ||
        '';

    return /linux/i.test(platform);
}

function buildDisplayMediaConstraints(settings, includeOwnAudioRestriction = true) {
    const constraints = {
        audio: false,
        video: {
            width: settings.width,
            height: settings.height,
            frameRate: { ideal: settings.fps },
        },
    };

    if (!isLinuxPlatform()) {
        return constraints;
    }

    constraints.audio = includeOwnAudioRestriction ? { restrictOwnAudio: true } : true;

    return constraints;
}

function shouldRetryWithoutRestrictOwnAudio(error) {
    const unsupportedErrorNames = ['NotSupportedError', 'OverconstrainedError', 'TypeError'];
    return isLinuxPlatform() && unsupportedErrorNames.includes(error && error.name);
}

async function getDisplayMediaWithLinuxAudioFallback(settings) {
    try {
        return await navigator.mediaDevices.getDisplayMedia(
            buildDisplayMediaConstraints(settings, true)
        );
    } catch (error) {
        if (!shouldRetryWithoutRestrictOwnAudio(error)) {
            throw error;
        }

        console.warn(
            'Screen share audio restriction is not supported, fallback to Linux system audio capture.',
            error
        );
        return navigator.mediaDevices.getDisplayMedia(
            buildDisplayMediaConstraints(settings, false)
        );
    }
}

function getCurrentCallee() {
    return getCallee();
}

function sendAppSignal(type, data, to) {
    return sendSignalPayload(type, data, to);
}

function hasActiveLiveKitSession() {
    return Boolean(window.AppRuntime?.state?.livekit?.room);
}

function hasActiveCallRuntime() {
    return Boolean(window.AppRuntime?.state?.call?.activeCall);
}

function callCallSessionApi(methodName, ...args) {
    if (typeof window === 'undefined') {
        return undefined;
    }

    const method = window[methodName];
    if (typeof method !== 'function') {
        return undefined;
    }

    return method(...args);
}

function setScreenShareNoticeVisible(visible) {
    if (typeof videoManager.setStreamNotice !== 'function') {
        return;
    }

    videoManager.setStreamNotice('displayVideo', t('video.paused'), visible);
}

function stopDisplayStreamTracks(stream) {
    if (!stream || typeof stream.getTracks !== 'function') {
        return;
    }

    stream.getTracks().forEach((track) => {
        if (track?.readyState === 'live') {
            track.stop();
        }
    });
}

function isScreenShareFocused() {
    if (typeof videoManager.getFocusedStreamId === 'function') {
        return videoManager.getFocusedStreamId() === 'displayVideo';
    }

    if (videoManager.layoutMode === 'pip') {
        return videoManager.mainVideoId === 'displayVideo';
    }

    if (videoManager.tileElements?.size === 1) {
        return Array.from(videoManager.tileElements.keys())[0] === 'displayVideo';
    }

    return false;
}

async function applyScreenShareFocusOptimization() {
    const hasScreenShare = videoManager.streams.has('displayVideo');
    if (!hasScreenShare) {
        setScreenShareTransmissionPausedState(false);
        setScreenShareNoticeVisible(false);
        if (typeof videoManager.setStreamRenderingSuspended === 'function') {
            videoManager.setStreamRenderingSuspended('displayVideo', false);
        }
        updateStreamButtonState();
        updateScreenShareAudioMuteButtonState();
        return;
    }

    const shouldPause = !isScreenShareFocused();
    setScreenShareTransmissionPausedState(shouldPause);
    setScreenShareNoticeVisible(shouldPause);
    if (typeof videoManager.setStreamRenderingSuspended === 'function') {
        videoManager.setStreamRenderingSuspended('displayVideo', shouldPause);
    }
    updateStreamButtonState();
    updateScreenShareAudioMuteButtonState();
}

function queueScreenShareFocusOptimizationSync() {
    screenShareFocusSyncPromise = screenShareFocusSyncPromise
        .catch(() => {})
        .then(() => applyScreenShareFocusOptimization());

    return screenShareFocusSyncPromise;
}

function applyScreenShareAudioMuteState() {
    const shouldEnableAudio = !isScreenShareAudioMuted();
    getActiveScreenShareAudioTracks().forEach((track) => {
        track.enabled = shouldEnableAudio;
    });
    void syncLiveKitScreenShareAudioMuted(isScreenShareAudioMuted());
    updateScreenShareAudioMuteButtonState();
}

function setScreenShareAudioMuted(nextMuted) {
    setScreenShareAudioMutedState(nextMuted);
    applyScreenShareAudioMuteState();
}

function toggleScreenShareAudioMute() {
    setScreenShareAudioMuted(!isScreenShareAudioMuted());
}

function getAudioRouterBridge() {
    if (
        typeof window !== 'undefined' &&
        window.appBridge &&
        typeof window.appBridge.invoke === 'function'
    ) {
        return window.appBridge;
    }

    if (
        typeof globalThis !== 'undefined' &&
        globalThis.appBridge &&
        typeof globalThis.appBridge.invoke === 'function'
    ) {
        return globalThis.appBridge;
    }

    return null;
}

async function startAudioRouterForScreenShare() {
    const appBridge = getAudioRouterBridge();
    if (!appBridge) {
        return true;
    }

    try {
        await appBridge.invoke('audio-router:start', {
            virtualSinkName: SCREENSHARE_SINK_LABEL,
            virtualMicName: SCREENSHARE_SOURCE_LABEL,
        });
        return true;
    } catch (error) {
        console.error('Failed to start native audio router for screen share:', error);
        return false;
    }
}

async function stopAudioRouterForScreenShare() {
    const appBridge = getAudioRouterBridge();
    if (!appBridge) {
        return true;
    }

    try {
        await appBridge.invoke('audio-router:stop');
        return true;
    } catch (error) {
        console.error('Failed to stop native audio router for screen share:', error);
        return false;
    }
}

function hasMediaDevicesApi() {
    return Boolean(
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.enumerateDevices === 'function' &&
        typeof navigator.mediaDevices.getUserMedia === 'function'
    );
}

function delay(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

function normalizeDeviceLabel(label) {
    return String(label || '')
        .trim()
        .toLowerCase();
}

function findScreenShareSourceDevice(devices) {
    const targetLabel = normalizeDeviceLabel(SCREENSHARE_SOURCE_LABEL);
    const audioInputs = devices.filter((device) => device && device.kind === 'audioinput');

    const exactMatch = audioInputs.find(
        (device) => normalizeDeviceLabel(device.label) === targetLabel
    );
    if (exactMatch) {
        return exactMatch;
    }

    return (
        audioInputs.find((device) => normalizeDeviceLabel(device.label).includes(targetLabel)) ||
        null
    );
}

async function resolveScreenShareSourceDeviceId() {
    if (!hasMediaDevicesApi()) {
        return '';
    }

    for (let attempt = 0; attempt < SCREENSHARE_AUDIO_DEVICE_LOOKUP_ATTEMPTS; attempt += 1) {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const sourceDevice = findScreenShareSourceDevice(devices);
            if (sourceDevice && sourceDevice.deviceId) {
                return sourceDevice.deviceId;
            }

            if (attempt === SCREENSHARE_AUDIO_DEVICE_LOOKUP_ATTEMPTS - 1) {
                const audioInputLabels = devices
                    .filter((device) => device && device.kind === 'audioinput')
                    .map((device) => device.label || '(hidden-label)');
                console.warn(
                    `Screen share source "${SCREENSHARE_SOURCE_LABEL}" was not found in audio inputs:`,
                    audioInputLabels
                );
            }
        } catch (error) {
            console.warn('Failed to enumerate devices for screen share audio source:', error);
            return '';
        }

        if (attempt < SCREENSHARE_AUDIO_DEVICE_LOOKUP_ATTEMPTS - 1) {
            await delay(SCREENSHARE_AUDIO_DEVICE_LOOKUP_RETRY_DELAY_MS);
        }
    }

    return '';
}

async function acquireScreenShareVirtualAudioStream() {
    const deviceId = await resolveScreenShareSourceDeviceId();
    if (!deviceId || !hasMediaDevicesApi()) {
        return null;
    }

    const preferredConstraints = {
        video: false,
        audio: {
            deviceId: { exact: deviceId },
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
        },
    };

    try {
        return await navigator.mediaDevices.getUserMedia(preferredConstraints);
    } catch (error) {
        if (error && error.name !== 'OverconstrainedError') {
            throw error;
        }

        return navigator.mediaDevices.getUserMedia({
            video: false,
            audio: { deviceId: { exact: deviceId } },
        });
    }
}

function stopScreenShareVirtualAudioStream() {
    const screenShareAudioStream = getScreenShareAudioStream();
    if (!screenShareAudioStream) {
        return;
    }

    screenShareAudioStream.getTracks().forEach((track) => {
        if (track.readyState === 'live') {
            track.stop();
        }
    });
    setScreenShareAudioStream(null);

    if (typeof updateScreenShareAudioMuteButtonState === 'function') {
        updateScreenShareAudioMuteButtonState();
    }
}

async function attachVirtualAudioToScreenShare(displayMediaStream) {
    if (!displayMediaStream) {
        return false;
    }

    try {
        const virtualAudioStream = await acquireScreenShareVirtualAudioStream();
        if (!virtualAudioStream) {
            return false;
        }

        const [virtualAudioTrack] = virtualAudioStream.getAudioTracks();
        if (!virtualAudioTrack) {
            virtualAudioStream.getTracks().forEach((track) => track.stop());
            return false;
        }

        displayMediaStream.getAudioTracks().forEach((track) => {
            displayMediaStream.removeTrack(track);
            if (track.readyState === 'live') {
                track.stop();
            }
        });

        displayMediaStream.addTrack(virtualAudioTrack);
        setScreenShareAudioStream(virtualAudioStream);
        applyScreenShareAudioMuteState();
        virtualAudioTrack.addEventListener('ended', () => {
            if (getScreenShareAudioStream() === virtualAudioStream) {
                setScreenShareAudioStream(null);
                if (typeof updateScreenShareAudioMuteButtonState === 'function') {
                    updateScreenShareAudioMuteButtonState();
                }
            }
        });

        return true;
    } catch (error) {
        console.warn('Failed to attach virtual source audio to screen share stream:', error);
        return false;
    }
}

/**
 * Starts screen sharing and publishes display stream into the active LiveKit room.
 *
 * @param {number} [startAttemptId] - Screen share start attempt identifier.
 * @returns {Promise<boolean>}
 */
async function startScreenShare(startAttemptId) {
    setScreenShareAudioMuted(true);

    const settings = getScreenShareSettings();

    try {
        if (hasActiveLiveKitSession()) {
            if (isLinuxPlatform()) {
                const didStartRouter = await startAudioRouterForScreenShare();
                if (!didStartRouter) {
                    console.warn('Screen share will continue without native audio router.');
                }

                const nextDisplayStream = await getDisplayMediaWithLinuxAudioFallback(settings);
                await attachVirtualAudioToScreenShare(nextDisplayStream);
                await publishLiveKitScreenShareStream(nextDisplayStream);
                displayStream = nextDisplayStream;
            } else {
                displayStream = await startLiveKitScreenShare(settings);
            }

            if (displayStream) {
                videoManager.addStream(displayStream, 'displayVideo', {
                    muted: true,
                });
            }
            applyScreenShareAudioMuteState();
            updateStreamButtonState();
            void queueScreenShareFocusOptimizationSync();
            return true;
        }

        const didStartRouter = await startAudioRouterForScreenShare();
        if (!didStartRouter) {
            console.warn('Screen share will continue without native audio router.');
        }

        const nextDisplayStream = await getDisplayMediaWithLinuxAudioFallback(settings);

        if (
            typeof startAttemptId === 'number' &&
            !isCurrentScreenShareStartAttempt(startAttemptId)
        ) {
            nextDisplayStream.getTracks().forEach((track) => {
                if (track.readyState === 'live') {
                    track.stop();
                }
            });
            return false;
        }

        if (videoManager.streams.has('displayVideo')) {
            nextDisplayStream.getTracks().forEach((track) => {
                if (track.readyState === 'live') {
                    track.stop();
                }
            });
            return true;
        }

        await attachVirtualAudioToScreenShare(nextDisplayStream);

        displayStream = nextDisplayStream;
        applyScreenShareAudioMuteState();
        videoManager.addStream(displayStream, 'displayVideo', {
            muted: true,
        });

        displayStream.getTracks().forEach((track) => {
            track.addEventListener('ended', () => {
                stopScreenShare();
            });
        });

        updateStreamButtonState();
        void queueScreenShareFocusOptimizationSync();
        return true;
    } catch (error) {
        console.error('Screen share access failed:', error);
        stopScreenShareVirtualAudioStream();
        await stopAudioRouterForScreenShare();
        return false;
    }
}

/**
 * Stops currently active screen share stream and unpublishes sender from peer.
 *
 * @returns {void}
 */
function stopScreenShare() {
    finishScreenShareStartPending();
    setScreenShareAudioMuted(true);
    setScreenShareTransmissionPausedState(false);
    setScreenShareNoticeVisible(false);
    stopScreenShareVirtualAudioStream();
    void stopAudioRouterForScreenShare();

    if (!displayStream && !videoManager.streams.has('displayVideo')) {
        return;
    }

    if (hasActiveLiveKitSession()) {
        void stopLiveKitScreenShare();
    }

    stopDisplayStreamTracks(displayStream);

    if (videoManager.streams.has('displayVideo')) {
        videoManager.removeStream('displayVideo');
    }

    displayStream = null;
    updateStreamButtonState();
    updateScreenShareAudioMuteButtonState();
}

/**
 * Captures current playback states for all managed video elements.
 *
 * @returns {Object<string, {muted: boolean, volume: number}>}
 */
function captureAllVideoPlaybackStates() {
    const states = {};
    Array.from(videoManager.videoElements.entries()).forEach(([streamId, videoElement]) => {
        if (!videoElement) return;
        states[streamId] =
            typeof videoManager.getStreamPlaybackState === 'function'
                ? videoManager.getStreamPlaybackState(streamId, videoElement)
                : {
                      muted: Boolean(videoElement.muted),
                      volume: Number.isFinite(videoElement.volume) ? videoElement.volume : 1,
                  };
    });
    return states;
}

/**
 * Registers stream playback state in quick mute snapshot before force-muting it.
 *
 * @param {string} streamId
 * @param {HTMLVideoElement} videoElement
 * @returns {void}
 */
function registerQuickMuteVideoState(streamId, videoElement) {
    if (!quickMuteSnapshot || !quickMuteSnapshot.videoPlaybackStates || !videoElement) {
        return;
    }

    if (!quickMuteSnapshot.videoPlaybackStates[streamId]) {
        quickMuteSnapshot.videoPlaybackStates[streamId] =
            typeof videoManager.getStreamPlaybackState === 'function'
                ? videoManager.getStreamPlaybackState(streamId, videoElement)
                : {
                      muted: Boolean(videoElement.muted),
                      volume: Number.isFinite(videoElement.volume) ? videoElement.volume : 1,
                  };
    }
}

/**
 * Force-mutes playback for all managed videos (remote camera/screen included).
 *
 * @returns {void}
 */
function muteAllVideoPlayback() {
    Array.from(videoManager.videoElements.entries()).forEach(([streamId, videoElement]) => {
        if (!videoElement) return;
        if (typeof videoManager.applyStreamPlaybackState === 'function') {
            const playbackState = videoManager.getStreamPlaybackState(streamId, videoElement);
            videoManager.applyStreamPlaybackState(
                streamId,
                {
                    ...playbackState,
                    muted: true,
                },
                videoElement
            );
            return;
        }

        videoElement.muted = true;
    });
}

/**
 * Restores playback state for all videos previously captured before quick mute.
 *
 * @param {Object<string, {muted: boolean, volume: number}>} states
 * @returns {void}
 */
function restoreAllVideoPlayback(states = {}) {
    Array.from(videoManager.videoElements.entries()).forEach(([streamId, videoElement]) => {
        if (!videoElement) return;
        const state = states[streamId];
        if (!state) return;
        if (typeof videoManager.applyStreamPlaybackState === 'function') {
            videoManager.applyStreamPlaybackState(streamId, state, videoElement);
            return;
        }

        videoElement.volume = state.volume;
        videoElement.muted = state.muted;
    });
}

/**
 * Synchronizes media buttons and local avatar tile with current media state.
 *
 * @returns {void}
 */
function syncMediaControlStates() {
    updateMicButtonState();
    updateCameraButtonState();
    updateStreamButtonState();
    if (typeof updateScreenShareAudioMuteButtonState === 'function') {
        updateScreenShareAudioMuteButtonState();
    }
    updateQuickMuteAllButtonState();
    syncLocalAvatarTile();
}

/**
 * Applies current quick mute snapshot if available.
 *
 * @returns {Promise<void>}
 */
async function restoreQuickMuteSnapshot() {
    logMicrophoneState('restoreQuickMuteSnapshot', { stage: 'start' });
    if (!quickMuteSnapshot) {
        logMicrophoneState('restoreQuickMuteSnapshot', { stage: 'skip-empty-snapshot' });
        return;
    }

    const snapshot = quickMuteSnapshot;
    let restored = true;

    restoreAllVideoPlayback(snapshot.videoPlaybackStates);

    if (snapshot.screenWasSharing && !videoManager.streams.has('displayVideo')) {
        const didStart = await startScreenShare();
        if (!didStart) {
            restored = false;
        }
    }

    if (snapshot.screenWasSharing) {
        setScreenShareAudioMuted(snapshot.screenShareAudioWasMuted);
    }

    if (snapshot.cameraWasEnabled) {
        try {
            await startCameraTrack();
        } catch (error) {
            console.error('Failed to restore camera after quick mute:', error);
            restored = false;
        }
    }

    if (snapshot.micWasEnabled) {
        try {
            if (!micTrack || micTrack.readyState !== 'live') {
                await ensureMicTrack(false);
            } else {
                micTrack.enabled = true;
            }
            logMicrophoneState('restoreQuickMuteSnapshot', { stage: 'mic-restored' });
        } catch (error) {
            console.error('Failed to restore microphone after quick mute:', error);
            logMicrophoneState('restoreQuickMuteSnapshot', {
                stage: 'mic-restore-failed',
                message: error && error.message ? error.message : String(error),
            });
            restored = false;
        }
    }

    quickMuteSnapshot = restored ? null : snapshot;
    syncMediaControlStates();
    logMicrophoneState('restoreQuickMuteSnapshot', { stage: 'done', restored });
}

/**
 * Mutes or restores local media based on quick mute snapshot.
 *
 * @returns {Promise<void>}
 */
async function toggleQuickMuteAll() {
    logMicrophoneState('toggleQuickMuteAll', { stage: 'start' });
    if (quickMuteSnapshot) {
        await restoreQuickMuteSnapshot();
        logMicrophoneState('toggleQuickMuteAll', { stage: 'restored-existing-snapshot' });
        return;
    }

    quickMuteSnapshot = {
        micWasEnabled: Boolean(micTrack && micTrack.readyState === 'live' && micTrack.enabled),
        cameraWasEnabled: Boolean(cameraTrack && cameraTrack.readyState === 'live'),
        screenWasSharing: videoManager.streams.has('displayVideo'),
        screenShareAudioWasMuted: isScreenShareAudioMuted(),
        videoPlaybackStates: captureAllVideoPlaybackStates(),
    };

    muteAllVideoPlayback();
    if (quickMuteSnapshot.screenWasSharing) {
        setScreenShareAudioMuted(true);
    }

    if (quickMuteSnapshot.cameraWasEnabled) {
        stopCameraTrack();
    }
    if (quickMuteSnapshot.micWasEnabled && micTrack && micTrack.readyState === 'live') {
        micTrack.enabled = false;
        logMicrophoneState('toggleQuickMuteAll', { stage: 'mic-muted-by-quick-mute' });
    }

    syncMediaControlStates();
    logMicrophoneState('toggleQuickMuteAll', { stage: 'done' });
}

/**
 * Resets quick mute snapshot state and button view.
 *
 * @returns {void}
 */
export function resetQuickMuteState() {
    quickMuteSnapshot = null;
    updateQuickMuteAllButtonState();
}

/**
 * Formats media device label with fallback names when browser hides labels.
 *
 * @param {MediaDeviceInfo} device
 * @param {number} index
 * @param {string} fallbackPrefix
 * @returns {string}
 */
function formatDeviceLabel(device, index, fallbackPrefix) {
    if (device.label && device.label.trim()) {
        return device.label;
    }

    return `${fallbackPrefix} ${index + 1}`;
}

function closeDeviceDropdowns() {
    [
        micDeviceDropdown,
        cameraDeviceDropdown,
        streamProfileDropdown,
        streamPresetDropdown,
        streamFpsDropdown,
    ].forEach((dropdown) => {
        if (dropdown) {
            dropdown.classList.remove('show');
        }
    });
    [
        micDeviceTrigger,
        cameraDeviceTrigger,
        streamProfileTrigger,
        streamPresetTrigger,
        streamFpsTrigger,
    ].forEach((trigger) => {
        if (trigger) {
            trigger.classList.remove('active');
        }
    });
}

/**
 * Rebuilds device options for custom dropdown and marks selected item.
 *
 * @param {HTMLDivElement|null} dropdown
 * @param {MediaDeviceInfo[]} devices
 * @param {string} selectedId
 * @param {string} fallbackPrefix
 * @param {(deviceId: string) => Promise<void>} onSelect
 * @returns {void}
 */
function fillDeviceDropdown(dropdown, devices, selectedId, fallbackPrefix, onSelect) {
    if (!dropdown) {
        return;
    }

    const header = dropdown.querySelector('.dropdown-header');
    dropdown.innerHTML = '';
    if (header) {
        dropdown.appendChild(header);
    }

    if (!devices.length) {
        const emptyOption = document.createElement('div');
        emptyOption.className = 'device-option';
        emptyOption.textContent = t('call.noDevices');
        dropdown.appendChild(emptyOption);
        return;
    }

    const nextValue = devices.some((device) => device.deviceId === selectedId)
        ? selectedId
        : devices[0].deviceId;

    devices.forEach((device, index) => {
        const option = document.createElement('div');
        option.className = 'device-option';
        option.dataset.deviceId = device.deviceId;
        option.textContent = formatDeviceLabel(device, index, fallbackPrefix);
        option.classList.toggle('selected', device.deviceId === nextValue);
        option.addEventListener('click', async () => {
            await onSelect(device.deviceId);
            closeDeviceDropdowns();
        });
        dropdown.appendChild(option);
    });
}

/**
 * Rebuilds preset options for custom dropdown and marks selected item.
 *
 * @param {HTMLDivElement|null} dropdown
 * @param {Array<string|number|{id: string}>} options
 * @param {string|number} selectedValue
 * @param {(option: string|number|{id: string}) => string|number} getValue
 * @param {(option: string|number|{id: string}) => string} getLabel
 * @param {(value: string|number) => Promise<void>|void} onSelect
 * @returns {void}
 */
function fillPresetDropdown(dropdown, options, selectedValue, getValue, getLabel, onSelect) {
    if (!dropdown) {
        return;
    }

    const header = dropdown.querySelector('.dropdown-header');
    dropdown.innerHTML = '';
    if (header) {
        dropdown.appendChild(header);
    }

    options.forEach((optionValue) => {
        const value = getValue(optionValue);
        const option = document.createElement('div');
        option.className = 'device-option';
        option.dataset.value = String(value);
        option.textContent = getLabel(optionValue);
        option.classList.toggle('selected', String(value) === String(selectedValue));
        option.addEventListener('click', async () => {
            await onSelect(value);
            closeDeviceDropdowns();
        });
        dropdown.appendChild(option);
    });
}

/**
 * Refreshes screen share preset dropdown labels and options.
 *
 * @returns {void}
 */
function refreshScreenSharePresetDropdowns() {
    if (
        !streamProfileTrigger ||
        !streamProfileDropdown ||
        !streamPresetTrigger ||
        !streamPresetDropdown ||
        !streamFpsTrigger ||
        !streamFpsDropdown
    ) {
        return;
    }

    const qualityProfiles = getScreenShareQualityProfiles();
    const selectedQualityProfileId = getSelectedScreenShareQualityProfileId();
    const selectedQualityProfileLabel = getSelectedScreenShareQualityProfileLabel();
    const resolutionPresets = getScreenShareResolutionPresets();
    const fpsPresets = getScreenShareFpsPresets();
    const selectedResolutionId = getSelectedScreenShareResolutionId();
    const selectedFps = getSelectedScreenShareFps();

    streamProfileTrigger.textContent = selectedQualityProfileLabel;
    streamPresetTrigger.textContent = selectedResolutionId;
    streamFpsTrigger.textContent = `${selectedFps} fps`;

    fillPresetDropdown(
        streamProfileDropdown,
        qualityProfiles,
        selectedQualityProfileId,
        (profile) => profile.id,
        (profile) => `${t(profile.labelKey)} · ${profile.resolutionId} / ${profile.fps} fps`,
        (nextProfileId) => {
            setSelectedScreenShareQualityProfileId(String(nextProfileId));
            refreshScreenSharePresetDropdowns();
        }
    );

    fillPresetDropdown(
        streamPresetDropdown,
        resolutionPresets,
        selectedResolutionId,
        (preset) => preset.id,
        (preset) => preset.id,
        (nextResolutionId) => {
            setSelectedScreenShareResolutionId(String(nextResolutionId));
            refreshScreenSharePresetDropdowns();
        }
    );

    fillPresetDropdown(
        streamFpsDropdown,
        fpsPresets,
        selectedFps,
        (fps) => fps,
        (fps) => `${fps} fps`,
        (nextFps) => {
            setSelectedScreenShareFps(Number(nextFps));
            refreshScreenSharePresetDropdowns();
        }
    );
}

/**
 * Refreshes microphone/camera dropdown options and selected values.
 *
 * @returns {Promise<void>}
 */
export async function refreshMediaDeviceDropdowns() {
    if (!micDeviceDropdown || !cameraDeviceDropdown) {
        return;
    }

    try {
        const { audioInputs, videoInputs } = await listInputDevices();
        const selectedMic = getPreferredMicDeviceId() || getCurrentMicDeviceId();
        const selectedCamera = getPreferredCameraDeviceId() || getCurrentCameraDeviceId();

        fillDeviceDropdown(
            micDeviceDropdown,
            audioInputs,
            selectedMic,
            t('call.deviceMicrophone'),
            async (deviceId) => {
                try {
                    await setPreferredMicDevice(deviceId);
                } catch (error) {
                    console.error('Failed to switch microphone device:', error);
                } finally {
                    await refreshMediaDeviceDropdowns();
                }
            }
        );
        fillDeviceDropdown(
            cameraDeviceDropdown,
            videoInputs,
            selectedCamera,
            t('call.deviceCamera'),
            async (deviceId) => {
                try {
                    await setPreferredCameraDevice(deviceId);
                } catch (error) {
                    console.error('Failed to switch camera device:', error);
                } finally {
                    await refreshMediaDeviceDropdowns();
                }
            }
        );

        const hasMicDevices = audioInputs.length > 0;
        const hasCameraDevices = videoInputs.length > 0;

        micButton.disabled = !hasMicDevices;
        cameraButton.disabled = !hasCameraDevices;
        if (micDeviceTrigger) {
            micDeviceTrigger.disabled = !hasMicDevices;
        }
        if (cameraDeviceTrigger) {
            cameraDeviceTrigger.disabled = !hasCameraDevices;
        }

        if (!hasMicDevices) {
            micButton.title = t('call.noMicrophoneDevices');
            micButton.setAttribute('aria-label', micButton.title);
            if (micDeviceTrigger) {
                micDeviceTrigger.title = t('call.noMicrophoneDevices');
                micDeviceTrigger.setAttribute('aria-label', micDeviceTrigger.title);
            }
        } else {
            updateMicButtonState();
            if (micDeviceTrigger) {
                micDeviceTrigger.title = t('call.selectMicrophoneDevice');
                micDeviceTrigger.setAttribute('aria-label', micDeviceTrigger.title);
            }
        }

        if (!hasCameraDevices) {
            cameraButton.title = t('call.noCameraDevices');
            cameraButton.setAttribute('aria-label', cameraButton.title);
            if (cameraDeviceTrigger) {
                cameraDeviceTrigger.title = t('call.noCameraDevices');
                cameraDeviceTrigger.setAttribute('aria-label', cameraDeviceTrigger.title);
            }
        } else {
            updateCameraButtonState();
            if (cameraDeviceTrigger) {
                cameraDeviceTrigger.title = t('call.selectCameraDevice');
                cameraDeviceTrigger.setAttribute('aria-label', cameraDeviceTrigger.title);
            }
        }
    } catch (error) {
        console.error('Failed to refresh media devices:', error);
    }
}

/**
 * Initializes media device selection controls and subscriptions.
 *
 * @returns {void}
 */
function initMediaDeviceControls() {
    const bindDropdownToggle = (trigger, dropdown) => {
        if (!trigger || !dropdown) {
            return;
        }

        trigger.addEventListener('click', (event) => {
            event.stopPropagation();
            const willShow = !dropdown.classList.contains('show');
            closeDeviceDropdowns();
            if (willShow) {
                dropdown.classList.add('show');
                trigger.classList.add('active');
            }
        });
    };

    bindDropdownToggle(micDeviceTrigger, micDeviceDropdown);
    bindDropdownToggle(cameraDeviceTrigger, cameraDeviceDropdown);
    bindDropdownToggle(streamProfileTrigger, streamProfileDropdown);
    bindDropdownToggle(streamPresetTrigger, streamPresetDropdown);
    bindDropdownToggle(streamFpsTrigger, streamFpsDropdown);

    [
        micDeviceDropdown,
        cameraDeviceDropdown,
        streamProfileDropdown,
        streamPresetDropdown,
        streamFpsDropdown,
    ]
        .filter(Boolean)
        .forEach((dropdown) => {
            dropdown.addEventListener('click', (event) => {
                event.stopPropagation();
            });
        });

    document.addEventListener('click', () => {
        closeDeviceDropdowns();
    });

    if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
        navigator.mediaDevices.addEventListener('devicechange', () => {
            refreshMediaDeviceDropdowns();
        });
    }

    refreshMediaDeviceDropdowns();
    refreshScreenSharePresetDropdowns();
}

function isCallSessionActive() {
    return hasActiveLiveKitSession() || hasActiveCallRuntime();
}

export function updateCallActionButtonState() {
    if (!callButton) {
        return;
    }

    const callee = getCurrentCallee();
    const hasCallee = typeof callee === 'string' && callee.trim() !== '';
    const inCall = isCallSessionActive();
    const icon = callButton.querySelector('.btn-icon');

    callButton.classList.toggle('call-btn-end', inCall);
    callButton.disabled = !inCall && !hasCallee;
    callButton.title = inCall ? t('call.endCall') : t('call.startCall');
    callButton.setAttribute('aria-label', callButton.title);

    if (icon) {
        icon.innerHTML = inCall
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM12 4C16.41 4 20 7.59 20 12C20 13.85 19.37 15.55 18.31 16.9L7.1 5.69C8.45 4.63 10.15 4 12 4ZM12 20C7.59 20 4 16.41 4 12C4 10.15 4.63 8.45 5.69 7.1L16.9 18.31C15.55 19.37 13.85 20 12 20Z" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 15.5C18.8 15.5 17.6 15.3 16.5 14.9C16.2 14.8 15.8 14.9 15.6 15.1L13.2 17.5C10.4 16 8 13.6 6.5 10.8L8.9 8.4C9.1 8.2 9.2 7.8 9.1 7.5C8.7 6.4 8.5 5.2 8.5 4C8.5 3.5 8 3 7.5 3H4C3.5 3 3 3.5 3 4C3 13.4 10.6 21 20 21C20.5 21 21 20.5 21 20V16.5C21 16 20.5 15.5 20 15.5Z" fill="currentColor"/></svg>';
    }
}

callButton.addEventListener('click', async () => {
    const callee = getCurrentCallee();

    if (isCallSessionActive()) {
        if (hasActiveLiveKitSession()) {
            await leaveLiveKitCall('ended-by-user');
        } else {
            if (callee) {
                sendAppSignal('leave_room', { reason: 'ended-by-user' }, callee);
            }
            callCallSessionApi('resetCallSession', 'ended-by-user');
        }
        updateCallActionButtonState();
        return;
    }

    if (!callee || !String(callee).trim()) {
        return;
    }

    // Open chat with callee when starting a call (dynamic import to avoid circular dependency)
    import('../features/chat/chat.js')
        .then((module) => module.openChatWithUser(callee))
        .catch(() => {});

    ensureLocalCameraTile();
    syncLocalAvatarTile();
    try {
        await ensureMicTrack(true);
    } catch (error) {
        console.error('Microphone access failed:', error);
    }
    try {
        await startOutgoingLiveKitCall();
    } catch (error) {
        console.error('Failed to start outgoing LiveKit call:', error);
        updateCallActionButtonState();
        return;
    }
    try {
        await ensureMicStartsMuted();
    } catch (error) {
        console.error('Failed to enforce muted microphone state:', error);
    }
    setVideoPanelVisible(true);
    buttons.hidden = false;
    syncMediaControlStates();
    updateCallActionButtonState();
});

streamButton.addEventListener('click', async () => {
    if (videoManager.streams.has('displayVideo')) {
        stopScreenShare();
    } else {
        const startAttemptId = beginScreenShareStartPending();
        const didStart = await startScreenShare(startAttemptId);

        if (didStart || isCurrentScreenShareStartAttempt(startAttemptId)) {
            finishScreenShareStartPending(startAttemptId);
        }
    }
});

if (typeof screenShareAudioMuteButton !== 'undefined' && screenShareAudioMuteButton) {
    screenShareAudioMuteButton.addEventListener('click', () => {
        toggleScreenShareAudioMute();
    });
}

if (micButton) {
    micButton.addEventListener('click', async () => {
        await toggleMic();
        await refreshMediaDeviceDropdowns();
    });
}

if (cameraButton) {
    cameraButton.addEventListener('click', async () => {
        await toggleCam();
        await refreshMediaDeviceDropdowns();
    });
}

if (quickMuteAllButton) {
    quickMuteAllButton.addEventListener('click', async () => {
        try {
            await toggleQuickMuteAll();
        } catch (error) {
            console.error('Quick mute all failed:', error);
        }
    });
}

if (endCall) {
    endCall.addEventListener('click', async () => {
        // Check if we're in a group call
        const activeRoom = getActiveLiveKitRoom();
        const isGroupCall = activeRoom && activeRoom.name && activeRoom.name.startsWith('group-');

        if (isGroupCall) {
            // For group calls, use the group call leave logic
            const groupChatModule = await import('../features/group-chat/group-chat.js');
            const activeGroupChat = groupChatModule.getActiveGroupChat();
            if (activeGroupChat) {
                await groupChatModule.leaveGroupCall(activeGroupChat);
            }
        } else {
            // For 1-on-1 calls, use the regular end call logic
            const callee = getCurrentCallee();
            if (hasActiveLiveKitSession()) {
                await leaveLiveKitCall('ended-by-user');
            } else {
                if (callee) {
                    sendAppSignal('leave_room', { reason: 'ended-by-user' }, callee);
                }
                callCallSessionApi('resetCallSession', 'ended-by-user');
            }
        }
        updateCallActionButtonState();
    });
}

/**
 * Clears all streams from video manager and updates call-related UI flags.
 *
 * @returns {Promise<void>}
 */
export async function emptyStreams() {
    finishScreenShareStartPending();
    setScreenShareAudioMuted(true);
    setScreenShareTransmissionPausedState(false);
    setScreenShareNoticeVisible(false);
    stopScreenShareVirtualAudioStream();
    void stopAudioRouterForScreenShare();
    stopDisplayStreamTracks(displayStream);
    videoManager.removeAllStreams();
    displayStream = null;
    resetQuickMuteState();
    syncMediaControlStates();
    updateCallActionButtonState();
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener(LIVEKIT_SCREEN_SHARE_EVENT_NAME, (event) => {
        if (!hasActiveLiveKitSession()) {
            return;
        }

        const hadScreenShareTile = videoManager.streams.has('displayVideo');
        displayStream = event?.detail?.stream || null;
        if (!displayStream) {
            setScreenShareTransmissionPausedState(false);
            setScreenShareNoticeVisible(false);
            if (videoManager.streams.has('displayVideo')) {
                videoManager.removeStream('displayVideo');
            }
        } else {
            videoManager.addStream(displayStream, 'displayVideo', {
                muted: true,
            });
        }

        updateStreamButtonState();
        updateScreenShareAudioMuteButtonState();
        void queueScreenShareFocusOptimizationSync();
    });

    window.addEventListener(VIDEO_MANAGER_LAYOUT_EVENT_NAME, () => {
        if (!videoManager.streams.has('displayVideo')) {
            return;
        }

        void queueScreenShareFocusOptimizationSync();
    });
}

syncMediaControlStates();
updateCallActionButtonState();
initMediaDeviceControls();
