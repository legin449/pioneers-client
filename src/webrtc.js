var pc
const videoManager = new VideoStreamManager('video-container');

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
        stream.addEventListener('removetrack', () => {
            
            videoManager.removeStream(stream.id);
        });
        test = stream
        logger(stream.getTracks())
        // if (calleeVideo.srcObject == null){
        //     calleeVideo.srcObject = stream
        //     calleeVideo.hidden = false
        //     calleeVideo.srcObject.onremovetrack = async (ev) =>{
        //         if (calleeVideo.srcObject.getTracks().length == 0){
        //             calleeVideo.srcObject = null
        //             calleeVideo.hidden = true
        //         }
        //     }
        // } else{
        //     streamVideo.srcObject = stream
        //     streamVideo.hidden = false
        //     streamVideo.srcObject.onremovetrack = async (ev) =>{
        //         if (streamVideo.srcObject.getTracks().length == 0){
        //             streamVideo.srcObject = null
        //             streamVideo.hidden = true
        //         }
        //     }
        // }
    }

    pc.onconnectionstatechange = async (ev) => {
        logger(pc.connectionState)
        if (pc.connectionState == 'disconnected') {
        console.log('Peer connection disconnected.');
        emptyStreams()
        buttons.hidden = true
        callButton2.hidden = false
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