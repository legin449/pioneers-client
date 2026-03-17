import { Room, RoomEvent, Track } from 'livekit-client';
import { getApiKey, getCallee } from '../auth/auth-state.js';
import { sendSignalPayload } from '../presence/signal-transport.js';
import { getLiveKitTokenUrl, getLiveKitUrl } from '../../config/server-config.js';
import { videoManager } from '../../core/video-manager-runtime.js';
import { buttons, callButton2, setVideoPanelVisible } from '../../ui/dom-elements.js';
import { logger } from '../../ui/app-status.js';
import {
    bindRemoteAvatarSync,
    clearRemoteAvatarParticipant,
    setRemoteAvatarParticipant,
} from '../../media/avatar.js';
import { getLiveKitLocalCameraTrack } from '../../media/camera-background.js';
import {
    initRoomParticipants,
    showRoomParticipants,
    hideRoomParticipants,
    setLocalParticipant,
    addParticipant,
    removeParticipant,
    clearParticipants,
    updateParticipantCameraState,
    updateParticipantMuteState,
} from './room-participants.js';

const LOCAL_SCREEN_SHARE_STREAM_ID = 'displayVideo';
export const LIVEKIT_SCREEN_SHARE_EVENT_NAME = 'livekit:screen-share-preview-updated';

let activeRoom = null;
let audioActivityContext = null;
// Rooms scheduled for disconnect stay in this set so late events do not rebuild UI state.
const ignoredRooms = new WeakSet();
const liveKitSessionState = {
    hadRemoteParticipants: false,
    aloneTimeoutId: null,
    isLeavingRoom: false,
};
const subscribedTrackEntries = new Map();
const audioActivityMonitors = new Map();
// We keep both raw tracks and LiveKit publications because some operations need the media track
// while others need publication-level mute/unpublish APIs.
const publishedLocalTracks = {
    microphone: null,
    camera: null,
    screenShare: null,
    screenShareAudio: null,
};
const publishedLocalPublications = {
    microphone: null,
    camera: null,
    screenShare: null,
    screenShareAudio: null,
};

function setPublishedLocalTrackState(trackKey, publication = null, track = undefined) {
    publishedLocalPublications[trackKey] = publication || null;

    if (track !== undefined) {
        publishedLocalTracks[trackKey] = track || null;
        return;
    }

    publishedLocalTracks[trackKey] = publication?.track?.mediaStreamTrack || null;
}

function clearPublishedLocalTrackState(trackKey) {
    setPublishedLocalTrackState(trackKey, null, null);
}

function resetPublishedLocalTrackState() {
    Object.keys(publishedLocalTracks).forEach((trackKey) => {
        clearPublishedLocalTrackState(trackKey);
    });
}

function getAudioActivityContext() {
    const AudioCtx =
        typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;

    if (!AudioCtx) {
        return null;
    }

    if (!audioActivityContext || audioActivityContext.state === 'closed') {
        audioActivityContext = new AudioCtx();
    }

    return audioActivityContext;
}

function setSpeakingState(streamId, speaking, intensity = 0) {
    if (!streamId || typeof videoManager.setStreamSpeaking !== 'function') {
        return;
    }

    videoManager.setStreamSpeaking(streamId, speaking, intensity);
}

function stopAudioActivityMonitor(monitorKey) {
    const monitor = audioActivityMonitors.get(monitorKey);
    if (!monitor) {
        return;
    }

    audioActivityMonitors.delete(monitorKey);

    if (monitor.rafId) {
        cancelAnimationFrame(monitor.rafId);
    }

    try {
        monitor.source?.disconnect();
    } catch (_) {
        // Ignore analyser disconnect cleanup errors.
    }

    try {
        monitor.analyser?.disconnect();
    } catch (_) {
        // Ignore analyser disconnect cleanup errors.
    }

    setSpeakingState(monitor.streamId, false, 0);
}

function stopMediaTrack(track) {
    if (!track || track.readyState !== 'live') {
        return;
    }

    try {
        track.stop();
    } catch (error) {
        console.error('Failed to stop media track:', error);
    }
}

function startAudioActivityMonitor(monitorKey, stream, streamId) {
    stopAudioActivityMonitor(monitorKey);

    if (!streamId || !stream || typeof stream.getAudioTracks !== 'function') {
        return;
    }

    const audioTracks = stream
        .getAudioTracks()
        .filter((track) => track && track.readyState === 'live');
    if (!audioTracks.length) {
        setSpeakingState(streamId, false, 0);
        return;
    }

    const context = getAudioActivityContext();
    if (!context) {
        return;
    }

    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.72;

    const source = context.createMediaStreamSource(new MediaStream(audioTracks));
    source.connect(analyser);

    const samples = new Uint8Array(analyser.fftSize);
    const threshold = 0.02;
    let smoothedLevel = 0;
    let stopped = false;
    let rafId = 0;

    const tick = () => {
        if (stopped) {
            return;
        }

        if (context.state === 'suspended') {
            context.resume().catch(() => {});
        }

        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let index = 0; index < samples.length; index += 1) {
            const normalized = (samples[index] - 128) / 128;
            sum += normalized * normalized;
        }

        // A lightly smoothed RMS level gives avatar speaking feedback without flickering on noise.
        const rms = Math.sqrt(sum / samples.length);
        smoothedLevel = Math.max(rms, smoothedLevel * 0.86);

        if (!audioTracks.some((track) => track.readyState === 'live')) {
            stopAudioActivityMonitor(monitorKey);
            return;
        }

        const speaking = smoothedLevel > threshold;
        const intensity = speaking ? Math.min(1, (smoothedLevel - threshold) / 0.12) : 0;

        setSpeakingState(streamId, speaking, intensity);
        rafId = requestAnimationFrame(tick);
        const currentMonitor = audioActivityMonitors.get(monitorKey);
        if (currentMonitor) {
            currentMonitor.rafId = rafId;
        }
    };

    audioActivityMonitors.set(monitorKey, {
        streamId,
        analyser,
        source,
        rafId,
    });

    tick();
}

