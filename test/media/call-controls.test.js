const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createClassList() {
    return {
        add() {},
        remove() {},
        toggle() {},
        contains() {
            return false;
        }
    };
}

function createElementStub() {
    return {
        classList: createClassList(),
        dataset: {},
        style: {},
        textContent: '',
        className: '',
        title: '',
        disabled: false,
        hidden: false,
        innerHTML: '',
        appendChild() {},
        addEventListener() {},
        querySelector() {
            return null;
        }
    };
}

function createButtonStub() {
    return {
        ...createElementStub(),
        querySelector() {
            return { innerHTML: '' };
        }
    };
}

function loadCallControlsContext(overrides = {}) {
    const sourcePath = path.resolve(__dirname, '../../src/media/call-controls.js');
    const sourceCode = fs.readFileSync(sourcePath, 'utf8');
    const context = {
        console,
        clearTimeout,
        setTimeout,
        videoManager: {
            streams: new Map(),
            videoElements: new Map(),
            addStream() {},
            removeStream() {},
            removeAllStreams() {}
        },
        document: {
            addEventListener() {},
            createElement: createElementStub
        },
        navigator: {
            mediaDevices: {
                addEventListener() {}
            }
        },
        getDisplayMediaWithLinuxAudioFallback: async () => ({ getTracks: () => [] }),
        removeDisplayTracksFromPeer() {},
        startCameraTrack: async () => {},
        ensureMicTrack: async () => {},
        stopCameraTrack() {},
        logMicrophoneState() {},
        syncLocalAvatarTile() {},
        updateMicButtonState() {},
        updateCameraButtonState() {},
        updateStreamButtonState() {},
        updateQuickMuteAllButtonState() {},
        listInputDevices: async () => ({ audioInputs: [], videoInputs: [] }),
        getPreferredMicDeviceId: () => '',
        getCurrentMicDeviceId: () => '',
        getPreferredCameraDeviceId: () => '',
        getCurrentCameraDeviceId: () => '',
        setPreferredMicDevice: async () => {},
        setPreferredCameraDevice: async () => {},
        sendCallSignal() {},
        resetCallSession() {},
        updatePeerConnectionStatus() {},
        initListenersPeerConn() {},
        beginOutgoingCallAttempt() {},
        createOffer() {},
        setVideoPanelVisible() {},
        toggleMic: async () => {},
        toggleCam: async () => {},
        getScreenShareSettings: undefined,
        micButton: createButtonStub(),
        cameraButton: createButtonStub(),
        streamButton: createButtonStub(),
        callButton: createButtonStub(),
        endCall: createButtonStub(),
        quickMuteAllButton: createButtonStub(),
        micDeviceDropdown: null,
        cameraDeviceDropdown: null,
        micDeviceTrigger: null,
        cameraDeviceTrigger: null,
        streamPresetDropdown: null,
        streamFpsDropdown: null,
        streamPresetTrigger: null,
        streamFpsTrigger: null,
        streamAudioDropdown: null,
        streamAudioTrigger: null,
        pc: null,
        Callee: '',
        buttons: { hidden: false },
        callButton2: { hidden: false },
        activeCall: false,
        turn_config: {},
        RTCPeerConnection: function RTCPeerConnection() {},
        micTrack: null,
        cameraTrack: null,
        quickMuteSnapshot: null,
        ...overrides
    };

    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(sourceCode, context, { filename: sourcePath });
    return context;
}

test('formatDeviceLabel returns fallback for empty labels', () => {
    const context = loadCallControlsContext();
    const explicitLabel = context.formatDeviceLabel({ label: 'USB Mic' }, 0, 'Microphone');
    const fallbackLabel = context.formatDeviceLabel({ label: '   ' }, 1, 'Microphone');

    assert.equal(explicitLabel, 'USB Mic');
    assert.equal(fallbackLabel, 'Microphone 2');
});

