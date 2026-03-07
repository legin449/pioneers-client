const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createClassList() {
    return {
        toggle() {}
    };
}

function createButtonStub() {
    return {
        classList: createClassList(),
        querySelector() {
            return { innerHTML: '' };
        },
        title: ''
    };
}

function loadButtonStateContext(overrides = {}) {
    const sourcePath = path.resolve(__dirname, '../../src/media/button-state.js');
    const sourceCode = fs.readFileSync(sourcePath, 'utf8');
    const context = {
        micTrack: null,
        cameraTrack: null,
        quickMuteSnapshot: null,
        logMicrophoneState() {},
        videoManager: { streams: new Map() },
        micButton: createButtonStub(),
        cameraButton: createButtonStub(),
        streamButton: createButtonStub(),
        quickMuteAllButton: createButtonStub(),
        ...overrides
    };

    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(sourceCode, context, { filename: sourcePath });
    return context;
}

test('screen share settings setters keep only allowed values', () => {
    const context = loadButtonStateContext();

    context.setSelectedScreenShareResolutionId('1440p');
    context.setSelectedScreenShareFps(120);

    const selected = context.getScreenShareSettings();
    assert.equal(selected.width, 2560);
    assert.equal(selected.height, 1440);
    assert.equal(selected.fps, 120);

    context.setSelectedScreenShareResolutionId('bad-resolution');
    context.setSelectedScreenShareFps(777);

    const unchanged = context.getScreenShareSettings();
    assert.equal(unchanged.width, 2560);
    assert.equal(unchanged.height, 1440);
    assert.equal(unchanged.fps, 120);
});
