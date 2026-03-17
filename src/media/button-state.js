import {
    callButton,
    streamButton,
    cameraButton,
    endCall,
    quickMuteAllButton,
    micButton,
    screenShareAudioMuteButton,
} from '../ui/dom-elements.js';
import { videoManager } from '../core/video-manager-runtime.js';
import { logMicrophoneState } from '../ui/app-status.js';
import {
    hasScreenShareAudioTrack,
    isScreenShareAudioMuted,
    isScreenShareTransmissionPaused,
} from './screen-share-runtime.js';
import { t } from '../ui/i18n.js';

function hasActiveCallSessionRuntime() {
    return Boolean(
        window.AppRuntime?.state?.call?.activeCall || window.AppRuntime?.state?.livekit?.room
    );
}

/**
 * Synchronizes microphone button appearance with current mic track state.
 *
 * @returns {void}
 */
export function updateMicButtonState() {
    const hasMicTrack = Boolean(micTrack && micTrack.readyState === 'live');
    const micEnabled = Boolean(micTrack && micTrack.readyState === 'live' && micTrack.enabled);
    const inCall = hasActiveCallSessionRuntime();
    const micMuted = inCall && hasMicTrack && !micEnabled;

    micButton.classList.toggle('is-active', micEnabled);
    micButton.classList.toggle('is-muted', micMuted);

    const icon = micButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = micEnabled
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 15C13.66 15 15 13.66 15 12V6C15 4.34 13.66 3 12 3C10.34 3 9 4.34 9 6V12C9 13.66 10.34 15 12 15Z" fill="currentColor"/><path d="M17 12C17 14.76 14.76 17 12 17C9.24 17 7 14.76 7 12H5C5 15.53 7.61 18.43 11 18.92V21H13V18.92C16.39 18.43 19 15.53 19 12H17Z" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 11H17C17 13.76 14.76 16 12 16C9.24 16 7 13.76 7 11H5C5 14.53 7.61 17.43 11 17.92V21H13V17.92C16.39 17.43 19 14.53 19 11Z" fill="currentColor"/><path d="M15 6V11C15 12.66 13.66 14 12 14C10.34 14 9 12.66 9 11V6C9 4.34 10.34 3 12 3C13.66 3 15 4.34 15 6Z" fill="currentColor"/><path d="M21 4L4 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    }
    micButton.title = micEnabled
        ? t('call.muteMicrophone')
        : micMuted
          ? t('call.microphoneMuted')
          : t('call.unmuteMicrophone');
    micButton.setAttribute('aria-label', micButton.title);
    logMicrophoneState('updateMicButtonState', { micEnabled });
}

/**
 * Synchronizes camera button appearance with current camera track state.
 *
 * @returns {void}
 */
export function updateCameraButtonState() {
    const cameraEnabled = Boolean(cameraTrack && cameraTrack.readyState === 'live');
    const cameraOff = hasActiveCallSessionRuntime() && !cameraEnabled;

    cameraButton.classList.toggle('is-active', cameraEnabled);
    cameraButton.classList.toggle('is-off', cameraOff);

    const icon = cameraButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = cameraEnabled
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M17 10.5V7C17 6.45 16.55 6 16 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.55 18 17 17.55 17 17V13.5L21 17V7L17 10.5Z" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 7L17 10.5V7C17 6.45 16.55 6 16 6H8.83L21 18.17V7Z" fill="currentColor"/><path d="M2.81 2.81L1.39 4.22L3.17 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.45 18 16.84 17.72 16.97 17.31L19.78 20.12L21.19 18.71L2.81 2.81Z" fill="currentColor"/></svg>';
    }
    cameraButton.title = cameraEnabled
        ? t('call.turnCameraOff')
        : cameraOff
          ? t('call.cameraOff')
          : t('call.turnCameraOn');
    cameraButton.setAttribute('aria-label', cameraButton.title);
}

/**
 * Synchronizes screen share button appearance with current screen share state.
 *
 * @returns {void}
 */
