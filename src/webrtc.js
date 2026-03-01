var pc
const videoManager = new VideoStreamManager('video-container');

function getRemoteAvatarInitial() {
    const source = (Callee || "").trim();
    if (!source) return "U";
    return source[0].toUpperCase();
}

function getRemoteAvatarColor(seed) {
    const palette = ["#42A5F5", "#26A69A", "#FF7043", "#AB47BC", "#7E57C2", "#66BB6A"];
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
        hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return palette[Math.abs(hash) % palette.length];
}

function syncRemoteStreamAvatar(stream) {
    const streamId = stream.id;
    const hasAudio = stream.getAudioTracks().some(track => track.readyState === 'live');
    const hasVideo = stream.getVideoTracks().some(track => track.readyState === 'live');
    const showAvatar = hasAudio && !hasVideo;

    videoManager.setStreamAvatar(
        streamId,
        getRemoteAvatarInitial(),
        getRemoteAvatarColor(`${Callee || "remote"}:${streamId}`),
        showAvatar
    );
}

async function createOffer() {
    const offer = await pc.createOffer({
	mandatory: {
		OfferToReceiveAudio: true,
		OfferToReceiveVideo: true,
		VoiceActivityDetection: true
        }
    });
    logger(offer)
    await pc.setLocalDescription(offer);
    sendCallSignal('offer', offer, Callee);
}

async function getAnswer(answer) {
    const value = answer
    await pc.setRemoteDescription(
        new RTCSessionDescription(value),
    );
}

async function getOffer(offer) {
    try {
        const value = JSON.parse(offer)
    } catch (error) {
        const value = offer
    }
    logger(offer)
    await pc.setRemoteDescription(
	    new RTCSessionDescription(offer),
    );
    // Создаём answer — ответ с нашими параметрами
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    // Отправляем ANSWER SDP собеседнику
    sendCallSignal('answer', answer, Callee); 
}

async function iceCandidate() {
    pc.addEventListener('icecandidate', event => {
    if (event.candidate) {
        // Отправляем ICE кандидата собеседнику через сигналинг
        sendCallSignal('candidate', event.candidate, Callee);
    }
    });
}

function initListenersPeerConn(){
    pc.addEventListener("negotiationneeded", (ev) => {
        logger(ev)
        createOffer()
    })
    pc.ontrack = ({ streams: [stream] }) => {
        logger("something happend with streams")
        videoManager.addStream(stream, stream.id)
        syncRemoteStreamAvatar(stream)
        stream.addEventListener('addtrack', () => {
            syncRemoteStreamAvatar(stream)
        });
        stream.addEventListener('removetrack', () => {
            syncRemoteStreamAvatar(stream)
            const hasLiveTracks = stream.getTracks().some(track => track.readyState === 'live');
            if (!hasLiveTracks) {
                videoManager.removeStream(stream.id);
            }
        });
        test = stream
        logger(stream.getTracks())
    }

    pc.onconnectionstatechange = async (ev) => {
        logger(pc.connectionState)
        if (pc.connectionState == 'connected') {
        activeCall = true
        buttons.hidden = false
        callButton2.hidden = true
        syncLocalAvatarTile()
        }
        if (pc.connectionState == 'disconnected') {
        console.log('Peer connection disconnected.');
        emptyStreams()
        buttons.hidden = true
        callButton2.hidden = false
        activeCall = false
        syncLocalAvatarTile()
        pc.close()
        pc = null
        // Perform cleanup tasks here
    }
    };
    iceCandidate()
}

function sortByMimeTypes(codecs, preferredOrder) {
  return codecs.sort((a, b) => {
    const indexA = preferredOrder.indexOf(a.mimeType);
    const indexB = preferredOrder.indexOf(b.mimeType);
    const orderA = indexA >= 0 ? indexA : Number.MAX_VALUE;
    const orderB = indexB >= 0 ? indexB : Number.MAX_VALUE;
    return orderA - orderB;
  });
}
