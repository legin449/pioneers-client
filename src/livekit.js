import { Room, RoomEvent, VideoPresets, Track, videoCodecs, VideoQuality, VideoResolution } from 'livekit-client';
const videoManager = new VideoStreamManager('video-container');

const webrtcRuntimeState = {
    outgoingCallTimeoutId: null,
    reconnectTimeoutId: null,
    reconnectWindowTimeoutId: null,
    reconnectAttempts: 0,
    isOutgoingCallAttempt: false,
    isResettingCallSession: false
};

async function SendCall(){
    logger("Send call to " + Callee)
    sendCallSignal('call', 'myroom', Callee)
}

/**
 * Marks that local user initiated call and starts timeout countdown.
 *
 * @returns {void}
 */
function beginOutgoingCallAttempt() {
    webrtcRuntimeState.isOutgoingCallAttempt = true;
    if (typeof startOutgoingCallMelody === 'function') {
        startOutgoingCallMelody();
    }
    scheduleOutgoingCallConnectTimeout();
}

/**
 * Starts 30s timeout for outgoing calls when connection is not established.
 *
 * @returns {void}
 */
function scheduleOutgoingCallConnectTimeout() {
    clearOutgoingCallConnectTimeout();

    if (!pc || !webrtcRuntimeState.isOutgoingCallAttempt) {
        return;
    }

    webrtcRuntimeState.outgoingCallTimeoutId = setTimeout(() => {
        if (!pc || pc.connectionState === 'connected') {
            return;
        }

        logger(`Outgoing call timeout after ${OUTGOING_CALL_CONNECT_TIMEOUT_MS / 1000}s, dropping call`);
        resetCallSession('outgoing-call-timeout');
    }, OUTGOING_CALL_CONNECT_TIMEOUT_MS);
}

/**
 * Clears pending outgoing call timeout timer.
 *
 * @returns {void}
 */
function clearOutgoingCallConnectTimeout() {
    webrtcRuntimeState.outgoingCallTimeoutId = clearTimer(webrtcRuntimeState.outgoingCallTimeoutId);
}

function clearTimer(timerId) {
    if (!timerId) {
        return null;
    }

    clearTimeout(timerId);
    return null;
}
