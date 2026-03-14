import {resetCallSession, initListenersPeerConn, pc, turn_config} from './webrtc.js';
import {Callee, setCallee} from './auth-state.js';
const INCOMING_RING_LOOP_MS = 1700;
const INCOMING_OFFER_TIMEOUT_MS = 30000;
const incomingState = {
    ringContext: null,
    ringLoopTimeoutId: null,
    ringActive: false,
    offerTimeoutId: null,
    activeOfferId: null  // Tracks the specific offer this timer belongs to
};

/**
 * Clears pending incoming-offer timeout timer.
 *
 * @returns {void}
 */
function clearIncomingOfferTimeout() {
    if (!incomingState.offerTimeoutId) {
        return;
    }

    clearTimeout(incomingState.offerTimeoutId);
    incomingState.offerTimeoutId = null;
    incomingState.activeOfferId = null;
}

/**
 * Plays one short incoming-call melody burst.
 *
 * @returns {void}
 */
function playIncomingRingBurst() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
        return;
    }

    if (!incomingState.ringContext || incomingState.ringContext.state === 'closed') {
        incomingState.ringContext = new AudioCtx();
    }

    if (incomingState.ringContext.state === 'suspended') {
        incomingState.ringContext.resume().catch(() => {});
    }

    const melody = [659.25, 783.99, 987.77];
    const noteDuration = 0.14;
    const pauseDuration = 0.05;
    let cursor = incomingState.ringContext.currentTime + 0.01;

    melody.forEach((frequency) => {
        const oscillator = incomingState.ringContext.createOscillator();
        const gainNode = incomingState.ringContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;

        gainNode.gain.setValueAtTime(0.0001, cursor);
        gainNode.gain.exponentialRampToValueAtTime(0.05, cursor + 0.01);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, cursor + noteDuration);

        oscillator.connect(gainNode);
        gainNode.connect(incomingState.ringContext.destination);

        oscillator.start(cursor);
        oscillator.stop(cursor + noteDuration);
        cursor += noteDuration + pauseDuration;
    });
}

/**
 * Starts incoming-call melody loop until call is accepted/rejected.
 *
 * @returns {void}
 */
function startIncomingCallMelody() {
    if (incomingState.ringActive) {
        return;
    }

    incomingState.ringActive = true;
    const scheduleLoop = () => {
        if (!incomingState.ringActive) {
            return;
        }
        playIncomingRingBurst();
        incomingState.ringLoopTimeoutId = setTimeout(scheduleLoop, INCOMING_RING_LOOP_MS);
    };

    scheduleLoop();
}

/**
 * Stops incoming-call melody loop and releases audio resources.
 *
 * @returns {void}
 */
function stopIncomingCallMelody() {
    incomingState.ringActive = false;
    if (incomingState.ringLoopTimeoutId) {
        clearTimeout(incomingState.ringLoopTimeoutId);
        incomingState.ringLoopTimeoutId = null;
    }

    if (incomingState.ringContext && incomingState.ringContext.state !== 'closed') {
        incomingState.ringContext.close().catch(() => {});
    }
    incomingState.ringContext = null;
}

/**
 * Initializes DOM references and handlers for incoming call panel.
 *
 * @returns {void}
 */
export function initIncomingCallUI() {
    try {
        incomingCallContainer = document.getElementById('incoming-call-container');
        incomingCallerName = document.getElementById('incoming-caller-name');
        acceptCallButton = document.getElementById('accept-call');
        rejectCallButton = document.getElementById('reject-call');
    } catch (error) {
        console.error('Failed to init incoming call UI:', error);
        return;
    }
    
    if (acceptCallButton) {
        acceptCallButton.addEventListener('click', acceptIncomingCall);
    }
    
    if (rejectCallButton) {
        rejectCallButton.addEventListener('click', rejectIncomingCall);
    }
}

/**
 * Shows incoming call banner and stores pending offer for further processing.
 *
 * @param {string} callerName - Display name of caller.
 * @param {{caller: string, data: RTCSessionDescriptionInit|string}} offer - Deferred offer payload.
 * @returns {void}
 */
function showIncomingCall(callerName, offer) {
    if (!incomingCallContainer || !incomingCallerName) {
        initIncomingCallUI();
    }

    if (!incomingCallContainer || !incomingCallerName) {
        console.error('Incoming call UI is not available');
        if (typeof logger === 'function') {
            logger({ scope: 'incoming', action: 'showIncomingCall', error: 'missing-dom-elements' });
        }
        return;
    }
    
    // Extract offerId from offer if available (for perfect negotiation)
    const offerId = (offer && offer.offerId) ? offer.offerId : `incoming-${Date.now()}`;
    
    incomingCallerName.textContent = callerName;
    pendingOffer = offer;
    incomingCallContainer.classList.remove('hidden');
    startIncomingCallMelody();

    // Clear previous timer and associate new one with this specific offer
    clearIncomingOfferTimeout();
    incomingState.activeOfferId = offerId;
    
    const scheduledOfferId = offerId;
    // Автоматически скрыть через 30 секунд если не ответили.
    incomingState.offerTimeoutId = setTimeout(() => {
        incomingState.offerTimeoutId = null;
        incomingState.activeOfferId = null;
        if (
            incomingState.activeOfferId === scheduledOfferId &&
            incomingCallContainer &&
            !incomingCallContainer.classList.contains('hidden')
        ) {
            rejectIncomingCall();
        }
    }, INCOMING_OFFER_TIMEOUT_MS);
}