function getRemoteScreenShareStreamId(participant) {
    return getRemoteStreamId(
        {
            kind: Track.Kind.Video,
            source: Track.Source.ScreenShare,
        },
        null,
        participant
    );
}

function getSpeakingTargetStreamId(source, participant) {
    if (source === Track.Source.ScreenShareAudio) {
        return participant
            ? getRemoteScreenShareStreamId(participant)
            : LOCAL_SCREEN_SHARE_STREAM_ID;
    }

    return participant ? getRemoteCameraStreamId(participant) : 'cameraVideo';
}

function syncLocalAudioActivity(trackKey, track) {
    const streamId =
        trackKey === 'screenShareAudio'
            ? LOCAL_SCREEN_SHARE_STREAM_ID
            : trackKey === 'microphone'
              ? 'cameraVideo'
              : '';

    if (!streamId) {
        return;
    }

    if (!track || track.readyState !== 'live') {
        stopAudioActivityMonitor(`local:${trackKey}`);
        return;
    }

    startAudioActivityMonitor(`local:${trackKey}`, new MediaStream([track]), streamId);
}

function getCurrentUsername() {
    return window.AppRuntime?.state?.auth?.authState?.username || '';
}

function getCurrentCallee() {
    return getCallee() || '';
}

function sanitizeRoomNamePart(value) {
    return (
        String(value || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 48) || 'user'
    );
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
        roomName: `call-${caller}-${peer}-${callId}`,
    };
}

function buildRoomInviteMetadata(roomName, callee) {
    const caller = sanitizeRoomNamePart(getCurrentUsername());
    const peer = sanitizeRoomNamePart(callee);
    const nonce = Math.random().toString(36).slice(2, 8);

    return {
        provider: 'livekit',
        invitation: true,
        callId: `invite-${Date.now()}-${nonce}`,
        createdAt: new Date().toISOString(),
        roomName,
        fromRoom: roomName,
        caller,
        callee: peer,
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
        return getLiveKitLocalCameraTrack(runtimeState.media.cameraTrack || null);
    }

    return null;
}

function getMediaTrackSettings(track) {
    if (!track) {
        return null;
    }

    if (typeof track.getSettings === 'function') {
        return track.getSettings();
    }

    if (typeof track.getSourceTrackSettings === 'function') {
        return track.getSourceTrackSettings();
    }

    if (track.mediaStreamTrack && typeof track.mediaStreamTrack.getSettings === 'function') {
        return track.mediaStreamTrack.getSettings();
    }

    return null;
}

function isTrackLive(track) {
    if (!track) {
        return false;
    }

    if (typeof track.readyState === 'string') {
        return track.readyState === 'live';
    }

    return track.mediaStreamTrack?.readyState === 'live';
}

function resolveVideoTrackEncoding(trackKey, track) {
    if (!track || track.kind !== 'video') {
        return null;
    }

    const settings = getMediaTrackSettings(track);
    const width = Number(settings.width) > 0 ? Number(settings.width) : 1280;
    const height = Number(settings.height) > 0 ? Number(settings.height) : 720;
    const maxFramerate =
        Number(settings.frameRate) > 0 ? Math.round(Number(settings.frameRate)) : 30;

    if (trackKey === 'screenShare') {
        const pixelsPerSecond = width * height * Math.max(30, maxFramerate);

        if (pixelsPerSecond >= 3840 * 2160 * 60) {
            return { maxBitrate: 100_000_000, maxFramerate };
        }
        if (pixelsPerSecond >= 2560 * 1440 * 60) {
            return { maxBitrate: 68_000_000, maxFramerate };
        }
        if (pixelsPerSecond >= 1920 * 1080 * 60) {
            return { maxBitrate: 45_000_000, maxFramerate };
        }

        return { maxBitrate: 28_000_000, maxFramerate };
    }

    if (trackKey !== 'camera') {
        return null;
    }

    const pixelsPerSecond = width * height * Math.max(24, maxFramerate);

    if (pixelsPerSecond >= 1920 * 1080 * 60) {
        return { maxBitrate: 12_000_000, maxFramerate };
    }
    if (pixelsPerSecond >= 1280 * 720 * 60) {
        return { maxBitrate: 8_000_000, maxFramerate };
    }
    if (pixelsPerSecond >= 1280 * 720 * 30) {
        return { maxBitrate: 6_000_000, maxFramerate };
    }

    return { maxBitrate: 4_000_000, maxFramerate };
}

