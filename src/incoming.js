import { setCallee } from './auth-state.js';
import { buttons, callButton2, setVideoPanelVisible } from './ui/dom-elements.js';
import { ensureLocalCameraTile, syncLocalAvatarTile } from './media/avatar.js';
import { ensureMicTrack, startCameraTrack } from './media/local-tracks.js';
import { updateCallActionButtonState } from './media/call-controls.js';

const INCOMING_RING_LOOP_MS = 1700;
const INCOMING_OFFER_TIMEOUT_MS = 30000;

const incomingState = {
    ringContext: null,
    ringLoopTimeoutId: null,
    ringActive: false,
    responseTimeoutId: null,
    pendingCall: null
};

function hasActiveLiveKitSession() {
    return Boolean(window.AppRuntime?.state?.livekit?.room || window.livekitRoom);
}

function hasActiveCallRuntime() {
    return Boolean(window.AppRuntime?.state?.call?.activeCall || window.activeCall);
}

function sendAppSignal(type, data, to) {
    if (typeof window !== 'undefined' && typeof window.sendCallSignal === 'function') {
        return window.sendCallSignal(type, data, to);
    }

    console.warn(`Skip signaling "${type}": sendCallSignal is unavailable`);
    return false;
}

function callLiveKitApi(methodName, ...args) {
    if (typeof window !== 'undefined' && typeof window[methodName] === 'function') {
        return window[methodName](...args);
    }

    throw new Error(`LiveKit API "${methodName}" is unavailable`);
}

function clearIncomingOfferTimeout() {
    if (!incomingState.responseTimeoutId) {
        return;
    }

    clearTimeout(incomingState.responseTimeoutId);
    incomingState.responseTimeoutId = null;
}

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

export function stopIncomingCallMelody() {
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

function getIncomingCallElements() {
    return {
        container: document.getElementById('incoming-call-container'),
        callerName: document.getElementById('incoming-caller-name'),
        acceptButton: document.getElementById('accept-call'),
        rejectButton: document.getElementById('reject-call')
    };
}

let incomingUiInitialized = false;

export function initIncomingCallUI() {
    if (incomingUiInitialized) {
        return;
    }

    const { acceptButton, rejectButton } = getIncomingCallElements();
    if (acceptButton) {
        acceptButton.addEventListener('click', acceptIncomingCall);
    }
    if (rejectButton) {
        rejectButton.addEventListener('click', rejectIncomingCall);
    }

    incomingUiInitialized = true;
}

function hideIncomingCall() {
    const { container } = getIncomingCallElements();
    if (container) {
        container.classList.add('hidden');
    }
}

export function showIncomingCall(callerName) {
    initIncomingCallUI();

    const { container, callerName: callerNameElement } = getIncomingCallElements();
    if (!container || !callerNameElement) {
        console.error('Incoming call UI is not available');
        return;
    }

    callerNameElement.textContent = callerName;
    container.classList.remove('hidden');
    startIncomingCallMelody();

    clearIncomingOfferTimeout();
    const scheduledCall = incomingState.pendingCall;
    incomingState.responseTimeoutId = setTimeout(() => {
        incomingState.responseTimeoutId = null;
        if (incomingState.pendingCall === scheduledCall) {
            rejectIncomingCall();
        }
    }, INCOMING_OFFER_TIMEOUT_MS);
}

function hasActiveCall() {
    return hasActiveLiveKitSession() || hasActiveCallRuntime();
}

export function handleIncomingCall(caller, data) {
    if (!caller) {
        console.warn('Skip incoming call: missing caller', { caller });
        return;
    }

    if (hasActiveCall()) {
        sendAppSignal('reject', { reason: 'busy' }, caller);
        return;
    }

    incomingState.pendingCall = { caller, data };
    showIncomingCall(caller);
}

async function acceptIncomingCall() {
    const pendingCall = incomingState.pendingCall;
    if (!pendingCall?.caller) {
        return;
    }

    clearIncomingOfferTimeout();
    stopIncomingCallMelody();
    hideIncomingCall();

    setCallee(pendingCall.caller);
    ensureLocalCameraTile();
    try {
        await startCameraTrack();
    } catch (error) {
        console.error('Camera access failed:', error);
    }
    try {
        await ensureMicTrack(true);
    } catch (error) {
        console.error('Microphone access failed:', error);
    }

    syncLocalAvatarTile();

    try {
        await callLiveKitApi('acceptIncomingLiveKitCall', pendingCall.data || {});
        setVideoPanelVisible(true);
        if (buttons) {
            buttons.hidden = false;
        }
        if (callButton2) {
            callButton2.hidden = false;
        }
    } catch (error) {
        console.error('Failed to accept incoming LiveKit call:', error);
    } finally {
        incomingState.pendingCall = null;
        updateCallActionButtonState();
    }
}

function rejectIncomingCall() {
    const pendingCall = incomingState.pendingCall;

    clearIncomingOfferTimeout();
    stopIncomingCallMelody();
    hideIncomingCall();

    if (pendingCall?.caller) {
        sendAppSignal('reject', null, pendingCall.caller);
    }

    incomingState.pendingCall = null;
    updateCallActionButtonState();
}
