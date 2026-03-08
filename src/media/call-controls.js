const APP_NAME = 'pioneers-client';
const SCREENSHARE_SINK_LABEL = `${APP_NAME}_stream_sink`;
const SCREENSHARE_SOURCE_LABEL = `${APP_NAME}_stream_source`;

/**
 * Loads native audio router addon for Linux screen-share audio routing.
 *
 * @returns {{startRouter?: Function, stopRouter?: Function, isRouterRunning?: Function}|null}
 */
function loadAudioRouterAddon() {
    if (typeof require !== 'function' || typeof process === 'undefined') {
        return null;
    }

    try {
        const path = require('node:path');
        const candidates = [];
        const addCandidate = (candidate) => {
            if (candidate && !candidates.includes(candidate)) {
                candidates.push(candidate);
            }
        };

        addCandidate(path.join(process.cwd(), 'build', 'modules', 'audio_router_rs.node'));

        if (typeof process.resourcesPath === 'string' && process.resourcesPath) {
            addCandidate(path.join(process.resourcesPath, 'modules', 'audio_router_rs.node'));
            addCandidate(path.join(process.resourcesPath, 'build', 'modules', 'audio_router_rs.node'));
            addCandidate(path.join(process.resourcesPath, 'app.asar.unpacked', 'build', 'modules', 'audio_router_rs.node'));
        }

        if (typeof __dirname === 'string' && __dirname) {
            addCandidate(path.resolve(__dirname, '..', '..', 'build', 'modules', 'audio_router_rs.node'));
            addCandidate(path.resolve(__dirname, '..', '..', '..', 'build', 'modules', 'audio_router_rs.node'));
        }

        for (const addonPath of candidates) {
            try {
                return require(addonPath);
            } catch (_error) {
                // Try the next known location.
            }
        }
    } catch (error) {
        console.warn('Audio router addon loader failed unexpectedly:', error);
    }

    console.warn('Audio router addon is unavailable, screen share will continue without virtual audio routing.');
    return null;
}

const audioRouterAddon = loadAudioRouterAddon();

/**
 * Starts native audio router to expose system mix as a virtual microphone.
 *
 * @returns {boolean}
 */
function ensureScreenShareAudioRouter() {
    if (!audioRouterAddon || typeof audioRouterAddon.startRouter !== 'function' || typeof audioRouterAddon.isRouterRunning !== 'function') {
        return false;
    }

    try {
        if (!audioRouterAddon.isRouterRunning()) {
            audioRouterAddon.startRouter({
                virtualSinkName: SCREENSHARE_SINK_LABEL,
                virtualMicName: SCREENSHARE_SOURCE_LABEL
            });
        }
        return true;
    } catch (error) {
        console.warn('Failed to start audio router for screen share:', error);
        return false;
    }
}

/**
 * Stops native audio router if it is currently running.
 *
 * @returns {void}
 */
function stopScreenShareAudioRouter() {
    if (!audioRouterAddon || typeof audioRouterAddon.stopRouter !== 'function' || typeof audioRouterAddon.isRouterRunning !== 'function') {
        return;
    }

    try {
        if (audioRouterAddon.isRouterRunning()) {
            audioRouterAddon.stopRouter();
        }
    } catch (error) {
        console.warn('Failed to stop audio router:', error);
    }
}

/**
 * Returns the preferred microphone device for screen sharing by label.
 *
 * @returns {Promise<MediaDeviceInfo|null>}
 */
async function getScreenShareMicrophoneDevice() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.find((device) =>
        device.kind === 'audioinput' && device.label === SCREENSHARE_SOURCE_LABEL
    ) || null;
}

/**
 * Adds preferred microphone audio tracks to screen share stream, if available.
 *
 * @param {MediaStream} nextDisplayStream
 * @returns {Promise<void>}
 */
async function addPreferredMicrophoneToScreenShare(nextDisplayStream) {
    try {
        const microphoneDevice = await getScreenShareMicrophoneDevice();
        if (!microphoneDevice) {
            return;
        }

        const microphoneStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId: { exact: microphoneDevice.deviceId },
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false
                },
            video: false
        });

        microphoneStream.getAudioTracks().forEach((track) => {
            nextDisplayStream.addTrack(track);
        });
    } catch (error) {
        console.warn('Failed to add preferred microphone to screen share stream:', error);
    }
}

/**
 * Creates a local preview stream that contains only display video tracks.
 *
 * @param {MediaStream} sourceStream
 * @returns {MediaStream}
 */
function createLocalScreenSharePreviewStream(sourceStream) {
    return new MediaStream(sourceStream.getVideoTracks());
}

/**
 * Starts screen sharing and publishes display stream into the current peer session.
 *
 * @returns {Promise<boolean>}
 */
/**
 * Starts screen sharing and publishes display stream into the current peer session.
 *
 * @returns {Promise<boolean>}
 */
