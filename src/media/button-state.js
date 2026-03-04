/**
 * Synchronizes microphone button appearance with current mic track state.
 *
 * @returns {void}
 */
function updateMicButtonState() {
    const micEnabled = Boolean(micTrack && micTrack.readyState === 'live' && micTrack.enabled);
    micButton.classList.toggle('is-active', micEnabled);

    const icon = micButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = micEnabled
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 15C13.66 15 15 13.66 15 12V6C15 4.34 13.66 3 12 3C10.34 3 9 4.34 9 6V12C9 13.66 10.34 15 12 15Z" fill="currentColor"/><path d="M17 12C17 14.76 14.76 17 12 17C9.24 17 7 14.76 7 12H5C5 15.53 7.61 18.43 11 18.92V21H13V18.92C16.39 18.43 19 15.53 19 12H17Z" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 11H17C17 13.76 14.76 16 12 16C9.24 16 7 13.76 7 11H5C5 14.53 7.61 17.43 11 17.92V21H13V17.92C16.39 17.43 19 14.53 19 11Z" fill="currentColor"/><path d="M15 6V11C15 12.66 13.66 14 12 14C10.34 14 9 12.66 9 11V6C9 4.34 10.34 3 12 3C13.66 3 15 4.34 15 6Z" fill="currentColor"/><path d="M21 4L4 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    }
    micButton.title = micEnabled ? 'Mute microphone' : 'Unmute microphone';
    logMicrophoneState('updateMicButtonState', { micEnabled });
}

/**
 * Synchronizes camera button appearance with current camera track state.
 *
 * @returns {void}
 */
function updateCameraButtonState() {
    const cameraEnabled = Boolean(cameraTrack && cameraTrack.readyState === 'live');
    cameraButton.classList.toggle('is-active', cameraEnabled);

    const icon = cameraButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = cameraEnabled
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M17 10.5V7C17 6.45 16.55 6 16 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.55 18 17 17.55 17 17V13.5L21 17V7L17 10.5Z" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 7L17 10.5V7C17 6.45 16.55 6 16 6H8.83L21 18.17V7Z" fill="currentColor"/><path d="M2.81 2.81L1.39 4.22L3.17 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.45 18 16.84 17.72 16.97 17.31L19.78 20.12L21.19 18.71L2.81 2.81Z" fill="currentColor"/></svg>';
    }
    cameraButton.title = cameraEnabled ? 'Turn camera off' : 'Turn camera on';
}

/**
 * Synchronizes screen share button appearance with current screen share state.
 *
 * @returns {void}
 */
function updateStreamButtonState() {
    const sharing = videoManager.streams.has("displayVideo");
    streamButton.classList.toggle('is-active', sharing);

    const icon = streamButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = sharing
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 3H4C2.9 3 2 3.9 2 5V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V5C22 3.9 21.1 3 20 3ZM20 19H4V5H20V19Z" fill="currentColor"/><rect x="8" y="8" width="8" height="8" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 3H4C2.9 3 2 3.9 2 5V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V5C22 3.9 21.1 3 20 3ZM20 19H4V5H20V19Z" fill="currentColor"/><rect x="8" y="8" width="8" height="8" fill="currentColor" fill-opacity="0.3"/></svg>';
    }
    streamButton.title = sharing ? 'Stop screen share' : 'Start screen share';
}

/**
 * Synchronizes quick mute button appearance with current quick mute mode state.
 *
 * @returns {void}
 */
function updateQuickMuteAllButtonState() {
    if (!quickMuteAllButton) {
        return;
    }

    const quickMuted = Boolean(quickMuteSnapshot);
    quickMuteAllButton.classList.toggle('is-active', quickMuted);

    const icon = quickMuteAllButton.querySelector('.btn-icon');
    if (icon) {
        icon.innerHTML = quickMuted
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14.5 5.5C14.5 4.12 13.38 3 12 3C10.62 3 9.5 4.12 9.5 5.5V12C9.5 13.38 10.62 14.5 12 14.5C13.38 14.5 14.5 13.38 14.5 12V5.5Z" fill="currentColor"/><path d="M17 11.5C17 14.26 14.76 16.5 12 16.5C9.24 16.5 7 14.26 7 11.5H5C5 14.79 7.39 17.54 10.5 18.1V21H13.5V18.1C16.61 17.54 19 14.79 19 11.5H17Z" fill="currentColor"/><path d="M20.49 3.51L3.51 20.49" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 15C13.66 15 15 13.66 15 12V6C15 4.34 13.66 3 12 3C10.34 3 9 4.34 9 6V12C9 13.66 10.34 15 12 15Z" fill="currentColor"/><path d="M17 12C17 14.76 14.76 17 12 17C9.24 17 7 14.76 7 12H5C5 15.53 7.61 18.43 11 18.92V21H13V18.92C16.39 18.43 19 15.53 19 12H17Z" fill="currentColor"/></svg>';
    }
    quickMuteAllButton.title = quickMuted ? 'Restore previous media state' : 'Quick mute all streams';
}

const DEFAULT_SCREEN_SHARE_SETTINGS = {
    width: 2560,
    height: 1440,
    fps: 120
};

/**
 * Reads positive integer from an input element and falls back when invalid.
 *
 * @param {HTMLInputElement|null} input - Input that may contain a numeric value.
 * @param {number} fallback - Default value when input is empty or invalid.
 * @returns {number}
 */
function readPositiveNumber(input, fallback) {
    if (!input || input.value.trim() === '') {
        return fallback;
    }

    const parsed = Number(input.value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        return fallback;
    }

    return Math.round(parsed);
}

/**
 * Builds screen share constraints based on UI fields and defaults.
 *
 * @returns {{width: number, height: number, fps: number}}
 */
function getScreenShareSettings() {
    const width = readPositiveNumber(streamWidthInput, DEFAULT_SCREEN_SHARE_SETTINGS.width);
    const height = readPositiveNumber(streamHeightInput, DEFAULT_SCREEN_SHARE_SETTINGS.height);
    const fps = readPositiveNumber(streamFpsInput, DEFAULT_SCREEN_SHARE_SETTINGS.fps);

    return {
        width,
        height,
        fps
    };
}
