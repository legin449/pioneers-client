var pc
const videoManager = new VideoStreamManager('video-container');
const PEER_CONNECTION_TIMEOUT_MS = 30000;
var peerConnectionTimeoutId = null;
var isResettingCallSession = false;

/**
 * Clears pending peer connection timeout timer.
 *
 * @returns {void}
 */
function clearPeerConnectionConnectTimeout() {
    if (peerConnectionTimeoutId) {
        clearTimeout(peerConnectionTimeoutId);
        peerConnectionTimeoutId = null;
    }
}

/**
 * Schedules timeout for non-connected peer connection states.
 *
 * @returns {void}
 */
function schedulePeerConnectionConnectTimeout() {
    clearPeerConnectionConnectTimeout();

    if (!pc) {
        return;
    }

    const state = pc.connectionState;
    if (state === 'connected' || state === 'closed' || state === 'failed' || state === 'disconnected') {
        return;
    }

    peerConnectionTimeoutId = setTimeout(() => {
        if (!pc || pc.connectionState === 'connected') {
            return;
        }

        logger(`Peer connection timeout after ${PEER_CONNECTION_TIMEOUT_MS / 1000}s, dropping call`);
        resetCallSession('connection-timeout');
    }, PEER_CONNECTION_TIMEOUT_MS);
}

/**
 * Resets current call session, closes peer connection and cleans related UI/media state.
 *
 * @param {string} [reason='unknown'] - Diagnostic reset reason.
 * @returns {void}
 */
function resetCallSession(reason = 'unknown') {
    if (isResettingCallSession) {
        return;
    }

    isResettingCallSession = true;
    clearPeerConnectionConnectTimeout();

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

        buttons.hidden = true;
        callButton2.hidden = false;
        activeCall = false;
        updatePeerConnectionStatus('disconnected');

        if (typeof syncLocalAvatarTile === 'function') {
            syncLocalAvatarTile();
        }

        if (incomingCallContainer) {
            incomingCallContainer.classList.add('hidden');
        }
        pendingOffer = null;
        logger(`Call session reset: ${reason}`);
    } finally {
        isResettingCallSession = false;
    }
}

/**
 * Builds initial letter for remote avatar fallback.
 *
 * @returns {string}
 */
function getRemoteAvatarInitial() {
    const source = (Callee || "").trim();
    if (!source) return "U";
    return source[0].toUpperCase();
}

/**
 * Deterministically picks color for remote avatar by seed hash.
 *
 * @param {string} seed - Seed used for color choice.
 * @returns {string}
 */
function getRemoteAvatarColor(seed) {
    const palette = ["#42A5F5", "#26A69A", "#FF7043", "#AB47BC", "#7E57C2", "#66BB6A"];
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
        hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return palette[Math.abs(hash) % palette.length];
}

/**
 * Updates remote tile avatar visibility for audio-only streams.
 *
 * @param {MediaStream} stream - Remote media stream.
 * @returns {void}
 */
function syncRemoteStreamAvatar(stream) {
    const streamId = stream.id;
    const hasAudio = stream.getAudioTracks().some(track => track.readyState === 'live');
    const hasVideo = stream.getVideoTracks().some(track => track.readyState === 'live');
    const showAvatar = hasAudio && !hasVideo;

    videoManager.setStreamAvatar(
        streamId,
        getRemoteAvatarInitial(),
        getRemoteAvatarColor(`${Callee || "remote"}:${streamId}`),
        showAvatar
    );
}

/**
 * Creates local SDP offer and sends it through signaling.
 *
 * @returns {Promise<void>}
 */
async function createOffer() {
    const offer = await pc.createOffer();
    logger(offer)
    await pc.setLocalDescription(offer);
    sendCallSignal('offer', offer, Callee);
}

/**
 * Applies remote SDP answer received from signaling.
 *
 * @param {RTCSessionDescriptionInit} answer - Remote answer.
 * @returns {Promise<void>}
 */
async function getAnswer(answer) {
    const value = answer
    await pc.setRemoteDescription(
        new RTCSessionDescription(value),
    );
}

/**
 * Applies incoming offer, generates local answer and sends it.
 *
 * @param {RTCSessionDescriptionInit} offer - Remote offer.
 * @returns {Promise<void>}
 */
async function getOffer(offer) {
    try {
        const value = JSON.parse(offer)
    } catch (error) {
        const value = offer
    }
    logger(offer)
    await pc.setRemoteDescription(
	    new RTCSessionDescription(offer),
    );
    // Создаём answer — ответ с нашими параметрами
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    // Отправляем ANSWER SDP собеседнику
    sendCallSignal('answer', answer, Callee); 
}

/**
 * Subscribes to ICE candidate events and forwards candidates to signaling.
 *
 * @returns {Promise<void>}
 */
async function iceCandidate() {
    pc.addEventListener('icecandidate', event => {
    if (event.candidate) {
        // Отправляем ICE кандидата собеседнику через сигналинг
        sendCallSignal('candidate', event.candidate, Callee);
    }
    });
}

/**
 * Initializes all peer connection event listeners for call lifecycle handling.
 *
 * @returns {void}
 */
function initListenersPeerConn(){
    updatePeerConnectionStatus(pc ? pc.connectionState : 'disconnected');
    schedulePeerConnectionConnectTimeout();
    pc.addEventListener("negotiationneeded", (ev) => {
        logger(ev)
        createOffer()
    })
    pc.ontrack = ({ streams: [stream] }) => {
        logger("something happend with streams")
        videoManager.addStream(stream, stream.id)
        stream.addEventListener('removetrack', () => {
            const hasLiveTracks = stream.getTracks().some(track => track.readyState === 'live');
            if (!hasLiveTracks) {
                videoManager.removeStream(stream.id);
            }
        });
        test = stream
        logger(stream.getTracks())
    }

    pc.onconnectionstatechange = async (ev) => {
        const state = pc ? pc.connectionState : 'disconnected';
        updatePeerConnectionStatus(state);
        logger(state)
        if (state == 'connected') {
        clearPeerConnectionConnectTimeout()
        activeCall = true
        buttons.hidden = false
        callButton2.hidden = true
        syncLocalAvatarTile()
        }
        if (state == 'new' || state == 'connecting') {
        schedulePeerConnectionConnectTimeout()
        }
        if (state == 'disconnected' || state == 'failed' || state == 'closed') {
        console.log(`Peer connection ${state}.`);
        resetCallSession(`connection-${state}`)
    }
    };
    iceCandidate()
}

/**
 * Sorts codec list by preferred mime type order.
 *
 * @param {RTCRtpCodecCapability[]} codecs - Codec list to sort.
 * @param {string[]} preferredOrder - Preferred mime type order.
 * @returns {RTCRtpCodecCapability[]}
 */
function sortByMimeTypes(codecs, preferredOrder) {
  return codecs.sort((a, b) => {
    const indexA = preferredOrder.indexOf(a.mimeType);
    const indexB = preferredOrder.indexOf(b.mimeType);
    const orderA = indexA >= 0 ? indexA : Number.MAX_VALUE;
    const orderB = indexB >= 0 ? indexB : Number.MAX_VALUE;
    return orderA - orderB;
  });
}
