import { buttons, callButton2, setVideoPanelVisible } from './ui/dom-elements.js';
import { logger, updatePeerConnectionStatus } from './ui/app-status.js';
import { stopIncomingCallMelody } from './incoming.js';
import { stopOutgoingCallMelody } from './ui/audio-notifications.js';
import { resetRemoteAvatarState, syncLocalAvatarTile } from './media/avatar.js';
import { cleanupLocalMedia } from './media/local-tracks.js';
import { emptyStreams, updateCallActionButtonState } from './media/call-controls.js';

export let pc = null;
export let activeCall = false;
export let turn_config = null;

function getRuntimeState() {
    return window.AppRuntime?.state || null;
}

function syncWebRtcRuntime(partial = {}) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.webrtc) {
        return;
    }

    runtimeState.webrtc = {
        ...runtimeState.webrtc,
        ...partial
    };
}

function syncCallRuntime(partial = {}) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.call) {
        return;
    }

    runtimeState.call = {
        ...runtimeState.call,
        ...partial
    };
}

function publishPeerStatus(state) {
    if (window.AppRuntime && typeof window.AppRuntime.emit === 'function') {
        window.AppRuntime.emit('status:peer', state);
    }
    updatePeerConnectionStatus(state);
}

function hideIncomingCallBanner() {
    const incomingCallContainer = document.getElementById('incoming-call-container');
    if (incomingCallContainer) {
        incomingCallContainer.classList.add('hidden');
    }
}

function leaveActiveLiveKitRoom(reason) {
    if (typeof window === 'undefined') {
        return;
    }

    const hasActiveLiveKitCall = typeof window.hasActiveLiveKitCall === 'function'
        ? window.hasActiveLiveKitCall()
        : Boolean(window.AppRuntime?.state?.livekit?.room || window.livekitRoom);

    if (!hasActiveLiveKitCall || typeof window.leaveLiveKitCall !== 'function') {
        return;
    }

    Promise.resolve(window.leaveLiveKitCall(reason, { notifyPeer: false })).catch((error) => {
        console.error('Failed to leave LiveKit room during legacy reset:', error);
    });
}

export function setTurnConfig(config) {
    turn_config = config || null;
    syncWebRtcRuntime({
        pc: null,
        turnConfig: turn_config
    });
}

export function beginOutgoingCallAttempt() {
    logger({
        scope: 'webrtc',
        action: 'begin-outgoing-call-attempt-ignored',
        reason: 'livekit-primary'
    });
}

export function handleWebSocketReconnected(context = {}) {
    logger({
        scope: 'webrtc',
        action: 'websocket-reconnected-ignored',
        context
    });
}

export function resetCallSession(reason = 'unknown') {
    leaveActiveLiveKitRoom(reason);

    pc = null;
    activeCall = false;
    syncWebRtcRuntime({ pc: null });
    syncCallRuntime({ activeCall: false });

    emptyStreams();
    cleanupLocalMedia();
    resetRemoteAvatarState();
    setVideoPanelVisible(false);
    if (buttons) {
        buttons.hidden = true;
    }
    if (callButton2) {
        callButton2.hidden = false;
    }
    stopIncomingCallMelody();
    stopOutgoingCallMelody();
    hideIncomingCallBanner();
    publishPeerStatus('disconnected');
    updateCallActionButtonState();
    syncLocalAvatarTile();
    logger(`Call session reset: ${reason}`);
}

if (typeof window !== 'undefined') {
    window.beginOutgoingCallAttempt = beginOutgoingCallAttempt;
    window.resetCallSession = resetCallSession;
    window.handleWebSocketReconnected = handleWebSocketReconnected;
}

syncWebRtcRuntime({
    pc: null,
    turnConfig: turn_config
});
publishPeerStatus('disconnected');
