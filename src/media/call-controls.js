/**
 * Starts screen sharing and publishes display stream into the current peer session.
 *
 * @returns {Promise<boolean>}
 */
async function startScreenShare() {
    const settings = getScreenShareSettings();

    try {
        const nextDisplayStream = await getDisplayMediaWithLinuxAudioFallback(settings);

        displayStream = nextDisplayStream;
        videoManager.addStream(displayStream, "displayVideo");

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

/**
 * Rebuilds select options for a device list and preserves chosen value.
 *
 * @param {HTMLSelectElement|null} select
 * @param {MediaDeviceInfo[]} devices
 * @param {string} selectedId
 * @param {string} fallbackPrefix
 * @returns {void}
 */
function fillDeviceSelect(select, devices, selectedId, fallbackPrefix) {
    if (!select) {
        return;
    }

    const previousValue = selectedId || select.value;
    select.innerHTML = '';

    if (!devices.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'No devices';
        select.appendChild(option);
        select.value = '';
        select.disabled = true;
        return;
    }

    devices.forEach((device, index) => {
        const option = document.createElement('option');
        option.value = device.deviceId;
        option.textContent = formatDeviceLabel(device, index, fallbackPrefix);
        select.appendChild(option);
    });

    select.disabled = false;
    const nextValue = devices.some((device) => device.deviceId === previousValue)
        ? previousValue
        : devices[0].deviceId;

    select.value = nextValue;
}

/**
 * Refreshes microphone/camera dropdown options and selected values.
 *
 * @returns {Promise<void>}
 */
async function refreshMediaDeviceDropdowns() {
    if (!micDeviceSelect || !cameraDeviceSelect) {
        return;
    }

    try {
        const { audioInputs, videoInputs } = await listInputDevices();
        const selectedMic = getPreferredMicDeviceId() || getCurrentMicDeviceId();
        const selectedCamera = getPreferredCameraDeviceId() || getCurrentCameraDeviceId();

        fillDeviceSelect(micDeviceSelect, audioInputs, selectedMic, 'Microphone');
        fillDeviceSelect(cameraDeviceSelect, videoInputs, selectedCamera, 'Camera');

        const hasMicDevices = audioInputs.length > 0;
        const hasCameraDevices = videoInputs.length > 0;

        micButton.disabled = !hasMicDevices;
        cameraButton.disabled = !hasCameraDevices;

        if (!hasMicDevices) {
            micButton.title = 'No microphone devices';
        }

        if (!hasCameraDevices) {
            cameraButton.title = 'No camera devices';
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
    if (!micDeviceSelect || !cameraDeviceSelect) {
        return;
    }

    micDeviceSelect.addEventListener('change', async (event) => {
        const value = event.target.value || '';
        try {
            await setPreferredMicDevice(value);
        } catch (error) {
            console.error('Failed to switch microphone device:', error);
        } finally {
            await refreshMediaDeviceDropdowns();
        }
    });

    cameraDeviceSelect.addEventListener('change', async (event) => {
        const value = event.target.value || '';
        try {
            await setPreferredCameraDevice(value);
        } catch (error) {
            console.error('Failed to switch camera device:', error);
        } finally {
            await refreshMediaDeviceDropdowns();
        }
    });

    if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
        navigator.mediaDevices.addEventListener('devicechange', () => {
            refreshMediaDeviceDropdowns();
        });
    }

    refreshMediaDeviceDropdowns();
}

callButton.addEventListener('click', async () => {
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
    buttons.hidden = true;
    callButton2.hidden = true;
    activeCall = false;
    syncMediaControlStates();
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
    resetQuickMuteState();
    activeCall = false;
    syncMediaControlStates();
}

syncMediaControlStates();
initMediaDeviceControls();