function buildTrackPublishOptions(trackKey, track) {
    const options = {
        source: getTrackSourceForPublication(trackKey),
    };

    if (track?.kind === 'video') {
        const encoding = resolveVideoTrackEncoding(trackKey, track);
        if (trackKey === 'screenShare') {
            options.degradationPreference = 'maintain-framerate';
            if (encoding) {
                options.screenShareEncoding = encoding;
            }
        } else if (trackKey === 'camera') {
            options.degradationPreference = 'maintain-framerate';
            if (encoding) {
                options.videoEncoding = encoding;
            }
        }
    }

    return options;
}

function getRuntimeState() {
    return window.AppRuntime?.state || null;
}

function sendAppSignal(type, data, to) {
    return sendSignalPayload(type, data, to);
}

function logLiveKit(action, details = {}) {
    if (typeof logger === 'function') {
        logger({
            scope: 'livekit',
            action,
            details,
        });
    }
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
        ...partial,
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
        participants: getParticipantIdentities(room),
    });
    syncCallRuntime(connectionState === 'connected' || connectionState === 'reconnected');
    publishLiveKitStatus(connectionState);
}

function clearAloneRoomTimeout() {
    if (!liveKitSessionState.aloneTimeoutId) {
        return;
    }

    clearTimeout(liveKitSessionState.aloneTimeoutId);
    liveKitSessionState.aloneTimeoutId = null;
}

function getRemoteParticipantCount(room = activeRoom) {
    return room?.remoteParticipants?.size || 0;
}

function scheduleLeaveWhenAlone(room, reason = 'room-empty') {
    if (!room || activeRoom !== room || liveKitSessionState.isLeavingRoom) {
        return;
    }

    logLiveKit('schedule-leave-when-alone-check', {
        roomName: room?.name,
        reason,
        remoteParticipantCount: getRemoteParticipantCount(room),
        hadRemoteParticipants: liveKitSessionState.hadRemoteParticipants,
    });

    // Don't auto-leave for group calls (room name starts with 'group-')
    const roomName = room?.name || '';
    if (roomName.startsWith('group-')) {
        logLiveKit('skip-alone-timeout-for-group-call', {
            roomName,
            reason,
        });
        return;
    }

    clearAloneRoomTimeout();
    // Leaving is delayed briefly so short participant reconnect blips do not instantly tear down the call.
    liveKitSessionState.aloneTimeoutId = setTimeout(() => {
        liveKitSessionState.aloneTimeoutId = null;

        if (activeRoom !== room || liveKitSessionState.isLeavingRoom) {
            return;
        }

        if (getRemoteParticipantCount(room) > 0) {
            return;
        }

        logLiveKit('room-became-empty', {
            roomName: room?.name || '',
            reason,
        });

        void leaveLiveKitCall(reason, { notifyPeer: false });
    }, 1200);
}

function syncRoomOccupancy(room = activeRoom, reason = 'unknown') {
    const remoteParticipantCount = getRemoteParticipantCount(room);
    if (remoteParticipantCount > 0) {
        liveKitSessionState.hadRemoteParticipants = true;
        clearAloneRoomTimeout();
        return;
    }

    if (!liveKitSessionState.hadRemoteParticipants) {
        return;
    }

    scheduleLeaveWhenAlone(room, reason);
}

function shouldIgnoreRoomEvent(room) {
    return Boolean(room && ignoredRooms.has(room));
}

function getTrackKey(track, publication, participant) {
    return (
        publication?.trackSid ||
        track?.sid ||
        `${participant?.identity || 'remote'}-${track?.kind || 'track'}`
    );
}

function getRemoteStreamId(track, publication, participant) {
    const identity = participant?.identity || 'remote';
    const source = resolveTrackSource(track, publication);
    return `livekit-${identity}-${source}`;
}

function getTrackSourceForPublication(trackKey) {
    if (trackKey === 'microphone') {
        return Track.Source.Microphone;
    }

    if (trackKey === 'camera') {
        return Track.Source.Camera;
    }

    if (trackKey === 'screenShare') {
        return Track.Source.ScreenShare;
    }

    if (trackKey === 'screenShareAudio') {
        return Track.Source.ScreenShareAudio;
    }

    return undefined;
}

function resolveTrackSource(track, publication) {
    if (publication?.source) {
        return publication.source;
    }

    if (track?.source) {
        return track.source;
    }

    if (track?.kind === Track.Kind.Video) {
        return Track.Source.Camera;
    }

    if (track?.kind === Track.Kind.Audio) {
        return Track.Source.Microphone;
    }

    return 'track';
}

function getPublicationTrack(track, publication) {
    return (
        track || publication?.videoTrack || publication?.audioTrack || publication?.track || null
    );
}

