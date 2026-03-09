const videoManager = new VideoStreamManager('video-container');
const OUTGOING_CALL_CONNECT_TIMEOUT_MS = 30000;
const WEBRTC_RECONNECT_DELAY_MS = 2000;
const WEBRTC_RECONNECT_TIMEOUT_MS = 30000;
const webrtcRuntimeState = {
    outgoingCallTimeoutId: null,
    reconnectTimeoutId: null,
    reconnectWindowTimeoutId: null,
    reconnectAttempts: 0,
    isOutgoingCallAttempt: false,
    isResettingCallSession: false
};
if (typeof pc === 'undefined') pc = null;
if (typeof turn_config === 'undefined') turn_config = null;
const remoteTrackEndBound = new WeakSet();
const remoteStreamLifecycleBound = new WeakSet();

function publishPeerStatus(state) {
    if (window.AppRuntime && typeof window.AppRuntime.emit === 'function') {
        window.AppRuntime.emit('status:peer', state);
    }
    if (typeof updatePeerConnectionStatus === 'function') {
        updatePeerConnectionStatus(state);
    }
}

function clearTimer(timerId) {
    if (!timerId) {
        return null;
    }

    clearTimeout(timerId);
    return null;
}

/**
 * Clears pending outgoing call timeout timer.
 *
 * @returns {void}
 */
function clearOutgoingCallConnectTimeout() {
    webrtcRuntimeState.outgoingCallTimeoutId = clearTimer(webrtcRuntimeState.outgoingCallTimeoutId);
}

/**
 * Clears pending WebRTC reconnect timer.
 *
 * @returns {void}
 */
function clearWebRtcReconnectTimer() {
    webrtcRuntimeState.reconnectTimeoutId = clearTimer(webrtcRuntimeState.reconnectTimeoutId);
}

/**
 * Clears pending WebRTC reconnect window timeout.
 *
 * @returns {void}
 */
function clearWebRtcReconnectWindowTimeout() {
    webrtcRuntimeState.reconnectWindowTimeoutId = clearTimer(webrtcRuntimeState.reconnectWindowTimeoutId);
}

function resetWebRtcReconnectState() {
    clearWebRtcReconnectTimer();
    clearWebRtcReconnectWindowTimeout();
    webrtcRuntimeState.reconnectAttempts = 0;
    webrtcRuntimeState.isOutgoingCallAttempt = false;
}

/**
 * Starts 30s reconnect window for interrupted peer connection.
 *
 * @param {string} reason - Diagnostic reconnect reason.
 * @returns {void}
 */
