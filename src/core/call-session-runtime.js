import { buttons, callButton2, setVideoPanelVisible } from '../ui/dom-elements.js';
import { logger } from '../ui/app-status.js';
import { stopOutgoingCallMelody } from '../ui/audio-notifications.js';
import { resetRemoteAvatarState, syncLocalAvatarTile } from '../media/avatar.js';
import { cleanupLocalMedia } from '../media/local-tracks.js';
import { emptyStreams, updateCallActionButtonState } from '../media/call-controls.js';
import { closeSoundpad } from '../features/call/soundpad.js';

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

function stopIncomingCallMelodyViaRuntime() {
    const runtime = window.AppRuntime;
    if (!runtime || typeof runtime.emit !== 'function') {
        return;
    }

    runtime.emit('incoming:stop-melody');
}

const runtime = window.AppRuntime;
if (runtime && typeof runtime.on === 'function') {
    runtime.on('call-session:reset-request', (payload) => {
        const reason = payload && typeof payload.reason === 'string'
            ? payload.reason
            : 'unknown';
        const skipLeave = Boolean(payload && payload.skipLeave);
        resetCallSession(reason, { skipLeave });
    });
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
    const hasActiveLiveKitCall = Boolean(window.AppRuntime?.state?.livekit?.room);
    if (!hasActiveLiveKitCall) {
        return;
    }

    const runtime = window.AppRuntime;
    if (!runtime || typeof runtime.emit !== 'function') {
        return;
    }

    runtime.emit('livekit:leave-request', {
        reason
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
        // Most callers want a full teardown; skipLeave is only for paths that already disconnected the room.
        leaveActiveLiveKitRoom(reason);
    }

    syncCallRuntime({ activeCall: false });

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
    stopIncomingCallMelodyViaRuntime();
    stopOutgoingCallMelody();
    hideIncomingCallBanner();
    updateCallActionButtonState();
    syncLocalAvatarTile();
    closeSoundpad();
    logger(`Call session reset: ${reason}`);
}