function getTrackMediaStream(track, publication) {
    const resolvedTrack = getPublicationTrack(track, publication);
    const mediaStreamTrack =
        resolvedTrack?.mediaStreamTrack || publication?.track?.mediaStreamTrack || null;
    if (mediaStreamTrack) {
        return new MediaStream([mediaStreamTrack]);
    }

    if (resolvedTrack && typeof resolvedTrack.attach === 'function') {
        const attachedElement = resolvedTrack.attach();
        const attachedStream =
            attachedElement?.srcObject instanceof MediaStream ? attachedElement.srcObject : null;

        if (typeof resolvedTrack.detach === 'function' && attachedElement) {
            resolvedTrack.detach(attachedElement);
        }
        if (attachedElement && typeof attachedElement.remove === 'function') {
            attachedElement.remove();
        }

        return attachedStream;
    }

    return null;
}

function cleanupSubscribedTrack(trackKey) {
    const entry = subscribedTrackEntries.get(trackKey);
    if (!entry) {
        return;
    }

    if (entry.kind === Track.Kind.Video && entry.streamId) {
        clearRemoteAvatarParticipant(entry.streamId);
        videoManager.removeStream(entry.streamId);
    }

    if (entry.kind === Track.Kind.Audio && entry.element) {
        if (entry.streamId && typeof videoManager.unregisterStreamAudioElement === 'function') {
            videoManager.unregisterStreamAudioElement(entry.streamId, entry.element);
        }
        entry.element.remove();
    }

    if (entry.audioActivityKey) {
        stopAudioActivityMonitor(entry.audioActivityKey);
    }

    subscribedTrackEntries.delete(trackKey);
}

function getRemoteCameraStreamId(participant) {
    return getRemoteStreamId(
        {
            kind: Track.Kind.Video,
            source: Track.Source.Camera,
        },
        null,
        participant
    );
}

function getRemoteCameraPlaceholderTrackKey(participant) {
    return `placeholder-camera-${participant?.identity || 'remote'}`;
}

function cleanupParticipantCameraEntries(participant) {
    const participantIdentity = participant?.identity || '';
    if (!participantIdentity) {
        return;
    }

    Array.from(subscribedTrackEntries.entries()).forEach(([trackKey, entry]) => {
        if (
            entry?.participantIdentity !== participantIdentity ||
            entry?.source !== Track.Source.Camera
        ) {
            return;
        }

        cleanupSubscribedTrack(trackKey);
    });
}

function showRemoteCameraPlaceholder(publication, participant) {
    cleanupParticipantCameraEntries(participant);

    const streamId = getRemoteCameraStreamId(participant);
    const placeholderStream = new MediaStream();

    videoManager.addStream(placeholderStream, streamId);
    setRemoteAvatarParticipant(streamId, participant?.identity || '');
    bindRemoteAvatarSync(placeholderStream);

    subscribedTrackEntries.set(getRemoteCameraPlaceholderTrackKey(participant), {
        kind: Track.Kind.Video,
        streamId,
        source: Track.Source.Camera,
        participantIdentity: participant?.identity || '',
    });
}

function cleanupParticipantVideoEntries(participant) {
    const participantIdentity = participant?.identity || '';
    if (!participantIdentity) {
        return;
    }

    Array.from(subscribedTrackEntries.entries()).forEach(([trackKey, entry]) => {
        if (entry?.participantIdentity !== participantIdentity) {
            return;
        }

        cleanupSubscribedTrack(trackKey);
    });
}

function handleTrackSubscribed(track, publication, participant) {
    // Check if participant is still in the room
    if (!participant || !activeRoom || !activeRoom.remoteParticipants) {
        return;
    }

    const participantStillInRoom = activeRoom.remoteParticipants.has(participant.identity);
    if (!participantStillInRoom) {
        logLiveKit('track-subscribe-skipped-participant-gone', {
            participant: participant?.identity || '',
            trackKind: track?.kind || 'unknown',
        });
        return;
    }

    const trackKey = getTrackKey(track, publication, participant);
    cleanupSubscribedTrack(trackKey);

    if (track.kind === Track.Kind.Audio) {
        const audioElement = track.attach();
        audioElement.autoplay = true;
        audioElement.dataset.livekitTrackKey = trackKey;
        audioElement.style.display = 'none';
        document.body.appendChild(audioElement);
        const source = resolveTrackSource(track, publication);
        const streamId = getSpeakingTargetStreamId(source, participant);
        const mediaStream = getTrackMediaStream(track, publication);
        const audioActivityKey = `remote:${trackKey}`;

        if (mediaStream && streamId) {
            startAudioActivityMonitor(audioActivityKey, mediaStream, streamId);
        }

        if (streamId && typeof videoManager.registerStreamAudioElement === 'function') {
            videoManager.registerStreamAudioElement(streamId, audioElement);
        }

        subscribedTrackEntries.set(trackKey, {
            kind: Track.Kind.Audio,
            element: audioElement,
            source,
            participantIdentity: participant?.identity || '',
            streamId,
            audioActivityKey,
        });
        return;
    }

    if (track.kind !== Track.Kind.Video) {
        return;
    }

    if (resolveTrackSource(track, publication) === Track.Source.Camera) {
        cleanupParticipantCameraEntries(participant);
    }

    const streamId = getRemoteStreamId(track, publication, participant);
    const mediaStream = getTrackMediaStream(track, publication);
    const isNewRemoteStream = !videoManager.streams.has(streamId);
    const source = resolveTrackSource(track, publication);

    if (!mediaStream) {
        logLiveKit('track-subscribe-missing-stream', {
            participant: participant?.identity || '',
            trackKey,
            source,
        });
        return;
    }

    videoManager.addStream(mediaStream, streamId);
    if (
        isNewRemoteStream &&
        (source === Track.Source.Camera || source === Track.Source.ScreenShare) &&
        typeof playAppNotificationSound === 'function'
    ) {
        playAppNotificationSound('new-remote-stream');
    }
    setRemoteAvatarParticipant(streamId, participant?.identity || '');
    bindRemoteAvatarSync(mediaStream);
    logLiveKit('track-subscribed', {
        participant: participant?.identity || '',
        trackKey,
        streamId,
        source,
    });

    subscribedTrackEntries.set(trackKey, {
        kind: Track.Kind.Video,
        streamId,
        source,
        participantIdentity: participant?.identity || '',
    });
}