export function updateStreamButtonState() {
    const sharing = videoManager.streams.has('displayVideo');
    const transmissionPaused = Boolean(sharing && isScreenShareTransmissionPaused());
    const isPending = Boolean(screenShareUiState.isStartPending && !sharing);
    streamButton.classList.toggle('is-active', sharing);
    streamButton.classList.toggle('is-paused', transmissionPaused);
    streamButton.disabled = isPending;

    const icon = streamButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = sharing
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 3H4C2.9 3 2 3.9 2 5V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V5C22 3.9 21.1 3 20 3ZM20 19H4V5H20V19Z" fill="currentColor"/><rect x="8" y="8" width="8" height="8" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 3H4C2.9 3 2 3.9 2 5V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V5C22 3.9 21.1 3 20 3ZM20 19H4V5H20V19Z" fill="currentColor"/><rect x="8" y="8" width="8" height="8" fill="currentColor" fill-opacity="0.3"/></svg>';
    }
    if (transmissionPaused) {
        streamButton.title = t('call.screenSharePreviewPaused');
    } else if (sharing) {
        streamButton.title = t('call.stopScreenShare');
    } else {
        streamButton.title = isPending ? t('call.waitingScreenShare') : t('call.startScreenShare');
    }
    streamButton.setAttribute('aria-label', streamButton.title);

    updateScreenShareAudioMuteButtonState();
}

/**
 * Synchronizes screen share audio mute button with current stream audio state.
 *
 * @returns {void}
 */
export function updateScreenShareAudioMuteButtonState() {
    if (!screenShareAudioMuteButton) {
        return;
    }

    const sharing = videoManager.streams.has('displayVideo');
    const hasAudioTrack = hasScreenShareAudioTrack();
    const muted = isScreenShareAudioMuted();
    const isDisabled = !sharing || !hasAudioTrack;
    const audioEnabled = !isDisabled && !muted;

    screenShareAudioMuteButton.disabled = isDisabled;
    screenShareAudioMuteButton.classList.toggle('is-active', audioEnabled);
    screenShareAudioMuteButton.classList.toggle('is-muted', !isDisabled && muted);

    const icon = screenShareAudioMuteButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = muted
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 10V14H7L12 19V5L7 10H3Z" fill="currentColor"/><path d="M16 8C17.2 8.9 18 10.3 18 12C18 13.7 17.2 15.1 16 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M21 3L3 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 10V14H7L12 19V5L7 10H3Z" fill="currentColor"/><path d="M16 8C17.2 8.9 18 10.3 18 12C18 13.7 17.2 15.1 16 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M18.5 6C20.3 7.5 21.5 9.6 21.5 12C21.5 14.4 20.3 16.5 18.5 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    }

    if (!sharing) {
        screenShareAudioMuteButton.title = t('call.screenShareNotActive');
        screenShareAudioMuteButton.setAttribute('aria-label', screenShareAudioMuteButton.title);
        return;
    }

    if (!hasAudioTrack) {
        screenShareAudioMuteButton.title = t('call.screenShareNoAudioTrack');
        screenShareAudioMuteButton.setAttribute('aria-label', screenShareAudioMuteButton.title);
        return;
    }

    screenShareAudioMuteButton.title = muted
        ? t('call.unmuteScreenShareAudio')
        : t('call.muteScreenShareAudio');
    screenShareAudioMuteButton.setAttribute('aria-label', screenShareAudioMuteButton.title);
}

const SCREEN_SHARE_START_UNLOCK_TIMEOUT_MS = 5000;
const screenShareUiState = {
    isStartPending: false,
    startUnlockTimeoutId: null,
    startAttemptId: 0,
};

function clearScreenShareStartUnlockTimer() {
    if (!screenShareUiState.startUnlockTimeoutId) {
        return;
    }

    clearTimeout(screenShareUiState.startUnlockTimeoutId);
    screenShareUiState.startUnlockTimeoutId = null;
}

/**
 * Marks screen share start operation as pending and auto-unlocks button after timeout.
 *
 * @returns {number} Current start attempt id.
 */