async function startScreenShare() {
    const settings = getScreenShareSettings();
    const shouldIncludeAudio = settings.includeAudio !== false;
    const didStartAudioRouter = shouldIncludeAudio ? ensureScreenShareAudioRouter() : false;

    try {
        const nextDisplayStream = await getDisplayMediaWithLinuxAudioFallback(settings);
        if (shouldIncludeAudio) {
            await addPreferredMicrophoneToScreenShare(nextDisplayStream);
        }

        displayStream = nextDisplayStream;
        
        const localPreviewStream = createLocalScreenSharePreviewStream(displayStream);
        videoManager.addStream(localPreviewStream, "displayVideo");

        displayStream.getTracks().forEach((track) => {
            track.addEventListener('ended', () => {
                stopScreenShare();
            });
        });

        if (pc) {
            displayStream.getTracks().forEach((track) => {
                if (!displayStream) return;
                displaySender = pc.addTrack(track, displayStream);
            });
        }

        updateStreamButtonState();
        return true;
    } catch (error) {
        if (didStartAudioRouter) {
            stopScreenShareAudioRouter();
        }
        console.error('Screen share access failed:', error);
        return false;
    }
}

/**
 * Stops currently active screen share stream and unpublishes sender from peer.
 *
 * @returns {void}
 */
function stopScreenShare() {
    if (!displayStream && !videoManager.streams.has("displayVideo")) {
        return;
    }

    removeDisplayTracksFromPeer(pc, displayStream);

    if (displayStream) {
        displayStream.getTracks().forEach((track) => {
            if (track.readyState === 'live') {
                track.stop();
            }
        });
    }

    if (videoManager.streams.has("displayVideo")) {
        videoManager.removeStream("displayVideo");
    }

    displaySender = null;
    displayStream = null;
    stopScreenShareAudioRouter();
    updateStreamButtonState();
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
        states[streamId] = {
            muted: Boolean(videoElement.muted),
            volume: Number.isFinite(videoElement.volume) ? videoElement.volume : 1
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
        quickMuteSnapshot.videoPlaybackStates[streamId] = {
            muted: Boolean(videoElement.muted),
            volume: Number.isFinite(videoElement.volume) ? videoElement.volume : 1
        };
    }
}

/**
 * Force-mutes playback for all managed videos (remote camera/screen included).
 *
 * @returns {void}
 */