test('captureAllVideoPlaybackStates and restoreAllVideoPlayback preserve values', () => {
    const cameraVideo = { muted: false, volume: 0.4 };
    const displayVideo = { muted: true, volume: Number.NaN };
    const context = loadCallControlsContext({
        videoManager: {
            streams: new Map(),
            videoElements: new Map([
                ['cameraVideo', cameraVideo],
                ['displayVideo', displayVideo],
                ['brokenVideo', null]
            ]),
            addStream() {},
            removeStream() {},
            removeAllStreams() {}
        }
    });

    const snapshot = context.captureAllVideoPlaybackStates();
    assert.equal(snapshot.cameraVideo.muted, false);
    assert.equal(snapshot.cameraVideo.volume, 0.4);
    assert.equal(snapshot.displayVideo.muted, true);
    assert.equal(snapshot.displayVideo.volume, 1);

    cameraVideo.muted = true;
    cameraVideo.volume = 1;
    displayVideo.muted = false;
    displayVideo.volume = 0.1;

    context.restoreAllVideoPlayback(snapshot);
    assert.equal(cameraVideo.muted, false);
    assert.equal(cameraVideo.volume, 0.4);
    assert.equal(displayVideo.muted, true);
    assert.equal(displayVideo.volume, 1);
});

test('getScreenShareMicrophoneDevice returns virtual screen-share microphone by exact label', async () => {
    const preferredMic = {
        kind: 'audioinput',
        label: 'pioneers-client_stream_source',
        deviceId: 'preferred-device'
    };
    const context = loadCallControlsContext({
        navigator: {
            mediaDevices: {
                addEventListener() {},
                enumerateDevices: async () => ([
                    { kind: 'audioinput', label: 'Built-in Microphone', deviceId: 'default-device' },
                    { kind: 'videoinput', label: 'pioneers-client_stream_source', deviceId: 'camera-with-same-name' },
                    preferredMic
                ])
            }
        }
    });

    const result = await context.getScreenShareMicrophoneDevice();
    assert.equal(result, preferredMic);
});

test('addPreferredMicrophoneToScreenShare appends audio tracks from selected device', async () => {
    const addedTracks = [];
    const fakeDisplayStream = {
        addTrack(track) {
            addedTracks.push(track);
        }
    };
    let requestedDeviceId = null;
    const expectedTrack = { kind: 'audio', id: 'mic-track-1' };

    const context = loadCallControlsContext({
        navigator: {
            mediaDevices: {
                addEventListener() {},
                enumerateDevices: async () => ([
                    { kind: 'audioinput', label: 'pioneers-client_stream_source', deviceId: 'preferred-device' }
                ]),
                getUserMedia: async (constraints) => {
                    requestedDeviceId = constraints.audio.deviceId.exact;
                    return {
                        getAudioTracks: () => [expectedTrack]
                    };
                }
            }
        }
    });

    await context.addPreferredMicrophoneToScreenShare(fakeDisplayStream);

    assert.equal(requestedDeviceId, 'preferred-device');
    assert.deepEqual(addedTracks, [expectedTrack]);
});

test('startScreenShare adds captured display stream to local video manager', async () => {
    const fakeVideoTrack = {
        kind: 'video',
        addEventListener() {}
    };
    const fakeDisplayStream = {
        getTracks: () => [fakeVideoTrack],
        getVideoTracks: () => [fakeVideoTrack]
    };
    const added = [];

    const context = loadCallControlsContext({
        MediaStream: function MediaStream(tracks) {
            this.getTracks = () => tracks;
            this.getVideoTracks = () => tracks;
        },
        navigator: {
            mediaDevices: {
                addEventListener() {},
                enumerateDevices: async () => []
            }
        },
        getScreenShareSettings: () => ({ includeAudio: false }),
        getDisplayMediaWithLinuxAudioFallback: async () => fakeDisplayStream,
        videoManager: {
            streams: new Map(),
            videoElements: new Map(),
            addStream(stream, id) {
                added.push({ stream, id });
            },
            removeStream() {},
            removeAllStreams() {}
        }
    });

    const started = await context.startScreenShare();
    assert.equal(started, true);
    assert.equal(added.length, 1);
    assert.equal(added[0].id, 'displayVideo');
    assert.deepEqual(added[0].stream.getVideoTracks(), [fakeVideoTrack]);
});
