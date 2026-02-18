pc = new RTCPeerConnection({
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
    ]
});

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
        createOffer()
    })

    pc.ontrack = (ev) => {
        test = ev.streams
        logger(ev.streams[0].getTracks())
        const fmediaStream = new MediaStream()
        const smediaStream = new MediaStream()
        ev.streams[0].getTracks().forEach((track) =>{
            fmediaStream.addTrack(track)
        })
        calleeVideo.hidden = false
        calleeVideo.srcObject = fmediaStream;
        // if (ev.streams[0].getTracks()[2] != null){
        //     fmediaStream.addTrack(ev.streams[0].getTracks()[0])
        //     fmediaStream.addTrack(ev.streams[0].getTracks()[2])
        //     calleeVideo.srcObject = fmediaStream;
        //     calleeVideo.hidden = false
        //     calleeVideo.play()
        //     smediaStream.addTrack(ev.streams[0].getTracks()[1])
        //     smediaStream.addTrack(ev.streams[0].getTracks()[3])
        //     streamVideo.hidden = false
        //     streamVideo.srcObject = smediaStream;
        //     streamVideo.play()
        // }else{
        //     fmediaStream.addTrack(ev.streams[0].getTracks()[0])
        //     if (ev.streams[0].getTracks()[1] != null) {
        //         fmediaStream.addTrack(ev.streams[0].getTracks()[1])
        //     }
        //     calleeVideo.hidden = false
            // calleeVideo.srcObject = fmediaStream;
        //     calleeVideo.play()
        // }
    }

    pc.onconnectionstatechange = async (ev) => {
        logger(pc.connectionState)
        if (pc.connectionState == 'disconnected') {
        console.log('Peer connection disconnected.');
        emptyStreams()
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