export function beginScreenShareStartPending() {
    screenShareUiState.startAttemptId += 1;
    const attemptId = screenShareUiState.startAttemptId;

    screenShareUiState.isStartPending = true;
    clearScreenShareStartUnlockTimer();
    screenShareUiState.startUnlockTimeoutId = setTimeout(() => {
        if (
            attemptId !== screenShareUiState.startAttemptId ||
            videoManager.streams.has('displayVideo')
        ) {
            return;
        }

        screenShareUiState.isStartPending = false;
        updateStreamButtonState();
    }, SCREEN_SHARE_START_UNLOCK_TIMEOUT_MS);

    updateStreamButtonState();
    return attemptId;
}

/**
 * Checks whether provided id matches current screen share start attempt.
 *
 * @param {number} attemptId
 * @returns {boolean}
 */
export function isCurrentScreenShareStartAttempt(attemptId) {
    return attemptId === screenShareUiState.startAttemptId;
}

/**
 * Clears pending state for screen share start operation.
 *
 * @param {number} [attemptId]
 * @returns {void}
 */
export function finishScreenShareStartPending(attemptId) {
    if (typeof attemptId === 'number' && attemptId !== screenShareUiState.startAttemptId) {
        return;
    }

    screenShareUiState.isStartPending = false;
    clearScreenShareStartUnlockTimer();
    updateStreamButtonState();
}

/**
 * Synchronizes quick mute button appearance with current quick mute mode state.
 *
 * @returns {void}
 */
export function updateQuickMuteAllButtonState() {
    if (!quickMuteAllButton) {
        return;
    }

    const quickMuted = Boolean(quickMuteSnapshot);
    quickMuteAllButton.classList.toggle('is-active', quickMuted);

    const icon = quickMuteAllButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = quickMuted
            ? // Активное состояние - звук выключен (перечеркнутый динамик + перечеркнутый микрофон)
              '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
              '<path d="M3 10V14H7L12 19V5L7 10H3Z" fill="currentColor"/>' +
              '<path d="M16 8C16.6 8.5 17 9.2 17 10V14C17 15.66 15.66 17 14 17C13.6 17 13.2 16.9 12.9 16.7L14.5 15.1C14.8 15.3 15.2 15.5 15.6 15.5C16.7 15.5 17.6 14.6 17.6 13.5V10.5C17.6 9.9 17.8 9.3 18.1 8.9L16 8Z" fill="currentColor"/>' +
              '<path d="M18 5L20 7L19 8L21 10L19 12L17 10L15 12L13 10L15 8L13 6L15 4L17 6L19 4L21 6L19 8L18 7L16 9L18 11L20 9L18 7Z" fill="currentColor"/>' +
              '<path d="M14 5L12 7L10 5L8 7L10 9L8 11L10 13L12 11L14 13L16 11L14 9L16 7L14 5Z" fill="currentColor" fill-opacity="0.8"/>' +
              '<path d="M16.5 3.5L4.5 20.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
              '<path d="M18 19L6 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.7"/>' +
              '</svg>'
            : // Неактивное состояние - звук включен (обычный динамик и микрофон)
              '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
              '<path d="M3 10V14H7L12 19V5L7 10H3Z" fill="currentColor"/>' +
              '<path d="M15 8V16C15 17.66 13.66 19 12 19C11.3 19 10.6 18.7 10.1 18.3L11.5 16.9C11.7 17 11.9 17 12 17C12.6 17 13 16.6 13 16V8C13 7.4 12.6 7 12 7C11.9 7 11.7 7 11.5 7.1L10.1 5.7C10.6 5.3 11.3 5 12 5C13.66 5 15 6.34 15 8Z" fill="currentColor"/>' +
              '<path d="M18 8C19.2 8.9 20 10.3 20 12C20 13.7 19.2 15.1 18 16L16.6 14.6C17.4 13.9 18 13 18 12C18 11 17.4 10.1 16.6 9.4L18 8Z" fill="currentColor"/>' +
              '<path d="M20 5L22 7L21 8L23 10L21 12L19 10L17 12L15 10L17 8L15 6L17 4L19 6L21 4L23 6L21 8L20 7L18 9L20 11L22 9L20 7Z" fill="currentColor" fill-opacity="0.6"/>' +
              '<circle cx="19" cy="8" r="1.5" fill="currentColor"/>' +
              '</svg>';
    }
    quickMuteAllButton.title = quickMuted ? t('call.restoreMediaState') : t('call.quickMuteAll');
    quickMuteAllButton.setAttribute('aria-label', quickMuteAllButton.title);
}