function handleTrackUnsubscribed(track, publication, participant) {
    const source = resolveTrackSource(track, publication);
    logLiveKit('track-unsubscribed', {
        participant: participant?.identity || '',
        trackKey: getTrackKey(track, publication, participant),
        source,
    });
    cleanupSubscribedTrack(getTrackKey(track, publication, participant));

    if (source === Track.Source.Camera) {
        showRemoteCameraPlaceholder(publication, participant);
    }
}

function reconcileParticipantTracks(participant) {
    if (!participant) {
        return;
    }

    let hasLiveCameraTrack = false;

    participant.trackPublications?.forEach((publication) => {
        const source = resolveTrackSource(publication?.track || null, publication);
        if (
            source === Track.Source.Camera &&
            publication?.isSubscribed &&
            publication?.track &&
            !publication?.isMuted
        ) {
            hasLiveCameraTrack = true;
        }

        if (!publication?.isSubscribed || !publication?.track) {
            return;
        }

        handleTrackSubscribed(publication.track, publication, participant);
    });

    if (!hasLiveCameraTrack) {
        showRemoteCameraPlaceholder(null, participant);
    }
}

function handleRemoteTrackMuteStateChanged(publication, participant) {
    if (!publication) {
        return;
    }

    if (
        participant &&
        activeRoom?.localParticipant &&
        participant === activeRoom.localParticipant
    ) {
        return;
    }

    const liveTrack = publication.track || publication.videoTrack || publication.audioTrack || null;
    if (!liveTrack) {
        if (publication.source === Track.Source.Camera) {
            showRemoteCameraPlaceholder(publication, participant);
            return;
        }

        cleanupSubscribedTrack(publication.trackSid || '');
        return;
    }

    if (publication.isMuted && publication.source === Track.Source.Camera) {
        showRemoteCameraPlaceholder(publication, participant);
        return;
    }

    handleTrackSubscribed(liveTrack, publication, participant);
}

function reconcileRoomTracks(room) {
    if (!room?.remoteParticipants) {
        return;
    }

    room.remoteParticipants.forEach((participant) => {
        reconcileParticipantTracks(participant);
    });
}

function buildPreviewStreamFromPublication(publication) {
    const mediaStreamTrack = publication?.track?.mediaStreamTrack || null;
    if (!mediaStreamTrack || mediaStreamTrack.readyState !== 'live') {
        return null;
    }

    const previewStream = new MediaStream([mediaStreamTrack]);
    const audioPublication =
        activeRoom?.localParticipant?.getTrackPublication(Track.Source.ScreenShareAudio) || null;
    const audioTrack = audioPublication?.track?.mediaStreamTrack || null;
    if (audioTrack && audioTrack.readyState === 'live') {
        previewStream.addTrack(audioTrack);
    }

    return previewStream;
}

function applyScreenSharePreviewStream(previewStream) {
    if (!previewStream) {
        if (videoManager.streams.has(LOCAL_SCREEN_SHARE_STREAM_ID)) {
            videoManager.removeStream(LOCAL_SCREEN_SHARE_STREAM_ID);
        }
        emitScreenSharePreviewUpdated(null);
        return null;
    }

    videoManager.addStream(previewStream, LOCAL_SCREEN_SHARE_STREAM_ID, {
        muted: true,
    });
    emitScreenSharePreviewUpdated(previewStream);
    return previewStream;
}

async function waitForLocalScreenSharePreview(room = activeRoom, timeoutMs = 3000) {
    const startedAt = Date.now();
    let previewStream = syncLocalScreenSharePreview(room);

    // Some browsers publish the screen-share track asynchronously after the permission picker closes.
    while (!previewStream && Date.now() - startedAt < timeoutMs) {
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
        previewStream = syncLocalScreenSharePreview(room);
    }

    return previewStream;
}

