import { LocalVideoTrack } from 'livekit-client';
import { BackgroundProcessor, supportsBackgroundProcessors } from '@livekit/track-processors';

let localCameraPublishTrack = null;
let selectedBackgroundImageUrl = '';
let selectedBackgroundFileName = '';
let selectedBackgroundObjectUrl = '';
let appliedBackgroundImageUrl = '';
let appliedSourceTrackId = '';

function getTrackSourceId(track) {
    if (!track) {
        return '';
    }

    return String(track.id || track.mediaStreamTrack?.id || '');
}

function getCurrentProcessor() {
    if (!localCameraPublishTrack || typeof localCameraPublishTrack.getProcessor !== 'function') {
        return null;
    }

    return localCameraPublishTrack.getProcessor() || null;
}

function revokeSelectedBackgroundUrl() {
    if (!selectedBackgroundObjectUrl) {
        return;
    }

    URL.revokeObjectURL(selectedBackgroundObjectUrl);
    selectedBackgroundObjectUrl = '';
}

export function supportsLocalCameraBackground() {
    try {
        return supportsBackgroundProcessors();
    } catch (_) {
        return false;
    }
}

export function hasLocalCameraBackground() {
    return Boolean(selectedBackgroundImageUrl);
}

export function getLocalCameraBackgroundFileName() {
    return selectedBackgroundFileName;
}

export function getLiveKitLocalCameraTrack(fallbackTrack = null) {
    if (localCameraPublishTrack?.mediaStreamTrack?.readyState === 'live') {
        return localCameraPublishTrack;
    }

    if (fallbackTrack?.readyState === 'live') {
        return fallbackTrack;
    }

    return null;
}

export function getLocalCameraDisplayTrack(fallbackTrack = null) {
    if (!fallbackTrack || fallbackTrack.readyState !== 'live') {
        return null;
    }

    const processedTrack = getCurrentProcessor()?.processedTrack || null;
    return processedTrack || fallbackTrack;
}

export async function setLocalCameraBackgroundImage(file) {
    if (!file || typeof file !== 'object') {
        throw new Error('Background image file is required');
    }

    const nextObjectUrl = URL.createObjectURL(file);
    revokeSelectedBackgroundUrl();

    selectedBackgroundImageUrl = nextObjectUrl;
    selectedBackgroundObjectUrl = nextObjectUrl;
    selectedBackgroundFileName = String(file.name || '').trim();
    appliedBackgroundImageUrl = '';
    appliedSourceTrackId = '';
}

export async function clearLocalCameraBackground() {
    if (localCameraPublishTrack && getCurrentProcessor()) {
        await localCameraPublishTrack.stopProcessor().catch(() => {});
    }

    selectedBackgroundImageUrl = '';
    selectedBackgroundFileName = '';
    appliedBackgroundImageUrl = '';
    appliedSourceTrackId = '';
    revokeSelectedBackgroundUrl();
}

export async function syncLocalCameraTrackPipeline(rawTrack) {
    if (!rawTrack || rawTrack.kind !== 'video' || rawTrack.readyState !== 'live') {
        const trackToDispose = localCameraPublishTrack;
        localCameraPublishTrack = null;

        if (
            trackToDispose &&
            typeof trackToDispose.getProcessor === 'function' &&
            trackToDispose.getProcessor()
        ) {
            await trackToDispose.stopProcessor().catch(() => {});
        }

        appliedBackgroundImageUrl = '';
        appliedSourceTrackId = '';
        return null;
    }

    if (!localCameraPublishTrack) {
        localCameraPublishTrack = new LocalVideoTrack(
            rawTrack,
            typeof rawTrack.getConstraints === 'function' ? rawTrack.getConstraints() : undefined,
            true
        );
    } else if (localCameraPublishTrack.mediaStreamTrack !== rawTrack) {
        if (getCurrentProcessor()) {
            await localCameraPublishTrack.stopProcessor().catch(() => {});
        }

        appliedBackgroundImageUrl = '';
        appliedSourceTrackId = '';
        await localCameraPublishTrack.replaceTrack(rawTrack, true);
    }

    if (!selectedBackgroundImageUrl) {
        if (getCurrentProcessor()) {
            await localCameraPublishTrack.stopProcessor().catch(() => {});
        }

        appliedBackgroundImageUrl = '';
        appliedSourceTrackId = '';
        return localCameraPublishTrack;
    }

    if (!supportsLocalCameraBackground()) {
        return localCameraPublishTrack;
    }

    const sourceTrackId = getTrackSourceId(rawTrack);
    const hasAppliedProcessor =
        Boolean(getCurrentProcessor()) &&
        appliedBackgroundImageUrl === selectedBackgroundImageUrl &&
        appliedSourceTrackId === sourceTrackId;

    if (!hasAppliedProcessor) {
        const processor = BackgroundProcessor({
            imagePath: selectedBackgroundImageUrl,
        });

        await localCameraPublishTrack.setProcessor(processor, true);
        appliedBackgroundImageUrl = selectedBackgroundImageUrl;
        appliedSourceTrackId = sourceTrackId;
    }

    return localCameraPublishTrack;
}

export async function disposeLocalCameraTrackPipeline(options = {}) {
    const clearBackgroundSelection = Boolean(options.clearBackgroundSelection);

    const trackToDispose = localCameraPublishTrack;
    localCameraPublishTrack = null;

    if (
        trackToDispose &&
        typeof trackToDispose.getProcessor === 'function' &&
        trackToDispose.getProcessor()
    ) {
        await trackToDispose.stopProcessor().catch(() => {});
    }

    appliedBackgroundImageUrl = '';
    appliedSourceTrackId = '';

    if (clearBackgroundSelection) {
        selectedBackgroundImageUrl = '';
        selectedBackgroundFileName = '';
        revokeSelectedBackgroundUrl();
    }
}
