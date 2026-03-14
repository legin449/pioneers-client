import { Room, RoomEvent, Track } from 'livekit-client';
import { apiKey, Callee } from './auth-state.js';
import { getLiveKitTokenUrl, getLiveKitUrl } from './config/server-config.js';
import { videoManager } from './core/video-manager-runtime.js';
import { buttons, callButton2, setVideoPanelVisible } from './ui/dom-elements.js';

const LOCAL_SCREEN_SHARE_STREAM_ID = 'displayVideo';
export const LIVEKIT_SCREEN_SHARE_EVENT_NAME = 'livekit:screen-share-preview-updated';

let activeRoom = null;
const subscribedTrackEntries = new Map();
const publishedLocalTracks = {
    microphone: null,
    camera: null,
    screenShare: null,
    screenShareAudio: null
};
const publishedLocalPublications = {
    microphone: null,
    camera: null,
    screenShare: null,
    screenShareAudio: null
};

function getCurrentUsername() {
    return window.AppRuntime?.state?.auth?.authState?.username || '';
}

function getCurrentCallee() {
    return window.AppRuntime?.state?.call?.callee || window.Callee || Callee || '';
}

function sanitizeRoomNamePart(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'user';
}

function buildOutgoingCallMetadata(callee) {
    const caller = sanitizeRoomNamePart(getCurrentUsername());
    const peer = sanitizeRoomNamePart(callee);
    const nonce = Math.random().toString(36).slice(2, 8);
    const createdAt = new Date().toISOString();
    const callId = `${Date.now()}-${nonce}`;

    return {
        provider: 'livekit',
        callId,
        createdAt,
        roomName: `call-${caller}-${peer}-${callId}`
    };
}

function getCurrentRuntimeTrack(trackKey) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.media) {
        return null;
    }

    if (trackKey === 'microphone') {
        return runtimeState.media.micTrack || null;
    }

    if (trackKey === 'camera') {
        return runtimeState.media.cameraTrack || null;
    }

    return null;
}

function getRuntimeState() {
    return window.AppRuntime?.state || null;
}

function sendAppSignal(type, data, to) {
    if (typeof window !== 'undefined' && typeof window.sendCallSignal === 'function') {
        return window.sendCallSignal(type, data, to);
    }

    console.warn(`Skip signaling "${type}": sendCallSignal is unavailable`);
    return false;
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

function getRemoteStreamId(track, publication, participant) {
    const identity = participant?.identity || 'remote';
    const source = publication?.source || track?.source || track?.kind || 'track';
    return `livekit-${identity}-${source}`;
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
    const streamId = getRemoteStreamId(track, publication, participant);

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

    if (videoManager.streams.has(LOCAL_SCREEN_SHARE_STREAM_ID)) {
        videoManager.removeStream(LOCAL_SCREEN_SHARE_STREAM_ID);
    }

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
    Object.keys(publishedLocalTracks).forEach((trackKey) => {
        publishedLocalTracks[trackKey] = null;
        publishedLocalPublications[trackKey] = null;
    });
    syncCallRuntime(false);
    publishLiveKitStatus('disconnected');
}

function emitScreenSharePreviewUpdated(stream = null) {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
        return;
    }

    window.dispatchEvent(new CustomEvent(LIVEKIT_SCREEN_SHARE_EVENT_NAME, {
        detail: { stream }
    }));
}

function getScreenShareTrackKey(source) {
    if (source === Track.Source.ScreenShare) {
        return 'screenShare';
    }

    if (source === Track.Source.ScreenShareAudio) {
        return 'screenShareAudio';
    }

    return null;
}

function syncScreenSharePublicationState(room = activeRoom) {
    const localParticipant = room?.localParticipant;
    const screenSharePublication = localParticipant?.getTrackPublication(Track.Source.ScreenShare) || null;
    const screenShareAudioPublication = localParticipant?.getTrackPublication(Track.Source.ScreenShareAudio) || null;

    publishedLocalPublications.screenShare = screenSharePublication;
    publishedLocalPublications.screenShareAudio = screenShareAudioPublication;
    publishedLocalTracks.screenShare = screenSharePublication?.track?.mediaStreamTrack || null;
    publishedLocalTracks.screenShareAudio = screenShareAudioPublication?.track?.mediaStreamTrack || null;
}

function buildLocalScreenSharePreviewStream(room = activeRoom) {
    syncScreenSharePublicationState(room);

    const videoTrack = publishedLocalTracks.screenShare;
    if (!videoTrack || videoTrack.readyState !== 'live') {
        return null;
    }

    const previewStream = new MediaStream([videoTrack]);
    const audioTrack = publishedLocalTracks.screenShareAudio;
    if (audioTrack && audioTrack.readyState === 'live') {
        previewStream.addTrack(audioTrack);
    }

    return previewStream;
}

function syncLocalScreenSharePreview(room = activeRoom) {
    const previewStream = buildLocalScreenSharePreviewStream(room);

    if (videoManager.streams.has(LOCAL_SCREEN_SHARE_STREAM_ID)) {
        videoManager.removeStream(LOCAL_SCREEN_SHARE_STREAM_ID);
    }

    if (!previewStream) {
        emitScreenSharePreviewUpdated(null);
        return null;
    }

    videoManager.addStream(previewStream, LOCAL_SCREEN_SHARE_STREAM_ID, {
        muted: true
    });
    emitScreenSharePreviewUpdated(previewStream);
    return previewStream;
}

