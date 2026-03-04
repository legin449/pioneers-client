/**
 * Initializes DOM references and handlers for incoming call panel.
 *
 * @returns {void}
 */
function initIncomingCallUI() {
    incomingCallContainer = document.getElementById('incoming-call-container');
    incomingCallerName = document.getElementById('incoming-caller-name');
    acceptCallButton = document.getElementById('accept-call');
    rejectCallButton = document.getElementById('reject-call');
    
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
    
    incomingCallerName.textContent = callerName;
    pendingOffer = offer;
    incomingCallContainer.classList.remove('hidden');
    
    // Автоматически скрыть через 30 секунд если не ответили
    setTimeout(() => {
        if (!incomingCallContainer.classList.contains('hidden')) {
            rejectIncomingCall();
        }
    }, 30000);
}

/**
 * Accepts pending incoming call and starts local media preparation.
 *
 * @returns {Promise<void>}
 */
async function acceptIncomingCall() {
    incomingCallContainer.classList.add('hidden');
    activeCall = true;
    ensureLocalCameraTile();
    try {
        await ensureMicTrack(true);
    } catch (error) {
        console.error("Microphone access failed:", error);
    }
    syncLocalAvatarTile();
    
    // Обрабатываем сохраненный offer
    if (pendingOffer) {
        handleIncomingOffer(pendingOffer.caller, pendingOffer.data);
    }
    
    pendingOffer = null;
}

/**
 * Rejects pending incoming call and resets session state if needed.
 *
 * @returns {void}
 */
function rejectIncomingCall() {
    incomingCallContainer.classList.add('hidden');
    
    // Если был offer, можно отправить сигнал об отклонении
    if (pendingOffer) {
        // Опционально: отправить сигнал об отклонении вызова
        // sendCallSignal('reject', null, pendingOffer.caller);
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
    if (hasActiveCall()) {
        // Если есть активный звонок, принимаем offer без вопросов
        logger("Активный звонок обнаружен, принимаем offer автоматически");
        processOffer(caller, offerData);
    } else {
        // Если нет активного звонка, показываем плашку
        logger("Нет активного звонка, показываем плашку входящего вызова");
        showIncomingCall(caller, {
            caller: caller,
            data: offerData
        });
    }
}

/**
 * Processes offer SDP, creates peer connection when needed, and sends answer.
 *
 * @param {string} caller - Caller username.
 * @param {RTCSessionDescriptionInit|string} offerData - Offer SDP payload.
 * @returns {Promise<void>}
 */
async function processOffer(caller, offerData) {
    logger(turn_user)
    logger(turn_password)
    if (!pc) {
        pc = new RTCPeerConnection({
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' }
            ]
        });
        updatePeerConnectionStatus(pc.connectionState);
        initListenersPeerConn();
    }
    
    Callee = caller;
    ensureLocalCameraTile();
    // try {
    //     await ensureMicTrack(true);
    // } catch (error) {
    //     console.error("Microphone access failed:", error);
    // }
    
    try {
        await getOffer(offerData);
        buttons.hidden = false;
        callButton2.hidden = true;
        activeCall = true;
        logger("Offer обработан успешно");
    } catch (error) {
        console.error("Ошибка при обработке offer:", error);
        activeCall = false;
    }
}
