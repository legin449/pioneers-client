import { Room, RoomEvent, VideoPresets, Track, videoCodecs, VideoQuality, VideoResolution } from 'livekit-client';
import { VideoStreamManager } from './videoManager.js';
import {resetCallSession, pc} from './webrtc.js';
import {sendCallSignal} from './websocket.js'
import {Callee} from './auth-state.js';
import { apiKey } from './auth-state.js';
import { showIncomingCall } from './incoming.js';
const videoManager = new VideoStreamManager('video-container');

const webrtcRuntimeState = {
    outgoingCallTimeoutId: null,
    reconnectTimeoutId: null,
    reconnectWindowTimeoutId: null,
    reconnectAttempts: 0,
    isOutgoingCallAttempt: false,
    isResettingCallSession: false
};

export async function SendCall(){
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

export async function GetLiveKitToken() {
    let token;
    await fetch('http://192.168.77.54:8080/api/v1/GetToken', {
    method: 'POST', // Use POST method
    headers: {
        'Content-Type': 'application/json', // Specify content type
        'Authorization': 'Bearer ' + apiKey
    },
    body: JSON.stringify({ // Send data in the body
        username: AppRuntime.state.auth.authState.username,
    }),
    })
    .then(response => response.json())
    .then(data => token = data)
    .catch(error => console.error('Error:', error));
    return token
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

/**
 * Routes incoming offer either to auto-processing or to accept/reject banner.
 *
 * @param {string} caller - Caller username.
 * @returns {void}
 */
export async function handleIncomingCall(caller) {
    if (!caller) {
        console.warn('Skip incoming call: missing caller', { caller });
        return;
    }

    showIncomingCall(caller, {
        caller: caller
    });
}