export function createChatRecordingManager({
    getActiveChatId,
    uploadFile,
    sendRecordingMessage,
    t,
    setStatus,
    showUploadProgress,
    hideUploadProgress
}) {
    let videoRecordBtn = null;
    let voiceRecordBtn = null;
    let mediaRecorder = null;
    let recordedChunks = [];
    let recordingType = null;
    let recordingStream = null;
    let recordingTimer = null;
    let recordingSeconds = 0;
    const VIDEO_PREVIEW = '<div class="video-preview-circle"><video id="recording-video" autoplay muted playsinline></video></div>';
    const AUDIO_PREVIEW = '<div style="text-align: center; color: white;"><svg width="80" height="80" viewBox="0 0 24 24" fill="white"><path d="M12 14C13.66 14 15 12.66 15 11V5C15 3.34 13.66 2 12 2C10.34 2 9 3.34 9 5V11C9 12.66 10.34 14 12 14Z"/><path d="M17 11C17 14.53 14.28 17.43 10.77 17.92V21H8.23V17.92C4.72 17.43 2 14.53 2 11H4.23C4.23 13.76 6.49 16 9.38 16H14.62C17.51 16 19.77 13.76 19.77 11H17Z"/></svg><div class="recording-indicator" style="margin: 20px auto;"></div><div class="recording-timer" id="recording-timer" style="font-size: 1.5rem; margin-top: 10px;">0:00</div></div>';
    const ACTIONS = '<div class="recording-actions"><span class="recording-indicator"></span><span class="recording-timer" id="recording-timer">0:00</span></div><div class="recording-actions"><button class="cancel" onclick="window.cancelMediaRecording()">Cancel</button><button class="send" id="send-recording-btn" onclick="window.stopAndSendRecording()" disabled>Send</button></div>';
    const AUDIO_ACTIONS = '<div class="recording-actions" style="margin-top: 30px;"><button class="cancel" onclick="window.cancelMediaRecording()">Cancel</button><button class="send" id="send-recording-btn" onclick="window.stopAndSendRecording()" disabled>Send</button></div>';

    function setControlsDisabled(disabled) {
        if (videoRecordBtn) videoRecordBtn.disabled = disabled;
        if (voiceRecordBtn) voiceRecordBtn.disabled = disabled;
    }

    function initRecordingButtons() {
        videoRecordBtn = document.getElementById('video-record-btn');
        voiceRecordBtn = document.getElementById('voice-record-btn');

        if (videoRecordBtn) {
            videoRecordBtn.addEventListener('click', startVideoRecording);
        }
        if (voiceRecordBtn) {
            voiceRecordBtn.addEventListener('click', startVoiceRecording);
        }
    }

    async function startRecording(type, mediaConstraints, alertMessage) {
        if (!getActiveChatId()) return;

        try {
            const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
            recordingStream = stream;
            recordingType = type;
            showRecordingPreview(stream, type);
        } catch (error) {
            console.error(`Failed to start ${type} recording:`, error);
            alert(alertMessage);
        }
    }

    function startVideoRecording() {
        return startRecording('video',
            { video: { width: 640, height: 640, facingMode: 'user' }, audio: true },
            'Could not access camera. Please allow camera permissions.');
    }

    function startVoiceRecording() {
        return startRecording('audio', { audio: true }, 'Could not access microphone. Please allow microphone permissions.');
    }

    function showRecordingPreview(stream, type) {
        const container = document.createElement('div');
        container.className = 'video-preview-container';
        container.id = 'recording-preview';
        container.innerHTML = type === 'video' ? `${VIDEO_PREVIEW}${ACTIONS}` : `${AUDIO_PREVIEW}${AUDIO_ACTIONS}`;
        document.body.appendChild(container);
        if (type === 'video') {
            document.getElementById('recording-video').srcObject = stream;
        }

        recordedChunks = [];
        const mimeType = type === 'video' ? 'video/webm;codecs=vp9' : 'audio/webm';

        try {
            mediaRecorder = new MediaRecorder(stream, { mimeType });
        } catch (e) {
            mediaRecorder = new MediaRecorder(stream);
        }

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                recordedChunks.push(e.data);
            }
        };

        mediaRecorder.start(100);

        setTimeout(() => {
            const sendBtn = document.getElementById('send-recording-btn');
            if (sendBtn) sendBtn.disabled = false;
        }, 1000);

        recordingSeconds = 0;
        recordingTimer = setInterval(() => {
            recordingSeconds++;
            const timerEl = document.getElementById('recording-timer');
            if (timerEl) {
                const mins = Math.floor(recordingSeconds / 60);
                const secs = recordingSeconds % 60;
                timerEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
            }
        }, 1000);
    }

    function stopRecordingPreview() {
        if (recordingTimer) {
            clearInterval(recordingTimer);
            recordingTimer = null;
        }

        if (recordingStream) {
            recordingStream.getTracks().forEach(track => track.stop());
            recordingStream = null;
        }

        const preview = document.getElementById('recording-preview');
        if (preview) {
            preview.remove();
        }

        recordedChunks = [];
        mediaRecorder = null;
    }

    async function stopAndSendRecording() {
        if (!mediaRecorder || mediaRecorder.state === 'inactive') return;

        return new Promise((resolve) => {
            mediaRecorder.onstop = async () => {
                const isVideo = recordingType === 'video';
                const blob = new Blob(recordedChunks, { type: isVideo ? 'video/webm' : 'audio/webm' });
                const file = new File([blob], `recording.${isVideo ? 'webm' : 'ogg'}`, { type: isVideo ? 'video/webm' : 'audio/ogg' });

                stopRecordingPreview();

                try {
                    const fileName = isVideo ? 'video.webm' : 'audio.ogg';
                    if (typeof showUploadProgress === 'function') {
                        showUploadProgress(fileName, 0);
                    }
                    setStatus(t('chat.uploading') || 'Uploading...');
                    
                    const uploadedFile = await uploadFile(file, (progress) => {
                        if (typeof showUploadProgress === 'function') {
                            showUploadProgress(fileName, progress);
                        }
                    });
                    
                    if (typeof hideUploadProgress === 'function') {
                        hideUploadProgress();
                    }
                    
                    await sendRecordingMessage(getActiveChatId(), uploadedFile.id);
                } catch (error) {
                    console.error('Failed to upload recording:', error);
                    if (typeof hideUploadProgress === 'function') {
                        hideUploadProgress();
                    }
                    setStatus(t('chat.uploadFailed') || 'Upload failed');
                }

                resolve();
            };

            mediaRecorder.stop();
        });
    }

    return {
        initRecordingButtons,
        setControlsDisabled,
        stopRecordingPreview,
        stopAndSendRecording
    };
}
