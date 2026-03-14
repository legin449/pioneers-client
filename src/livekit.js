import { Room, RoomEvent, Track } from 'livekit-client';
import { apiKey, Callee } from './auth-state.js';
import { sendCallSignal } from './websocket.js';
import { videoManager } from './webrtc.js';
import { buttons, callButton2, setVideoPanelVisible } from './ui/dom-elements.js';

const LIVEKIT_URL = 'wss://livekit.zloilegin.ru';
const LIVEKIT_TOKEN_PATH = 'http://192.168.77.54:8080/api/v1/GetToken';

let activeRoom = null;
const subscribedTrackEntries = new Map();

function getCurrentUsername() {
    return window.AppRuntime?.state?.auth?.authState?.username || '';
}

function getRuntimeState() {
    return window.AppRuntime?.state || null;
}

function publishLiveKitStatus(state) {
    if (window.AppRuntime && typeof window.AppRuntime.emit === 'function') {
        window.AppRuntime.emit('status:livekit', state);
    }
}

function syncLiveKitRuntime(partial = {}) {
    const runtimeState = getRuntimeState();
    if (!runtimeState) {
        return;
    }

    runtimeState.livekit = {
        ...runtimeState.livekit,
        ...partial
    };
}

function syncCallRuntime(active) {
    const runtimeState = getRuntimeState();
    if (!runtimeState) {
        return;
    }

    runtimeState.call.activeCall = Boolean(active);
}

function getParticipantIdentities(room) {
    if (!room || !room.remoteParticipants) {
        return [];
    }

    return Array.from(room.remoteParticipants.values()).map((participant) => participant.identity);
}

function updateRoomSnapshot(room, connectionState) {
    syncLiveKitRuntime({
        room,
        roomName: room?.name || '',
        connectionState,
        participants: getParticipantIdentities(room)
    });
    syncCallRuntime(connectionState === 'connected' || connectionState === 'reconnected');
    publishLiveKitStatus(connectionState);
}

function getTrackKey(track, publication, participant) {
    return publication?.trackSid || track?.sid || `${participant?.identity || 'remote'}-${track?.kind || 'track'}`;
}

function cleanupSubscribedTrack(trackKey) {
    const entry = subscribedTrackEntries.get(trackKey);
    if (!entry) {
        return;
    }

    if (entry.kind === Track.Kind.Video && entry.streamId) {
        videoManager.removeStream(entry.streamId);
    }

    if (entry.kind === Track.Kind.Audio && entry.element) {
        entry.element.remove();
    }

    subscribedTrackEntries.delete(trackKey);
}

function handleTrackSubscribed(track, publication, participant) {
    const trackKey = getTrackKey(track, publication, participant);
    cleanupSubscribedTrack(trackKey);

    if (track.kind === Track.Kind.Audio) {
        const audioElement = track.attach();
        audioElement.autoplay = true;
        audioElement.dataset.livekitTrackKey = trackKey;
        audioElement.style.display = 'none';
        document.body.appendChild(audioElement);
        subscribedTrackEntries.set(trackKey, {
            kind: Track.Kind.Audio,
            element: audioElement
        });
        return;
    }

    if (track.kind !== Track.Kind.Video) {
        return;
    }

    const attachedElement = track.attach();
    const mediaStream = attachedElement.srcObject instanceof MediaStream
        ? attachedElement.srcObject
        : new MediaStream([track.mediaStreamTrack]);
    const streamId = `livekit-${participant?.identity || 'remote'}-${trackKey}`;

    videoManager.addStream(mediaStream, streamId);
    track.detach(attachedElement);
    attachedElement.remove();

    subscribedTrackEntries.set(trackKey, {
        kind: Track.Kind.Video,
        streamId
    });
}

function handleTrackUnsubscribed(track, publication, participant) {
    cleanupSubscribedTrack(getTrackKey(track, publication, participant));
}

function cleanupLiveKitUi() {
    subscribedTrackEntries.forEach((_, trackKey) => {
        cleanupSubscribedTrack(trackKey);
    });

    setVideoPanelVisible(false);
    if (buttons) {
        buttons.hidden = true;
    }
    if (callButton2) {
        callButton2.hidden = false;
    }

    syncLiveKitRuntime({
        room: null,
        roomName: '',
        connectionState: 'disconnected',
        participants: []
    });
    syncCallRuntime(false);
    publishLiveKitStatus('disconnected');
}

function bindRoomEvents(room) {
    room.on(RoomEvent.Connected, () => {
        updateRoomSnapshot(room, 'connected');
    });
    room.on(RoomEvent.ConnectionStateChanged, (state) => {
        updateRoomSnapshot(room, String(state || 'disconnected'));
    });
    room.on(RoomEvent.Reconnecting, () => {
        updateRoomSnapshot(room, 'reconnecting');
    });
    room.on(RoomEvent.Reconnected, () => {
        updateRoomSnapshot(room, 'reconnected');
    });
    room.on(RoomEvent.ParticipantConnected, () => {
        updateRoomSnapshot(room, 'connected');
    });
    room.on(RoomEvent.ParticipantDisconnected, () => {
        updateRoomSnapshot(room, 'connected');
    });
    room.on(RoomEvent.TrackSubscribed, handleTrackSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, handleTrackUnsubscribed);
    room.on(RoomEvent.Disconnected, () => {
        if (activeRoom === room) {
            activeRoom = null;
            cleanupLiveKitUi();
        }
    });
}

export function hasActiveLiveKitCall() {
    return Boolean(activeRoom);
}

export function getActiveLiveKitRoom() {
    return activeRoom;
}

export async function GetLiveKitToken() {
    const username = getCurrentUsername();
    let token = '';

    try {
        const response = await fetch(LIVEKIT_TOKEN_PATH, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({ username })
        });

        const data = await response.json().catch(() => ({}));
        token = typeof data === 'string' ? data : String(data?.token || '');
    } catch (error) {
        console.error('Failed to fetch LiveKit token:', error);
    }

    return token;
}

export async function connectLiveKitRoom() {
    if (activeRoom) {
        return activeRoom;
    }

    syncLiveKitRuntime({
        room: null,
        roomName: '',
        connectionState: 'connecting',
        participants: []
    });
    syncCallRuntime(false);
    publishLiveKitStatus('connecting');

    const token = await GetLiveKitToken();
    if (!token) {
        cleanupLiveKitUi();
        throw new Error('LiveKit token is empty');
    }

    const room = new Room();
    bindRoomEvents(room);
    await room.connect(LIVEKIT_URL, token);

    activeRoom = room;
    updateRoomSnapshot(room, 'connected');
    setVideoPanelVisible(true);
    if (buttons) {
        buttons.hidden = false;
    }
    if (callButton2) {
        callButton2.hidden = false;
    }

    return room;
}

export async function startOutgoingLiveKitCall() {
    const room = await connectLiveKitRoom();
    if (Callee) {
        sendCallSignal('call', { provider: 'livekit' }, Callee);
    }
    return room;
}

export async function acceptIncomingLiveKitCall() {
    return connectLiveKitRoom();
}

export async function leaveLiveKitCall(reason = 'ended-by-user', options = {}) {
    const { notifyPeer = false } = options;
    const room = activeRoom;

    activeRoom = null;

    if (notifyPeer && Callee) {
        sendCallSignal('call_ended', { reason }, Callee);
    }

    if (room) {
        try {
            room.disconnect();
        } catch (error) {
            console.error('Failed to disconnect LiveKit room:', error);
        }
    }

    cleanupLiveKitUi();
}