const SCREEN_SHARE_RESOLUTION_PRESETS = [
    {
        id: '720p',
        width: 1280,
        height: 720,
        maxBitrateByFps: {
            30: 16_000_000,
            60: 28_000_000,
            90: 38_000_000,
            120: 48_000_000,
        },
    },
    {
        id: '1080p',
        width: 1920,
        height: 1080,
        maxBitrateByFps: {
            30: 28_000_000,
            60: 45_000_000,
            90: 60_000_000,
            120: 75_000_000,
        },
    },
    {
        id: '1440p',
        width: 2560,
        height: 1440,
        maxBitrateByFps: {
            30: 40_000_000,
            60: 68_000_000,
            90: 88_000_000,
            120: 100_000_000,
        },
    },
    {
        id: '2160p',
        width: 3840,
        height: 2160,
        maxBitrateByFps: {
            30: 70_000_000,
            60: 100_000_000,
            90: 120_000_000,
            120: 120_000_000,
        },
    },
];

const SCREEN_SHARE_FPS_PRESETS = [30, 60, 90, 120];
const DEFAULT_SCREEN_SHARE_SYSTEM_AUDIO = 'include';
const DEFAULT_SCREEN_SHARE_CONTENT_HINT = 'motion';
const DEFAULT_SCREEN_SHARE_DEGRADATION_PREFERENCE = 'maintain-framerate';
const CUSTOM_SCREEN_SHARE_QUALITY_PROFILE_ID = 'custom';
const SCREEN_SHARE_QUALITY_PROFILES = [
    {
        id: 'balanced',
        labelKey: 'quality.balanced',
        resolutionId: '720p',
        fps: 30,
    },
    {
        id: 'smooth',
        labelKey: 'quality.smooth',
        resolutionId: '720p',
        fps: 60,
    },
    {
        id: 'sharp',
        labelKey: 'quality.sharp',
        resolutionId: '1080p',
        fps: 60,
    },
    {
        id: 'ultra',
        labelKey: 'quality.ultra',
        resolutionId: '1440p',
        fps: 60,
    },
];

const screenShareSettingsState = {
    selectedResolutionId: '1080p',
    selectedFps: 60,
    selectedQualityProfileId: 'sharp',
};

/**
 * Returns supported screen share resolution presets.
 *
 * @returns {{id: string, width: number, height: number}[]}
 */
export function getScreenShareResolutionPresets() {
    return SCREEN_SHARE_RESOLUTION_PRESETS;
}

/**
 * Returns supported screen share FPS presets.
 *
 * @returns {number[]}
 */
export function getScreenShareFpsPresets() {
    return SCREEN_SHARE_FPS_PRESETS;
}

/**
 * Returns available named quality profiles for screen share.
 *
 * @returns {{id: string, labelKey: string, resolutionId: string, fps: number}[]}
 */
export function getScreenShareQualityProfiles() {
    return SCREEN_SHARE_QUALITY_PROFILES;
}

/**
 * Returns currently selected screen share resolution id.
 *
 * @returns {string}
 */
export function getSelectedScreenShareResolutionId() {
    return screenShareSettingsState.selectedResolutionId;
}

/**
 * Returns currently selected screen share fps.
 *
 * @returns {number}
 */
export function getSelectedScreenShareFps() {
    return screenShareSettingsState.selectedFps;
}

/**
 * Returns currently selected quality profile id or `custom`.
 *
 * @returns {string}
 */
export function getSelectedScreenShareQualityProfileId() {
    return screenShareSettingsState.selectedQualityProfileId;
}

function findScreenShareQualityProfileById(profileId) {
    return SCREEN_SHARE_QUALITY_PROFILES.find((profile) => profile.id === profileId) || null;
}

