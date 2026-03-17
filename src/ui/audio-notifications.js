const appAudioNotificationsState = {
    context: null,
    enabled: true,
    lastPlayedAtByKind: Object.create(null),
    outgoingCallLoopTimeoutId: null,
    outgoingCallMelodyActive: false,
    outgoingCallActiveOscillators: new Set(),
};

const APP_NOTIFICATION_COOLDOWN_MS = 180;
const OUTGOING_CALL_RING_LOOP_MS = 1400;

function getAppAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
        return null;
    }

    if (
        !appAudioNotificationsState.context ||
        appAudioNotificationsState.context.state === 'closed'
    ) {
        appAudioNotificationsState.context = new AudioCtx();
    }

    return appAudioNotificationsState.context;
}

function scheduleTone(context, startTime, frequency, duration, gainValue, type = 'sine') {
    const oscillator = context.createOscillator();
    const gainNode = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startTime);

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(gainValue, startTime + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    oscillator.connect(gainNode);
    gainNode.connect(context.destination);

    oscillator.start(startTime);
    oscillator.stop(startTime + duration);
    return oscillator;
}

function playRemoteStreamNotification(context) {
    const cursor = context.currentTime + 0.01;
    scheduleTone(context, cursor, 520, 0.11, 0.065, 'triangle');
    scheduleTone(context, cursor + 0.13, 700, 0.14, 0.065, 'triangle');
}

function playChatMessageNotification(context) {
    const cursor = context.currentTime + 0.01;
    scheduleTone(context, cursor, 960, 0.08, 0.055, 'sine');
    scheduleTone(context, cursor + 0.1, 820, 0.09, 0.055, 'sine');
}

function playOutgoingCallBurst(context) {
    const cursor = context.currentTime + 0.01;
    const firstOscillator = scheduleTone(context, cursor, 460, 0.12, 0.06, 'square');
    const secondOscillator = scheduleTone(context, cursor + 0.16, 460, 0.1, 0.06, 'square');
    [firstOscillator, secondOscillator].forEach((oscillator) => {
        appAudioNotificationsState.outgoingCallActiveOscillators.add(oscillator);
        oscillator.addEventListener('ended', () => {
            appAudioNotificationsState.outgoingCallActiveOscillators.delete(oscillator);
        });
    });
}

export function startOutgoingCallMelody() {
    if (
        !appAudioNotificationsState.enabled ||
        appAudioNotificationsState.outgoingCallMelodyActive
    ) {
        return;
    }

    const context = getAppAudioContext();
    if (!context) {
        return;
    }

    appAudioNotificationsState.outgoingCallMelodyActive = true;
    if (context.state === 'suspended') {
        context.resume().catch(() => {});
    }

    const playLoop = () => {
        if (!appAudioNotificationsState.outgoingCallMelodyActive) {
            return;
        }
        playOutgoingCallBurst(context);
        appAudioNotificationsState.outgoingCallLoopTimeoutId = setTimeout(
            playLoop,
            OUTGOING_CALL_RING_LOOP_MS
        );
    };

    playLoop();
}

export function stopOutgoingCallMelody() {
    appAudioNotificationsState.outgoingCallMelodyActive = false;
    if (!appAudioNotificationsState.outgoingCallLoopTimeoutId) {
        appAudioNotificationsState.outgoingCallActiveOscillators.forEach((oscillator) => {
            try {
                oscillator.stop();
            } catch (_) {}
        });
        appAudioNotificationsState.outgoingCallActiveOscillators.clear();
        return;
    }

    clearTimeout(appAudioNotificationsState.outgoingCallLoopTimeoutId);
    appAudioNotificationsState.outgoingCallLoopTimeoutId = null;
    appAudioNotificationsState.outgoingCallActiveOscillators.forEach((oscillator) => {
        try {
            oscillator.stop();
        } catch (_) {}
    });
    appAudioNotificationsState.outgoingCallActiveOscillators.clear();
}

function playAppNotificationSound(kind) {
    if (!appAudioNotificationsState.enabled) {
        return;
    }

    const now = Date.now();
    const lastPlayedAt = appAudioNotificationsState.lastPlayedAtByKind[kind] || 0;
    if (now - lastPlayedAt < APP_NOTIFICATION_COOLDOWN_MS) {
        return;
    }

    const context = getAppAudioContext();
    if (!context) {
        return;
    }

    appAudioNotificationsState.lastPlayedAtByKind[kind] = now;

    if (context.state === 'suspended') {
        context.resume().catch(() => {});
    }

    if (kind === 'new-remote-stream') {
        playRemoteStreamNotification(context);
        return;
    }

    if (kind === 'new-chat-message') {
        playChatMessageNotification(context);
    }
}

window.playAppNotificationSound = playAppNotificationSound;
window.startOutgoingCallMelody = startOutgoingCallMelody;
window.stopOutgoingCallMelody = stopOutgoingCallMelody;