function handleLocalTrackLifecycleEvent(action, publication) {
    const trackKey = getScreenShareTrackKey(publication?.source);
    if (!trackKey) {
        return;
    }

    if (action === 'unpublished') {
        clearPublishedLocalTrackState(trackKey);
    } else {
        setPublishedLocalTrackState(trackKey, publication || null);
    }

    logLiveKit(`local-track-${action}`, {
        source: publication?.source || '',
        trackKey,
    });
    syncLocalScreenSharePreview(activeRoom);
}

function createRoomEventHandler(room, handler) {
    return (...args) => {
        // Disconnect cleanup can race with late RoomEvent callbacks; ignore them once room is retired.
        if (shouldIgnoreRoomEvent(room)) {
            return;
        }

        handler(...args);
    };
}

function cleanupLiveKitUi() {
    clearAloneRoomTimeout();
    liveKitSessionState.hadRemoteParticipants = false;
    liveKitSessionState.isLeavingRoom = false;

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
        participants: [],
    });
    resetPublishedLocalTrackState();
    stopAudioActivityMonitor('local:microphone');
    stopAudioActivityMonitor('local:screenShareAudio');
    syncCallRuntime(false);
    publishLiveKitStatus('disconnected');

    // Hide participants panel and clear state
    hideRoomParticipants();
    clearParticipants();
}

function emitScreenSharePreviewUpdated(stream = null) {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
        return;
    }

    window.dispatchEvent(
        new CustomEvent(LIVEKIT_SCREEN_SHARE_EVENT_NAME, {
            detail: { stream },
        })
    );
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
    const screenSharePublication =
        localParticipant?.getTrackPublication(Track.Source.ScreenShare) || null;
    const screenShareAudioPublication =
        localParticipant?.getTrackPublication(Track.Source.ScreenShareAudio) || null;

    setPublishedLocalTrackState('screenShare', screenSharePublication);
    setPublishedLocalTrackState('screenShareAudio', screenShareAudioPublication);

    syncLocalAudioActivity('screenShareAudio', publishedLocalTracks.screenShareAudio);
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
    const existingPreviewStream = videoManager.streams.get(LOCAL_SCREEN_SHARE_STREAM_ID) || null;

    if (!previewStream && publishedLocalPublications.screenShare && existingPreviewStream) {
        emitScreenSharePreviewUpdated(existingPreviewStream);
        return existingPreviewStream;
    }

    return applyScreenSharePreviewStream(previewStream);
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
        clearPublishedLocalTrackState(trackKey);
        syncLocalAudioActivity(trackKey, null);
    }

    if (!isTrackLive(track)) {
        syncLocalAudioActivity(trackKey, null);
        return;
    }

    if (publishedLocalTracks[trackKey] === track) {
        await syncPublicationMuteState(trackKey, track);
        syncLocalAudioActivity(trackKey, track);
        return;
    }

    try {
        const publication = await activeRoom.localParticipant.publishTrack(
            track,
            buildTrackPublishOptions(trackKey, track)
        );
        setPublishedLocalTrackState(trackKey, publication, track);
        await syncPublicationMuteState(trackKey, track);
        syncLocalAudioActivity(trackKey, track);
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
    const screenShareTrack = publishedLocalTracks.screenShare || null;
    const screenShareAudioTrack = publishedLocalTracks.screenShareAudio || null;

    if (activeRoom && screenShareTrack) {
        try {
            await activeRoom.localParticipant.unpublishTrack(screenShareTrack, false);
        } catch (error) {
            console.error('Failed to unpublish LiveKit screen share track:', error);
        }
    } else if (activeRoom) {
        try {
            await activeRoom.localParticipant.setScreenShareEnabled(false);
        } catch (error) {
            console.error('Failed to stop LiveKit screen share:', error);
        }
    }

    if (activeRoom && screenShareAudioTrack && screenShareAudioTrack !== screenShareTrack) {
        try {
            await activeRoom.localParticipant.unpublishTrack(screenShareAudioTrack, false);
        } catch (error) {
            console.error('Failed to unpublish LiveKit screen share audio track:', error);
        }
    }

    stopMediaTrack(screenShareTrack);
    if (screenShareAudioTrack !== screenShareTrack) {
        stopMediaTrack(screenShareAudioTrack);
    }

    clearPublishedLocalTrackState('screenShare');
    clearPublishedLocalTrackState('screenShareAudio');
    syncLocalAudioActivity('screenShareAudio', null);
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
                frameRate: fps,
            },
        },
        publishOptions: {
            degradationPreference: livekitSettings.degradationPreference || 'maintain-framerate',
            screenShareEncoding: {
                maxFramerate:
                    Number(screenShareEncoding.maxFramerate) > 0
                        ? Number(screenShareEncoding.maxFramerate)
                        : fps,
                maxBitrate:
                    Number(screenShareEncoding.maxBitrate) > 0
                        ? Number(screenShareEncoding.maxBitrate)
                        : 20_000_000,
            },
        },
    };
}