function findMatchingScreenShareQualityProfile(resolutionId, fps) {
    return (
        SCREEN_SHARE_QUALITY_PROFILES.find(
            (profile) => profile.resolutionId === resolutionId && profile.fps === fps
        ) || null
    );
}

function syncScreenShareQualityProfileSelection() {
    const matchingProfile = findMatchingScreenShareQualityProfile(
        screenShareSettingsState.selectedResolutionId,
        screenShareSettingsState.selectedFps
    );

    screenShareSettingsState.selectedQualityProfileId = matchingProfile
        ? matchingProfile.id
        : CUSTOM_SCREEN_SHARE_QUALITY_PROFILE_ID;
}

/**
 * Updates selected screen share resolution id if preset exists.
 *
 * @param {string} resolutionId
 * @returns {void}
 */
export function setSelectedScreenShareResolutionId(resolutionId) {
    const exists = SCREEN_SHARE_RESOLUTION_PRESETS.some((preset) => preset.id === resolutionId);
    if (exists) {
        screenShareSettingsState.selectedResolutionId = resolutionId;
        syncScreenShareQualityProfileSelection();
    }
}

/**
 * Updates selected screen share fps if preset exists.
 *
 * @param {number|string} fps
 * @returns {void}
 */
export function setSelectedScreenShareFps(fps) {
    const nextFps = Number(fps);
    if (SCREEN_SHARE_FPS_PRESETS.includes(nextFps)) {
        screenShareSettingsState.selectedFps = nextFps;
        syncScreenShareQualityProfileSelection();
    }
}

/**
 * Applies a named quality profile to current screen share settings.
 *
 * @param {string} profileId
 * @returns {void}
 */
export function setSelectedScreenShareQualityProfileId(profileId) {
    const profile = findScreenShareQualityProfileById(profileId);
    if (!profile) {
        return;
    }

    screenShareSettingsState.selectedResolutionId = profile.resolutionId;
    screenShareSettingsState.selectedFps = profile.fps;
    screenShareSettingsState.selectedQualityProfileId = profile.id;
}

/**
 * Returns user-facing label for the selected quality profile.
 *
 * @returns {string}
 */
export function getSelectedScreenShareQualityProfileLabel() {
    const profile = findScreenShareQualityProfileById(
        screenShareSettingsState.selectedQualityProfileId
    );

    return profile ? t(profile.labelKey) : t('quality.custom');
}

/**
 * Builds screen share constraints based on UI fields and defaults.
 *
 * @returns {{width: number, height: number, fps: number}}
 */
function resolveScreenShareMaxBitrate(resolutionPreset, fps) {
    if (!resolutionPreset?.maxBitrateByFps) {
        return 20_000_000;
    }

    if (Number.isFinite(resolutionPreset.maxBitrateByFps[fps])) {
        return resolutionPreset.maxBitrateByFps[fps];
    }

    const fallbackFps = SCREEN_SHARE_FPS_PRESETS.find((presetFps) => presetFps >= fps);
    if (Number.isFinite(resolutionPreset.maxBitrateByFps[fallbackFps])) {
        return resolutionPreset.maxBitrateByFps[fallbackFps];
    }

    return 20_000_000;
}

export function getScreenShareSettings() {
    const resolutionPreset =
        SCREEN_SHARE_RESOLUTION_PRESETS.find(
            (preset) => preset.id === screenShareSettingsState.selectedResolutionId
        ) || SCREEN_SHARE_RESOLUTION_PRESETS[1];

    const fps = SCREEN_SHARE_FPS_PRESETS.includes(screenShareSettingsState.selectedFps)
        ? screenShareSettingsState.selectedFps
        : 60;

    return {
        width: resolutionPreset.width,
        height: resolutionPreset.height,
        fps,
        livekit: {
            systemAudio: DEFAULT_SCREEN_SHARE_SYSTEM_AUDIO,
            contentHint: DEFAULT_SCREEN_SHARE_CONTENT_HINT,
            degradationPreference: DEFAULT_SCREEN_SHARE_DEGRADATION_PREFERENCE,
            screenShareEncoding: {
                maxFramerate: fps,
                maxBitrate: resolveScreenShareMaxBitrate(resolutionPreset, fps),
            },
        },
    };
}