function startWebRtcReconnectWindow(reason) {
    if (webrtcRuntimeState.reconnectWindowTimeoutId) {
        return;
    }

    logger(`WebRTC reconnect window started (${WEBRTC_RECONNECT_TIMEOUT_MS / 1000}s) due to ${reason}`);
    webrtcRuntimeState.reconnectWindowTimeoutId = setTimeout(() => {
        webrtcRuntimeState.reconnectWindowTimeoutId = null;
        if (!pc || pc.connectionState === 'connected') {
            return;
        }
        resetCallSession(`webrtc-reconnect-timeout-${reason}`);
    }, WEBRTC_RECONNECT_TIMEOUT_MS);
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
 * Tries to restore peer connection with ICE restart and re-offer.
 *
 * @param {string} reason - Diagnostic reconnect reason.
 * @param {{forceOffer?: boolean}} [options] - Reconnect options.
 * @returns {Promise<void>}
 */
async function attemptWebRtcReconnect(reason, options = {}) {
    if (!pc || !Callee) {
        return;
    }

    const forceOffer = Boolean(options.forceOffer);
    if (pc.connectionState === 'connected' && !forceOffer) {
        return;
    }

    if (!socket || socket.readyState !== WebSocket.OPEN) {
        logger('WebRTC reconnect paused: signaling websocket is offline');
        return;
    }

    webrtcRuntimeState.reconnectAttempts += 1;
    logger(`Attempting WebRTC reconnect #${webrtcRuntimeState.reconnectAttempts} due to ${reason}${forceOffer ? ' (forced offer)' : ''}`);

    try {
        if (typeof pc.restartIce === 'function') {
            pc.restartIce();
        }
        const offer = await pc.createOffer({ iceRestart: true });
        await pc.setLocalDescription(offer);
        sendCallSignal('offer', offer, Callee);
        scheduleOutgoingCallConnectTimeout();
    } catch (error) {
        console.error('WebRTC reconnect attempt failed:', error);
    }

    if (pc && pc.connectionState !== 'connected' && webrtcRuntimeState.reconnectWindowTimeoutId) {
        scheduleWebRtcReconnect(reason);
    }
}

/**
 * Schedules next WebRTC reconnect attempt.
 *
 * @param {string} reason - Diagnostic reconnect reason.
 * @returns {void}
 */
function scheduleWebRtcReconnect(reason) {
    if (!pc || webrtcRuntimeState.reconnectTimeoutId) {
        return;
    }

    startWebRtcReconnectWindow(reason);

    webrtcRuntimeState.reconnectTimeoutId = setTimeout(async () => {
        webrtcRuntimeState.reconnectTimeoutId = null;
        await attemptWebRtcReconnect(reason);
    }, WEBRTC_RECONNECT_DELAY_MS);
}

/**
 * Resets current call session, closes peer connection and cleans related UI/media state.
 *
 * @param {string} [reason='unknown'] - Diagnostic reset reason.
 * @returns {void}
 */
function resetCallSession(reason = 'unknown') {
    if (webrtcRuntimeState.isResettingCallSession) {
        return;
    }

    webrtcRuntimeState.isResettingCallSession = true;
    clearOutgoingCallConnectTimeout();
    resetWebRtcReconnectState();

    try {
        if (pc) {
            try {
                pc.close();
            } catch (error) {
                console.error('Failed to close peer connection:', error);
            }
            pc = null;
        }

        if (typeof emptyStreams === 'function') {
            emptyStreams();
        }
        if (typeof cleanupLocalMedia === 'function') {
            cleanupLocalMedia();
        }
        if (typeof resetRemoteAvatarState === 'function') {
            resetRemoteAvatarState();
        }
        if (typeof resetQuickMuteState === 'function') {
            resetQuickMuteState();
        }

        if (typeof setVideoPanelVisible === 'function') {
            setVideoPanelVisible(false);
        }
        buttons.hidden = true;
        callButton2.hidden = false;
        activeCall = false;
        publishPeerStatus('disconnected');
        if (typeof updateCallActionButtonState === 'function') {
            updateCallActionButtonState();
        }

        if (typeof syncLocalAvatarTile === 'function') {
            syncLocalAvatarTile();
        }
        if (typeof stopIncomingCallMelody === 'function') {
            stopIncomingCallMelody();
        }
        if (typeof stopOutgoingCallMelody === 'function') {
            stopOutgoingCallMelody();
        }

        if (incomingCallContainer) {
            incomingCallContainer.classList.add('hidden');
        }
        pendingOffer = null;
        logger(`Call session reset: ${reason}`);
    } finally {
        webrtcRuntimeState.isResettingCallSession = false;
    }
}

/**
 * Creates local SDP offer and sends it through signaling.
 *
 * @returns {Promise<void>}
 */
async function createOffer() {
    if (!pc) {
        console.warn('Skip createOffer: peer connection is missing');
        return;
    }

    try {
        const offer = await pc.createOffer();
        logger(offer);
        await pc.setLocalDescription(offer);
        sendCallSignal('offer', offer, Callee);
    } catch (error) {
        console.error('Failed to create/send offer:', error);
        if (typeof logger === 'function') {
            logger({ scope: 'webrtc', action: 'createOffer', error: String(error) });
        }
        throw error;
    }
}

/**
 * Applies remote SDP answer received from signaling.
 *
 * @param {RTCSessionDescriptionInit} answer - Remote answer.
 * @returns {Promise<void>}
 */
async function getAnswer(answer) {
    if (!pc) {
        console.warn('Skip getAnswer: peer connection is missing');
        return;
    }

    if (!answer) {
        console.warn('Skip getAnswer: answer payload is empty');
        return;
    }

    try {
        await pc.setRemoteDescription(
            new RTCSessionDescription(answer),
        );
        if (typeof stopOutgoingCallMelody === 'function') {
            stopOutgoingCallMelody();
        }
        scheduleOutgoingCallConnectTimeout();
    } catch (error) {
        console.error('Failed to apply remote answer:', error);
        if (typeof logger === 'function') {
            logger({ scope: 'webrtc', action: 'getAnswer', error: String(error) });
        }
        throw error;
    }
}

/**
 * Applies incoming offer, generates local answer and sends it.
 *
 * @param {RTCSessionDescriptionInit} offer - Remote offer.
 * @returns {Promise<void>}
 */
async function getOffer(offer) {
    if (!pc) {
        console.warn('Skip getOffer: peer connection is missing');
        return;
    }

    if (!offer) {
        console.warn('Skip getOffer: offer payload is empty');
        return;
    }

    let normalizedOffer = offer;
    if (typeof offer === 'string') {
        try {
            normalizedOffer = JSON.parse(offer);
        } catch (_) {
            normalizedOffer = offer;
        }
    }

    try {
        logger(offer);
        await pc.setRemoteDescription(
	        new RTCSessionDescription(normalizedOffer),
        );
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendCallSignal('answer', answer, Callee);
    } catch (error) {
        console.error('Failed to process incoming offer:', error);
        if (typeof logger === 'function') {
            logger({ scope: 'webrtc', action: 'getOffer', error: String(error) });
        }
        throw error;
    }
}

/**
 * Subscribes to ICE candidate events and forwards candidates to signaling.
 *
 * @returns {Promise<void>}
 */
async function iceCandidate() {
    if (!pc) {
        return;
    }

    pc.addEventListener('icecandidate', event => {
        try {
            if (event.candidate) {
                sendCallSignal('candidate', event.candidate, Callee);
            }
        } catch (error) {
            console.error('Failed to send local ICE candidate:', error);
            if (typeof logger === 'function') {
                logger({ scope: 'webrtc', action: 'sendIceCandidate', error: String(error) });
            }
        }
    });
}

/**
 * Initializes all peer connection event listeners for call lifecycle handling.
 *
 * @returns {void}
 */
function initListenersPeerConn(){
    if (!pc) {
        console.warn('Skip initListenersPeerConn: peer connection is missing');
        return;
    }

    publishPeerStatus(pc ? pc.connectionState : 'disconnected');
    pc.addEventListener("negotiationneeded", (ev) => {
        logger(ev);
        createOffer().catch((error) => {
            console.error('Negotiation offer creation failed:', error);
        });
    });
    pc.ontrack = ({ streams: [stream] }) => {
        if (!stream) {
            console.warn('ontrack received without stream');
            return;
        }

        logger("something happend with streams");
        const isNewRemoteStream = !videoManager.streams.has(stream.id);
        try {
            videoManager.addStream(stream, stream.id);
            if (
                isNewRemoteStream &&
                typeof playAppNotificationSound === "function"
            ) {
                playAppNotificationSound('new-remote-stream');
            }
        } catch (error) {
            console.error('Failed to attach remote stream to video manager:', error);
        }
        if (typeof bindRemoteAvatarSync === 'function') {
            bindRemoteAvatarSync(stream);
        }
        bindRemoteStreamLifecycle(stream);
        stream.getTracks().forEach((track) => {
            bindRemoteTrackEndedListener(track, stream);
        });
        handleRemoteStreamStateChange(stream);
        logger(stream.getTracks());
    };

    pc.onconnectionstatechange = async (ev) => {
        const state = pc ? pc.connectionState : 'disconnected';
        publishPeerStatus(state);
        logger(state)
        if (state === 'connected') {
        clearOutgoingCallConnectTimeout();
        resetWebRtcReconnectState();
        if (typeof stopOutgoingCallMelody === 'function') {
            stopOutgoingCallMelody();
        }
        activeCall = true
        if (typeof setVideoPanelVisible === 'function') {
            setVideoPanelVisible(true);
        }
        buttons.hidden = false
        callButton2.hidden = false
        if (typeof updateCallActionButtonState === 'function') {
            updateCallActionButtonState();
        }
        syncLocalAvatarTile()
        }
        if (state === 'new' || state === 'connecting') {
        if (state === 'connecting' && typeof stopOutgoingCallMelody === 'function') {
            stopOutgoingCallMelody();
        }
        scheduleOutgoingCallConnectTimeout();
        if (typeof updateCallActionButtonState === 'function') {
            updateCallActionButtonState();
        }
        }
        if (state === 'disconnected' || state === 'failed') {
        console.log(`Peer connection ${state}, scheduling reconnect.`);
        if (typeof updateCallActionButtonState === 'function') {
            updateCallActionButtonState();
        }
        scheduleWebRtcReconnect(`connection-${state}`);
        return;
        }
        if (state === 'closed') {
        if (typeof updateCallActionButtonState === 'function') {
            updateCallActionButtonState();
        }
        resetCallSession(`connection-${state}`);
        }
    };
    iceCandidate();
}

/**
 * Kicks WebRTC restore flow when signaling websocket gets connected again.
 *
 * @param {{recoveredAfterWebSocketBlink?: boolean}} [context]
 * @returns {void}
 */
function handleWebSocketReconnected(context = {}) {
    if (!pc) {
        return;
    }

    const state = pc.connectionState;
    const wasWebSocketBlink = Boolean(context.recoveredAfterWebSocketBlink);

    if (state === 'connected' && !wasWebSocketBlink) {
        return;
    }

    if (!Callee || !socket || socket.readyState !== WebSocket.OPEN) {
        return;
    }

    // Try immediate re-offer after websocket recovery to restore signaling-driven WebRTC state.
    const shouldForceOffer = wasWebSocketBlink && state === 'connected';
    attemptWebRtcReconnect('websocket-reconnected', {
        forceOffer: shouldForceOffer
    });

    if (state !== 'connected') {
        scheduleWebRtcReconnect('websocket-reconnected');
    }
}

/**
 * Syncs remote stream visual state and removes tile when stream has no live tracks.
 *
 * @param {MediaStream} stream - Remote media stream.
 * @returns {void}
 */
function handleRemoteStreamStateChange(stream) {
    if (!stream) return;

    const hasLiveTracks = stream.getTracks().some((track) => track.readyState === 'live');
    if (!hasLiveTracks) {
        videoManager.removeStream(stream.id);
    }

    if (typeof syncRemoteAvatarTiles === 'function') {
        syncRemoteAvatarTiles();
    }
}

/**
 * Subscribes remote track state events once to detect camera stop on receiver side.
 *
 * @param {MediaStreamTrack} track - Remote track.
 * @param {MediaStream} stream - Owner stream.
 * @returns {void}
 */
function bindRemoteTrackEndedListener(track, stream) {
    if (!track || remoteTrackEndBound.has(track)) return;

    remoteTrackEndBound.add(track);
    track.addEventListener('mute', () => {
        handleRemoteStreamStateChange(stream);
    });
    track.addEventListener('unmute', () => {
        handleRemoteStreamStateChange(stream);
    });
    track.addEventListener('ended', () => {
        handleRemoteStreamStateChange(stream);
    });
}

/**
 * Subscribes remote stream lifecycle events once.
 *
 * @param {MediaStream} stream - Remote media stream.
 * @returns {void}
 */
function bindRemoteStreamLifecycle(stream) {
    if (!stream || remoteStreamLifecycleBound.has(stream)) return;

    remoteStreamLifecycleBound.add(stream);
    stream.getTracks().forEach((track) => {
        bindRemoteTrackEndedListener(track, stream);
    });
    stream.addEventListener('addtrack', (event) => {
        bindRemoteTrackEndedListener(event.track, stream);
        handleRemoteStreamStateChange(stream);
    });
    stream.addEventListener('removetrack', () => {
        handleRemoteStreamStateChange(stream);
    });
}