export async function startLiveKitScreenShare(settings = {}) {
    if (!activeRoom) {
        throw new Error('LiveKit room is not connected');
    }

    const { captureOptions, publishOptions } = buildLiveKitScreenShareOptions(settings);

    const publication = await activeRoom.localParticipant.setScreenShareEnabled(
        true,
        captureOptions,
        publishOptions
    );
    logLiveKit('screen-share-requested', {
        roomName: activeRoom?.name || '',
        resolution: captureOptions?.resolution || null,
        systemAudio: captureOptions?.systemAudio || '',
        publishOptions,
    });

    const directPreviewStream = buildPreviewStreamFromPublication(publication);
    if (directPreviewStream) {
        setPublishedLocalTrackState('screenShare', publication || null);
        return applyScreenSharePreviewStream(directPreviewStream);
    }

    const previewStream = await waitForLocalScreenSharePreview(activeRoom);

    if (!previewStream) {
        throw new Error('LiveKit screen share track was not created');
    }

    return previewStream;
}

function handleLocalTrackPublished(publication) {
    handleLocalTrackLifecycleEvent('published', publication);
}

function handleLocalTrackSubscribed(publication) {
    handleLocalTrackLifecycleEvent('subscribed', publication);
}

function handleLocalTrackUnpublished(publication) {
    handleLocalTrackLifecycleEvent('unpublished', publication);
}

function bindRoomEvents(room) {
    room.on(
        RoomEvent.Connected,
        createRoomEventHandler(room, () => {
            updateRoomSnapshot(room, 'connected');
            reconcileRoomTracks(room);
            syncRoomOccupancy(room, 'connected');

            // Initialize room participants panel
            initRoomParticipants();
            setLocalParticipant(getCurrentUsername());

            // Add local participant
            if (room.localParticipant) {
                addParticipant(room.localParticipant.identity || getCurrentUsername(), {
                    isCameraOff: true,
                    isMuted: false,
                });
            }

            // Add existing remote participants
            if (room.remoteParticipants) {
                room.remoteParticipants.forEach((participant) => {
                    addParticipant(participant.identity, { isCameraOff: true });
                });
            }

            showRoomParticipants();
        })
    );
    room.on(
        RoomEvent.ConnectionStateChanged,
        createRoomEventHandler(room, (state) => {
            updateRoomSnapshot(room, String(state || 'disconnected'));
        })
    );
    room.on(
        RoomEvent.Reconnecting,
        createRoomEventHandler(room, () => {
            updateRoomSnapshot(room, 'reconnecting');
        })
    );
    room.on(
        RoomEvent.Reconnected,
        createRoomEventHandler(room, () => {
            updateRoomSnapshot(room, 'reconnected');
            syncRoomOccupancy(room, 'reconnected');
        })
    );
    room.on(
        RoomEvent.ParticipantConnected,
        createRoomEventHandler(room, (participant) => {
            updateRoomSnapshot(room, 'connected');
            reconcileParticipantTracks(participant);
            syncRoomOccupancy(room, 'participant-connected');

            // Add participant to panel
            addParticipant(participant.identity, { isCameraOff: true });

            // Update group call participants if this is a group call
            updateGroupCallParticipants(room.name, participant.identity, true);
        })
    );
    room.on(
        RoomEvent.ParticipantDisconnected,
        createRoomEventHandler(room, (participant) => {
            cleanupParticipantVideoEntries(participant);
            updateRoomSnapshot(room, 'connected');
            syncRoomOccupancy(room, 'participant-disconnected');

            // Remove participant from panel
            removeParticipant(participant.identity);

            // Update group call participants if this is a group call
            updateGroupCallParticipants(room.name, participant.identity, false);
        })
    );
    room.on(
        RoomEvent.TrackSubscribed,
        createRoomEventHandler(room, (track, publication, participant) => {
            handleTrackSubscribed(track, publication, participant);
        })
    );
    room.on(
        RoomEvent.TrackUnsubscribed,
        createRoomEventHandler(room, (track, publication, participant) => {
            handleTrackUnsubscribed(track, publication, participant);
        })
    );
    if (RoomEvent.TrackMuted) {
        room.on(
            RoomEvent.TrackMuted,
            createRoomEventHandler(room, (publication, participant) => {
                handleRemoteTrackMuteStateChanged(publication, participant);
            })
        );
    }
    if (RoomEvent.TrackUnmuted) {
        room.on(
            RoomEvent.TrackUnmuted,
            createRoomEventHandler(room, (publication, participant) => {
                handleRemoteTrackMuteStateChanged(publication, participant);
            })
        );
    }
    room.on(
        RoomEvent.LocalTrackPublished,
        createRoomEventHandler(room, (publication) => {
            handleLocalTrackPublished(publication);
        })
    );
    room.on(
        RoomEvent.LocalTrackSubscribed,
        createRoomEventHandler(room, (publication) => {
            handleLocalTrackSubscribed(publication);
        })
    );
    room.on(
        RoomEvent.LocalTrackUnpublished,
        createRoomEventHandler(room, (publication) => {
            handleLocalTrackUnpublished(publication);
        })
    );
    room.on(
        RoomEvent.Disconnected,
        createRoomEventHandler(room, () => {
            if (activeRoom === room) {
                activeRoom = null;
                cleanupLiveKitUi();
            }
        })
    );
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
        tokenUrl: getLiveKitTokenUrl(),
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
                Authorization: `Bearer ${getApiKey()}`,
            },
            body: JSON.stringify({
                username,
                room: requestedRoomName || undefined,
            }),
        });

        const data = await response.json().catch(() => ({}));
        token = typeof data === 'string' ? data : String(data?.token || '');
        if (data && typeof data === 'object' && typeof data.room === 'string' && data.room.trim()) {
            roomName = data.room.trim();
        }
        logLiveKit('token-fetched', {
            requestedRoomName,
            resolvedRoomName: roomName,
            hasToken: Boolean(token),
            username,
        });
    } catch (error) {
        console.error('Failed to fetch LiveKit token:', error);
        logLiveKit('token-fetch-failed', {
            requestedRoomName,
            error: String(error),
        });
    }

    return {
        token,
        roomName,
    };
}