/**
 * Accepts pending incoming call and starts local media preparation.
 *
 * @returns {Promise<void>}
 */
async function acceptIncomingCall() {
    clearIncomingOfferTimeout();
    stopIncomingCallMelody();
    incomingState.activeOfferId = null;
    if (incomingCallContainer) {
        incomingCallContainer.classList.add('hidden');
    }
    activeCall = true;
    setVideoPanelVisible(true);
    ensureLocalCameraTile();
    try {
        await ensureMicTrack(true);
    } catch (error) {
        console.error("Microphone access failed:", error);
    }
    syncLocalAvatarTile();
    
    // Обрабатываем сохраненный offer
    if (pendingOffer && pendingOffer.caller && pendingOffer.data) {
        handleIncomingOffer(pendingOffer.caller, pendingOffer.data);
    } else if (pendingOffer) {
        console.warn('Pending offer has invalid structure:', pendingOffer);
    }
    
    pendingOffer = null;
}

/**
 * Rejects pending incoming call and resets session state if needed.
 *
 * @returns {void}
 */
function rejectIncomingCall() {
    clearIncomingOfferTimeout();
    stopIncomingCallMelody();
    incomingState.activeOfferId = null;
    if (incomingCallContainer) {
        incomingCallContainer.classList.add('hidden');
    }
    
    // Если был offer, можно отправить сигнал об отклонении
    if (pendingOffer) {
        // Опционально: отправить сигнал об отклонении вызова
        sendCallSignal('reject', null, pendingOffer.caller);
    }
    
    // Закрываем peer connection если он был создан
    if (pc) {
        resetCallSession('incoming-call-rejected');
    }
    
    pendingOffer = null;
}

/**
 * Checks whether call is active from UI flag or peer connection state.
 *
 * @returns {boolean}
 */
function hasActiveCall() {
    return activeCall || (pc && pc.connectionState === 'connected');
}

/**
 * Routes incoming offer either to auto-processing or to accept/reject banner.
 *
 * @param {string} caller - Caller username.
 * @param {RTCSessionDescriptionInit|string} offerData - Offer SDP payload.
 * @returns {void}
 */
function handleIncomingOffer(caller, offerData) {
    if (!caller || !offerData) {
        console.warn('Skip incoming offer: missing caller or offer data', { caller, offerData });
        return;
    }

    // Check for active call - includes Callee validation to prevent race condition
    // Race condition: activeCall === true && !Callee means we're in transition state
    const hasEstablishedCall = activeCall && Callee;
    const hasActivePeerConnection = pc && pc.connectionState === 'connected';
    
    if (hasEstablishedCall || hasActivePeerConnection) {
        // If we have an established call with a known callee
        if (Callee && caller !== Callee) {
            logger(`Incoming offer from ${caller} rejected: active call with ${Callee}`);
            sendCallSignal('reject', { reason: 'busy' }, caller);
            return;
        }

        // If activeCall is true but Callee is not set (race condition window),
        // or caller matches current Callee, accept the offer
        if (!Callee || caller === Callee) {
            logger("Активный звонок обнаружен, принимаем offer текущего собеседника автоматически");
            processOffer(caller, offerData);
            return;
        }
    }

    // No active call - show incoming call banner
    logger("Нет активного звонка, показываем плашку входящего вызова");
    showIncomingCall(caller, {
        caller: caller,
        data: offerData
    });
}

/**
 * Processes offer SDP, creates peer connection when needed, and sends answer.
 *
 * @param {string} caller - Caller username.
 * @param {RTCSessionDescriptionInit|string} offerData - Offer SDP payload.
 * @returns {Promise<void>}
 */
async function processOffer(caller, offerData) {
    if (!pc) {
        try {
            pc = new RTCPeerConnection(turn_config);
        } catch (error) {
            console.error('Failed to create RTCPeerConnection for incoming offer:', error);
            if (typeof logger === 'function') {
                logger({ scope: 'webrtc', action: 'create-peer-for-incoming-offer', error: String(error) });
            }
            return;
        }
        updatePeerConnectionStatus(pc.connectionState);
        initListenersPeerConn();
    }
    
    setCallee(caller);
    ensureLocalCameraTile();
    try {
        const shouldEnableMic = !(micTrack && micTrack.enabled);
        await ensureMicTrack(shouldEnableMic);
    } catch (error) {
        console.error("Microphone access failed:", error);
    }
    
    try {
        await getOffer(offerData);
        setVideoPanelVisible(true);
        buttons.hidden = false;
        callButton2.hidden = false;
        activeCall = true;
        if (typeof updateCallActionButtonState === 'function') {
            updateCallActionButtonState();
        }
        logger("Offer обработан успешно");
    } catch (error) {
        console.error("Ошибка при обработке offer:", error);
        activeCall = false;
        if (typeof updateCallActionButtonState === 'function') {
            updateCallActionButtonState();
        }
    }
}
