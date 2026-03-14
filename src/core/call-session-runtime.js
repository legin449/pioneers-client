import { buttons, callButton2, setVideoPanelVisible } from '../ui/dom-elements.js';
import { logger } from '../ui/app-status.js';
import { stopIncomingCallMelody } from '../features/call/incoming.js';
import { stopOutgoingCallMelody } from '../ui/audio-notifications.js';
import { resetRemoteAvatarState, syncLocalAvatarTile } from '../media/avatar.js';
import { cleanupLocalMedia } from '../media/local-tracks.js';
import { emptyStreams, updateCallActionButtonState } from '../media/call-controls.js';

export let activeCall = false;

function getRuntimeState() {
    return window.AppRuntime?.state || null;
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

function hideIncomingCallBanner() {
    const incomingCallContainer = document.getElementById('incoming-call-container');
    if (incomingCallContainer) {
        incomingCallContainer.classList.add('hidden');
    }
}

function exitDocumentFullscreen() {
    if (typeof document === 'undefined' || !document.fullscreenElement || typeof document.exitFullscreen !== 'function') {
        return;
    }

    document.exitFullscreen().catch((error) => {
        console.error('Failed to exit fullscreen during call reset:', error);
    });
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
        console.error('Failed to leave LiveKit room during call reset:', error);
    });
}

export function handleCallSessionSignalingReconnected(context = {}) {
    logger({
        scope: 'call-session',
        action: 'signaling-reconnected',
        context
    });
}

export function resetCallSession(reason = 'unknown', options = {}) {
    const { skipLeave = false } = options;
    if (!skipLeave) {
        leaveActiveLiveKitRoom(reason);
    }

    activeCall = false;
    syncCallRuntime({ activeCall: false });
    if (typeof window !== 'undefined') {
        window.activeCall = false;
    }

    emptyStreams();
    cleanupLocalMedia();
    resetRemoteAvatarState();
    exitDocumentFullscreen();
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
    updateCallActionButtonState();
    syncLocalAvatarTile();
    logger(`Call session reset: ${reason}`);
}

if (typeof window !== 'undefined') {
    window.activeCall = activeCall;
    window.resetCallSession = resetCallSession;
    window.handleCallSessionSignalingReconnected = handleCallSessionSignalingReconnected;
}
