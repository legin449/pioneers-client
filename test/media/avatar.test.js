const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadAvatarContext(overrides = {}) {
    const sourcePath = path.resolve(__dirname, '../../src/media/avatar.js');
    const sourceCode = fs.readFileSync(sourcePath, 'utf8');
    const context = {
        Caller: '',
        activeCall: false,
        pc: null,
        cameraTrack: null,
        avatarVideoTrack: null,
        ...overrides
    };

    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(sourceCode, context, { filename: sourcePath });
    return context;
}

test('getAvatarInitial returns fallback and uppercased first letter', () => {
    const emptyCallerContext = loadAvatarContext({ Caller: '   ' });
    assert.equal(emptyCallerContext.getAvatarInitial(), '?');

    const namedCallerContext = loadAvatarContext({ Caller: 'oleg' });
    assert.equal(namedCallerContext.getAvatarInitial(), 'O');
});

test('getAvatarColor returns deterministic color from expected palette', () => {
    const context = loadAvatarContext();
    const palette = ['#EE6A59', '#F9AC67', '#4CAF50', '#3F51B5', '#009688', '#795548'];
    const firstColor = context.getAvatarColor('alice');
    const secondColor = context.getAvatarColor('alice');

    assert.equal(firstColor, secondColor);
    assert.ok(palette.includes(firstColor));
});

test('hasCallSessionNow depends on active call and peer state', () => {
    const activeCallContext = loadAvatarContext({ activeCall: true });
    assert.equal(activeCallContext.hasCallSessionNow(), true);

    const connectingPeerContext = loadAvatarContext({
        activeCall: false,
        pc: { connectionState: 'connecting' }
    });
    assert.equal(connectingPeerContext.hasCallSessionNow(), true);

    const disconnectedContext = loadAvatarContext({
        activeCall: false,
        pc: { connectionState: 'disconnected' }
    });
    assert.equal(disconnectedContext.hasCallSessionNow(), false);
});

test('getActiveVideoTrack prioritizes live camera track over avatar track', () => {
    const liveCameraTrack = { readyState: 'live' };
    const liveAvatarTrack = { readyState: 'live' };
    const context = loadAvatarContext({
        cameraTrack: liveCameraTrack,
        avatarVideoTrack: liveAvatarTrack
    });

    assert.equal(context.getActiveVideoTrack(), liveCameraTrack);

    context.cameraTrack = { readyState: 'ended' };
    assert.equal(context.getActiveVideoTrack(), liveAvatarTrack);
});