export async function connectLiveKitRoom(options = {}) {
    if (activeRoom) {
        return activeRoom;
    }

    liveKitSessionState.hadRemoteParticipants = false;
    liveKitSessionState.isLeavingRoom = false;
    clearAloneRoomTimeout();

    const requestedRoomName = String(options.roomName || '').trim();

    syncLiveKitRuntime({
        room: null,
        roomName: requestedRoomName,
        connectionState: 'connecting',
        participants: [],
    });
    syncCallRuntime(false);
    publishLiveKitStatus('connecting');

    const tokenResult = await GetLiveKitToken({
        roomName: requestedRoomName,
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
    logLiveKit('room-connected', {
        requestedRoomName,
        connectedRoomName: room.name || '',
        participantIdentity: room.localParticipant?.identity || '',
    });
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
        ...(options.callMetadata || {}),
    };
    const room = await connectLiveKitRoom({
        roomName: callMetadata.roomName,
    });
    if (callee) {
        sendAppSignal(
            'call',
            {
                ...callMetadata,
                roomName: room.name || callMetadata.roomName,
            },
            callee
        );
    }
    return room;
}

export async function acceptIncomingLiveKitCall(callInfo = {}) {
    return connectLiveKitRoom({
        roomName: callInfo?.roomName || '',
    });
}

export function inviteUserToActiveLiveKitRoom(username) {
    const invitee = String(username || '').trim();
    const roomName = String(activeRoom?.name || '').trim();

    if (!invitee) {
        throw new Error('Invitee username is required');
    }

    if (!roomName) {
        throw new Error('Active LiveKit room is not available');
    }

    const invitePayload = buildRoomInviteMetadata(roomName, invitee);
    const sent = sendAppSignal('call', invitePayload, invitee);

    if (!sent) {
        throw new Error('Failed to send room invite');
    }

    logLiveKit('room-invite-sent', {
        roomName,
        invitee,
    });

    return invitePayload;
}

export async function leaveLiveKitCall(reason = 'ended-by-user', options = {}) {
    const { notifyPeer = false } = options;
    const room = activeRoom;
    liveKitSessionState.isLeavingRoom = true;
    clearAloneRoomTimeout();

    activeRoom = null;

    const callee = getCurrentCallee();
    // Send leave_room signal to server for proper call tracking
    if (callee) {
        sendAppSignal('leave_room', { reason }, callee);
    }
    if (notifyPeer && callee) {
        sendAppSignal('call_ended', { reason }, callee);
    }

    logLiveKit('room-leave', {
        roomName: room?.name || '',
        reason,
        notifyPeer,
        callee,
    });

    if (room) {
        ignoredRooms.add(room);
        try {
            room.disconnect();
        } catch (error) {
            console.error('Failed to disconnect LiveKit room:', error);
        }
    }

    cleanupLiveKitUi();

    try {
        const module = await import('../../core/call-session-runtime.js');
        if (typeof module.resetCallSession === 'function') {
            module.resetCallSession(reason, { skipLeave: true });
        }
    } catch (_) {
        // resetCallSession is best-effort cleanup after room disconnect
    }
}

/**
 * Updates group call participants when participants join/leave.
 * @param {string} roomName - LiveKit room name
 * @param {string} participantIdentity - Participant identity
 * @param {boolean} joined - Whether participant joined (true) or left (false)
 */
async function updateGroupCallParticipants(roomName, participantIdentity, joined) {
    // Check if this is a group call room (format: group-{id}-{timestamp})
    const groupCallMatch = roomName?.match(/^group-(\d+)-(\d+)$/);
    if (!groupCallMatch) {
        return; // Not a group call
    }

    const groupChatId = parseInt(groupCallMatch[1], 10);
    if (!groupChatId) {
        return;
    }

    try {
        const groupChat = await import('../group-chat/group-chat.js');
        if (joined) {
            groupChat.addGroupCallParticipant(groupChatId, participantIdentity);
        } else {
            groupChat.removeGroupCallParticipant(groupChatId, participantIdentity);
        }
    } catch (error) {
        console.error('Failed to update group call participants:', error);
    }
}
