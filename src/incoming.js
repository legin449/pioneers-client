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

// Показать плашку входящего вызова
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

// Принять входящий вызов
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

// Отклонить входящий вызов
function rejectIncomingCall() {
    incomingCallContainer.classList.add('hidden');
    
    // Если был offer, можно отправить сигнал об отклонении
    if (pendingOffer) {
        // Опционально: отправить сигнал об отклонении вызова
        // sendCallSignal('reject', null, pendingOffer.caller);
    }
    
    // Закрываем peer connection если он был создан
    if (pc && pc.connectionState === 'new') {
        pc.close();
        pc = null;
    }
    
    pendingOffer = null;
}

// Проверка активного звонка
function hasActiveCall() {
    return activeCall || (pc && pc.connectionState === 'connected');
}

// Обработка входящего offer с проверкой активного звонка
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

// Обработка offer (создание peer connection и т.д.)
async function processOffer(caller, offerData) {
    logger(turn_user)
    logger(turn_password)
    if (!pc) {
        pc = new RTCPeerConnection({
            iceServers: [
                { urls: [
                        "turn:" + url + ":3478?transport=udp", // Приоритет UDP
                        "turn:" + url + ":3478?transport=tcp", // Запасной TCP
                        "turns:" + url + ":5349?transport=tcp", // Зашифрованный TLS (рекомендуется)
                        "stun:stun.l.google.com:19302"
                        ],
                        username: turn_user,
                        credential: turn_password
                        }
                        ],
                        iceCandidatePoolSize: 10 // Опционально: размер пула ICE-кандидатов
    });
        initListenersPeerConn();
    }
    
    Callee = caller;
    ensureLocalCameraTile();
    try {
        await ensureMicTrack(true);
    } catch (error) {
        console.error("Microphone access failed:", error);
    }
    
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