function muteAllVideoPlayback() {
    Array.from(videoManager.videoElements.values()).forEach((videoElement) => {
        if (!videoElement) return;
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

    if (snapshot.screenWasSharing && !videoManager.streams.has("displayVideo")) {
        const didStart = await startScreenShare();
        if (!didStart) {
            restored = false;
        }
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
            logMicrophoneState('restoreQuickMuteSnapshot', { stage: 'mic-restore-failed', message: error && error.message ? error.message : String(error) });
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
        screenWasSharing: videoManager.streams.has("displayVideo"),
        videoPlaybackStates: captureAllVideoPlaybackStates()
    };

    muteAllVideoPlayback();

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
function resetQuickMuteState() {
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
        streamPresetDropdown,
        streamFpsDropdown
    ].forEach((dropdown) => {
        if (dropdown) {
            dropdown.classList.remove('show');
        }
    });
    [
        micDeviceTrigger,
        cameraDeviceTrigger,
        streamPresetTrigger,
        streamFpsTrigger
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
        emptyOption.textContent = 'No devices';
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
    if (!streamPresetTrigger || !streamPresetDropdown || !streamFpsTrigger || !streamFpsDropdown) {
        return;
    }

    const resolutionPresets = getScreenShareResolutionPresets();
    const fpsPresets = getScreenShareFpsPresets();
    const selectedResolutionId = getSelectedScreenShareResolutionId();
    const selectedFps = getSelectedScreenShareFps();
    const includeAudio = getSelectedScreenShareIncludeAudio();

    streamPresetTrigger.textContent = selectedResolutionId;
    streamFpsTrigger.textContent = `${selectedFps} fps`;
    
    // Обновляем кнопку аудио
    if (streamAudioToggle) {
        const icon = streamAudioToggle.querySelector('.btn-icon');
        if (icon) {
            icon.innerHTML = includeAudio
                ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 9v6h4l5 5V4L7 9H3z" fill="currentColor"/><path d="M16 8c1.5 1.2 2.5 3 2.5 5s-1 3.8-2.5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19 5c2.5 2 4 5 4 8s-1.5 6-4 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
                : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 9v6h4l5 5V4L7 9H3z" fill="currentColor"/><path d="M21 4L4 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M16 8c1.5 1.2 2.5 3 2.5 5s-1 3.8-2.5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-opacity="0.3"/><path d="M19 5c2.5 2 4 5 4 8s-1.5 6-4 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-opacity="0.3"/></svg>';
        }
        streamAudioToggle.title = includeAudio ? 'Mute screen share audio' : 'Unmute screen share audio';
        streamAudioToggle.classList.toggle('is-active', includeAudio);
    }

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
async function refreshMediaDeviceDropdowns() {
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
            'Microphone',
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
            'Camera',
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
            micButton.title = 'No microphone devices';
            if (micDeviceTrigger) {
                micDeviceTrigger.title = 'No microphone devices';
            }
        } else {
            updateMicButtonState();
            if (micDeviceTrigger) {
                micDeviceTrigger.title = 'Select microphone device';
            }
        }

        if (!hasCameraDevices) {
            cameraButton.title = 'No camera devices';
            if (cameraDeviceTrigger) {
                cameraDeviceTrigger.title = 'No camera devices';
            }
        } else {
            updateCameraButtonState();
            if (cameraDeviceTrigger) {
                cameraDeviceTrigger.title = 'Select camera device';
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
    bindDropdownToggle(streamPresetTrigger, streamPresetDropdown);
    bindDropdownToggle(streamFpsTrigger, streamFpsDropdown);

    // Обновляем обработчик для кнопки аудио
    if (streamAudioToggle) {
        streamAudioToggle.addEventListener('click', () => {
            const nextIncludeAudio = !getSelectedScreenShareIncludeAudio();
            setSelectedScreenShareIncludeAudio(nextIncludeAudio);
            refreshScreenSharePresetDropdowns();
        });
    }

    [micDeviceDropdown, cameraDeviceDropdown, streamPresetDropdown, streamFpsDropdown]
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
    return Boolean(pc && ['new', 'connecting', 'connected'].includes(pc.connectionState));
}

function updateCallActionButtonState() {
    if (!callButton) {
        return;
    }

    const hasCallee = typeof Callee === 'string' && Callee.trim() !== '';
    const inCall = isCallSessionActive();
    const icon = callButton.querySelector('.btn-icon');

    callButton.classList.toggle('call-btn-end', inCall);
    callButton.disabled = !inCall && !hasCallee;
    callButton.title = inCall ? 'End call' : 'Start call';

    if (icon) {
        icon.innerHTML = inCall
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM12 4C16.41 4 20 7.59 20 12C20 13.85 19.37 15.55 18.31 16.9L7.1 5.69C8.45 4.63 10.15 4 12 4ZM12 20C7.59 20 4 16.41 4 12C4 10.15 4.63 8.45 5.69 7.1L16.9 18.31C15.55 19.37 13.85 20 12 20Z" fill="currentColor"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 15.5C18.8 15.5 17.6 15.3 16.5 14.9C16.2 14.8 15.8 14.9 15.6 15.1L13.2 17.5C10.4 16 8 13.6 6.5 10.8L8.9 8.4C9.1 8.2 9.2 7.8 9.1 7.5C8.7 6.4 8.5 5.2 8.5 4C8.5 3.5 8 3 7.5 3H4C3.5 3 3 3.5 3 4C3 13.4 10.6 21 20 21C20.5 21 21 20.5 21 20V16.5C21 16 20.5 15.5 20 15.5Z" fill="currentColor"/></svg>';
    }
}

callButton.addEventListener('click', async () => {
    if (isCallSessionActive()) {
        if (Callee) {
            sendCallSignal('call_ended', { reason: 'ended-by-user' }, Callee);
        }
        resetCallSession('ended-by-user');
        updateCallActionButtonState();
        return;
    }

    if (!Callee || !String(Callee).trim()) {
        return;
    }

    if (pc == null) {
        pc = new RTCPeerConnection(turn_config);
        updatePeerConnectionStatus(pc.connectionState);
        initListenersPeerConn();
    }
    ensureLocalCameraTile();
    try {
        await ensureMicTrack(true);
    } catch (error) {
        console.error('Microphone access failed:', error);
    }
    beginOutgoingCallAttempt();
    createOffer();
    setVideoPanelVisible(true);
    buttons.hidden = true;
    activeCall = false;
    syncMediaControlStates();
    updateCallActionButtonState();
});

streamButton.addEventListener('click', async () => {
    if (videoManager.streams.has("displayVideo")) {
        stopScreenShare();
    } else {
        await startScreenShare();
    }
});

micButton.addEventListener('click', async () => {
    await toggleMic();
    await refreshMediaDeviceDropdowns();
});

cameraButton.addEventListener('click', async () => {
    await toggleCam();
    await refreshMediaDeviceDropdowns();
});

if (quickMuteAllButton) {
    quickMuteAllButton.addEventListener('click', () => {
        toggleQuickMuteAll();
    });
}

endCall.addEventListener("click", () => {
    if (Callee) {
        sendCallSignal('call_ended', { reason: 'ended-by-user' }, Callee);
    }
    resetCallSession('ended-by-user');
    updateCallActionButtonState();
});

/**
 * Clears all streams from video manager and updates call-related UI flags.
 *
 * @returns {Promise<void>}
 */
async function emptyStreams() {
    videoManager.removeAllStreams();
    displaySender = null;
    displayStream = null;
    stopScreenShareAudioRouter();
    resetQuickMuteState();
    activeCall = false;
    syncMediaControlStates();
    updateCallActionButtonState();
}

syncMediaControlStates();
updateCallActionButtonState();
initMediaDeviceControls();