async function syncPublicationMuteState(trackKey, track) {
    const publication = publishedLocalPublications[trackKey];
    if (!publication) {
        return;
    }

    if (trackKey === 'screenShare') {
        return;
    }

    const shouldMute = Boolean(track && track.readyState === 'live' && track.enabled === false);
    const isMuted = Boolean(publication.isMuted);

    if (shouldMute === isMuted) {
        return;
    }

    try {
        if (shouldMute) {
            await publication.mute();
        } else {
            await publication.unmute();
        }
    } catch (error) {
        console.error(`Failed to sync LiveKit ${trackKey} mute state:`, error);
    }
}

async function syncLocalTrackPublication(trackKey, explicitTrack = undefined) {
    if (!activeRoom) {
        return;
    }

    const track = explicitTrack === undefined ? getCurrentRuntimeTrack(trackKey) : explicitTrack;
    const previousTrack = publishedLocalTracks[trackKey];
    const previousPublication = publishedLocalPublications[trackKey];

    if (previousTrack && previousTrack !== track) {
        try {
            await activeRoom.localParticipant.unpublishTrack(previousTrack, false);
        } catch (error) {
            console.error(`Failed to unpublish LiveKit ${trackKey} track:`, error);
        }
        publishedLocalTracks[trackKey] = null;
        publishedLocalPublications[trackKey] = null;
    }

    if (!track || track.readyState !== 'live') {
        return;
    }

    if (publishedLocalTracks[trackKey] === track) {
        await syncPublicationMuteState(trackKey, track);
        return;
    }

    try {
        const publication = await activeRoom.localParticipant.publishTrack(track);
        publishedLocalTracks[trackKey] = track;
        publishedLocalPublications[trackKey] = publication;
        await syncPublicationMuteState(trackKey, track);
        syncLocalScreenSharePreview(activeRoom);
    } catch (error) {
        console.error(`Failed to publish LiveKit ${trackKey} track:`, error);
        publishedLocalPublications[trackKey] = previousPublication || null;
    }
}

export async function syncLiveKitLocalAudioTrack(track = undefined) {
    await syncLocalTrackPublication('microphone', track);
}

export async function syncLiveKitLocalVideoTrack(track = undefined) {
    await syncLocalTrackPublication('camera', track);
}

export async function syncLiveKitLocalMedia() {
    await syncLiveKitLocalAudioTrack();
    await syncLiveKitLocalVideoTrack();
}

export async function publishLiveKitScreenShareStream(stream) {
    const videoTrack = stream?.getVideoTracks?.()[0] || null;
    const audioTrack = stream?.getAudioTracks?.()[0] || null;

    await syncLocalTrackPublication('screenShare', videoTrack);
    await syncLocalTrackPublication('screenShareAudio', audioTrack);
}

export async function stopLiveKitScreenShare() {
    if (activeRoom) {
        try {
            await activeRoom.localParticipant.setScreenShareEnabled(false);
        } catch (error) {
            console.error('Failed to stop LiveKit screen share:', error);
        }
    }

    publishedLocalTracks.screenShare = null;
    publishedLocalTracks.screenShareAudio = null;
    publishedLocalPublications.screenShare = null;
    publishedLocalPublications.screenShareAudio = null;
    syncLocalScreenSharePreview();
}

export async function syncLiveKitScreenShareAudioMuted(muted) {
    const publication = publishedLocalPublications.screenShareAudio;
    if (!publication) {
        return;
    }

    try {
        if (muted) {
            await publication.mute();
        } else {
            await publication.unmute();
        }
    } catch (error) {
        console.error('Failed to sync LiveKit screen share audio mute state:', error);
    }
}

function buildLiveKitScreenShareOptions(settings = {}) {
    const width = Number(settings.width) > 0 ? Number(settings.width) : 1920;
    const height = Number(settings.height) > 0 ? Number(settings.height) : 1080;
    const fps = Number(settings.fps) > 0 ? Number(settings.fps) : 60;
    const livekitSettings = settings.livekit || {};
    const screenShareEncoding = livekitSettings.screenShareEncoding || {};

    return {
        captureOptions: {
            audio: true,
            systemAudio: livekitSettings.systemAudio || 'include',
            contentHint: livekitSettings.contentHint || 'motion',
            resolution: {
                width,
                height,
                frameRate: fps
            }
        },
        publishOptions: {
            degradationPreference: livekitSettings.degradationPreference || 'maintain-framerate',
            screenShareEncoding: {
                maxFramerate: Number(screenShareEncoding.maxFramerate) > 0
                    ? Number(screenShareEncoding.maxFramerate)
                    : fps,
                maxBitrate: Number(screenShareEncoding.maxBitrate) > 0
                    ? Number(screenShareEncoding.maxBitrate)
                    : 20_000_000
            }
        }
    };
}

