function isLinuxPlatform() {
    const platform =
        (navigator.userAgentData && navigator.userAgentData.platform) ||
        navigator.platform ||
        navigator.userAgent ||
        '';

    return /linux/i.test(platform);
}

function buildDisplayMediaConstraints(settings, includeOwnAudioRestriction = true) {
    const constraints = {
        audio: false,
        video: {
            width: settings.width,
            height: settings.height,
            frameRate: { ideal: settings.fps }
        }
    };

    if (!isLinuxPlatform()) {
        return constraints;
    }

    constraints.audio = includeOwnAudioRestriction
        ? { restrictOwnAudio: true }
        : true;

    return constraints;
}

function shouldRetryWithoutRestrictOwnAudio(error) {
    const unsupportedErrorNames = ['NotSupportedError', 'OverconstrainedError', 'TypeError'];
    return isLinuxPlatform() && unsupportedErrorNames.includes(error && error.name);
}

async function getDisplayMediaWithLinuxAudioFallback(settings) {
    try {
        return await navigator.mediaDevices.getDisplayMedia(
            buildDisplayMediaConstraints(settings, true)
        );
    } catch (error) {
        if (!shouldRetryWithoutRestrictOwnAudio(error)) {
            throw error;
        }

        console.warn(
            'Screen share audio restriction is not supported, fallback to Linux system audio capture.',
            error
        );
        return navigator.mediaDevices.getDisplayMedia(
            buildDisplayMediaConstraints(settings, false)
        );
    }
}

function removeDisplayTracksFromPeer(peerConnection, displayMediaStream) {
    if (!peerConnection || !displayMediaStream) {
        return;
    }

    const displayTracks = displayMediaStream.getTracks();
    if (!displayTracks.length) {
        return;
    }

    peerConnection.getSenders().forEach((sender) => {
        if (!sender.track || !displayTracks.includes(sender.track)) {
            return;
        }
        peerConnection.removeTrack(sender);
    });
}