export async function startLiveKitScreenShare(settings = {}) {
    if (!activeRoom) {
        throw new Error('LiveKit room is not connected');
    }

    const { captureOptions, publishOptions } = buildLiveKitScreenShareOptions(settings);

    await activeRoom.localParticipant.setScreenShareEnabled(true, captureOptions, publishOptions);

    const startedAt = Date.now();
    let previewStream = syncLocalScreenSharePreview(activeRoom);
    while (!previewStream && Date.now() - startedAt < 3000) {
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
        previewStream = syncLocalScreenSharePreview(activeRoom);
    }

    if (!previewStream) {
        throw new Error('LiveKit screen share track was not created');
    }

    return previewStream;
}

function handleLocalTrackPublished(publication) {
    const trackKey = getScreenShareTrackKey(publication?.source);
    if (!trackKey) {
        return;
    }

    publishedLocalPublications[trackKey] = publication || null;
    publishedLocalTracks[trackKey] = publication?.track?.mediaStreamTrack || null;
    syncLocalScreenSharePreview(activeRoom);
}

function handleLocalTrackUnpublished(publication) {
    const trackKey = getScreenShareTrackKey(publication?.source);
    if (!trackKey) {
        return;
    }

    publishedLocalPublications[trackKey] = null;
    publishedLocalTracks[trackKey] = null;
    syncLocalScreenSharePreview(activeRoom);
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
    room.on(RoomEvent.LocalTrackPublished, handleLocalTrackPublished);
    room.on(RoomEvent.LocalTrackUnpublished, handleLocalTrackUnpublished);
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

export function getLiveKitConnectionConfig() {
    return {
        url: getLiveKitUrl(),
        tokenUrl: getLiveKitTokenUrl()
    };
}

export async function GetLiveKitToken(options = {}) {
    const username = getCurrentUsername();
    const requestedRoomName = String(options.roomName || '').trim();
    const { tokenUrl } = getLiveKitConnectionConfig();
    let token = '';
    let roomName = requestedRoomName;

    try {
        const response = await fetch(tokenUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                username,
                roomName: requestedRoomName || undefined
            })
        });

        const data = await response.json().catch(() => ({}));
        token = typeof data === 'string' ? data : String(data?.token || '');
        if (data && typeof data === 'object' && typeof data.roomName === 'string' && data.roomName.trim()) {
            roomName = data.roomName.trim();
        }
    } catch (error) {
        console.error('Failed to fetch LiveKit token:', error);
    }

    return {
        token,
        roomName
    };
}

export async function connectLiveKitRoom(options = {}) {
    if (activeRoom) {
        return activeRoom;
    }

    const requestedRoomName = String(options.roomName || '').trim();

    syncLiveKitRuntime({
        room: null,
        roomName: requestedRoomName,
        connectionState: 'connecting',
        participants: []
    });
    syncCallRuntime(false);
    publishLiveKitStatus('connecting');

    const tokenResult = await GetLiveKitToken({
        roomName: requestedRoomName
    });
    if (!tokenResult?.token) {
        cleanupLiveKitUi();
        throw new Error('LiveKit token is empty');
    }

    const room = new Room();
    bindRoomEvents(room);
    const { url } = getLiveKitConnectionConfig();
    await room.connect(url, tokenResult.token);

    activeRoom = room;
    updateRoomSnapshot(room, 'connected');
    await syncLiveKitLocalMedia();
    setVideoPanelVisible(true);
    if (buttons) {
        buttons.hidden = false;
    }
    if (callButton2) {
        callButton2.hidden = false;
    }

    return room;
}

export async function startOutgoingLiveKitCall(options = {}) {
    const callee = String(options.callee || getCurrentCallee() || '').trim();
    const callMetadata = {
        ...buildOutgoingCallMetadata(callee),
        ...(options.callMetadata || {})
    };
    const room = await connectLiveKitRoom({
        roomName: callMetadata.roomName
    });
    if (callee) {
        sendAppSignal('call', {
            ...callMetadata,
            roomName: room.name || callMetadata.roomName
        }, callee);
    }
    return room;
}

export async function acceptIncomingLiveKitCall(callInfo = {}) {
    return connectLiveKitRoom({
        roomName: callInfo?.roomName || ''
    });
}

export async function leaveLiveKitCall(reason = 'ended-by-user', options = {}) {
    const { notifyPeer = false } = options;
    const room = activeRoom;

    activeRoom = null;

    const callee = getCurrentCallee();
    if (notifyPeer && callee) {
        sendAppSignal('call_ended', { reason }, callee);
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

if (typeof window !== 'undefined') {
    window.hasActiveLiveKitCall = hasActiveLiveKitCall;
    window.startOutgoingLiveKitCall = startOutgoingLiveKitCall;
    window.acceptIncomingLiveKitCall = acceptIncomingLiveKitCall;
    window.leaveLiveKitCall = leaveLiveKitCall;
    window.startLiveKitScreenShare = startLiveKitScreenShare;
    window.stopLiveKitScreenShare = stopLiveKitScreenShare;
    window.syncLiveKitScreenShareAudioMuted = syncLiveKitScreenShareAudioMuted;
}
