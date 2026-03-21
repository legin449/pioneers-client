import {isImageType, isVideoType, isAudioType} from './chat-utils.js';

function createVoiceMessage(fileUrl) {
    const voiceContainer = document.createElement('div');
    voiceContainer.className = 'voice-message';

    const playBtn = document.createElement('button');
    playBtn.className = 'voice-play-btn';
    playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';

    const waveform = document.createElement('div');
    waveform.className = 'voice-waveform';
    for (let i = 0; i < 20; i++) {
        const bar = document.createElement('div');
        bar.className = 'voice-waveform-bar';
        bar.style.height = `${4 + Math.random() * 12}px`;
        bar.style.animationDelay = `${i * 0.05}s`;
        waveform.appendChild(bar);
    }

    const audio = document.createElement('audio');
    audio.src = fileUrl;
    audio.style.display = 'none';

    const duration = document.createElement('span');
    duration.className = 'voice-duration';
    duration.textContent = '0:00';

    const updateDuration = (time) => {
        const mins = Math.floor(time / 60);
        const secs = Math.floor(time % 60);
        duration.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    audio.addEventListener('loadedmetadata', () => updateDuration(audio.duration));
    audio.addEventListener('timeupdate', () => updateDuration(audio.currentTime));

    playBtn.addEventListener('click', () => {
        const paused = audio.paused;
        if (paused) {
            audio.play().catch(() => {});
        } else {
            audio.pause();
        }
        playBtn.innerHTML = paused
            ? '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>'
            : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
    });

    voiceContainer.appendChild(playBtn);
    voiceContainer.appendChild(waveform);
    voiceContainer.appendChild(duration);
    voiceContainer.appendChild(audio);
    return voiceContainer;
}

function createVideoCircle(fileUrl) {
    const videoContainer = document.createElement('div');
    videoContainer.className = 'video-circle-container';

    const video = document.createElement('video');
    video.className = 'video-circle';
    video.src = fileUrl;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;

    videoContainer.addEventListener('mouseenter', () => {
        video.play().catch(() => {});
    });
    videoContainer.addEventListener('mouseleave', () => {
        video.pause();
        video.currentTime = 0;
    });
    videoContainer.addEventListener('click', () => {
        const expanded = video.classList.toggle('video-circle-playing');
        video.muted = !expanded;
        if (expanded) {
            video.play().catch(() => {});
        } else {
            video.pause();
        }
    });

    const overlay = document.createElement('div');
    overlay.className = 'video-circle-overlay';
    overlay.innerHTML = '<svg class="video-circle-play-icon" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';

    videoContainer.appendChild(video);
    videoContainer.appendChild(overlay);
    return videoContainer;
}

export function createFileAttachmentRenderer({getFileUrl, formatFileSize, onImageContextMenu}) {
    return function renderFileAttachment(file) {
        const container = document.createElement('div');
        container.className = 'chat-message-file';

        const fileUrl = getFileUrl(file.filename);
        const isWebmVideo = file.mimeType === 'video/webm' || file.originalName?.endsWith('.webm');
        const isVoice = file.mimeType === 'audio/webm' || file.mimeType === 'audio/ogg' ||
            file.originalName?.endsWith('.webm') || file.originalName?.endsWith('.ogg');

        if (isImageType(file.mimeType)) {
            const img = document.createElement('img');
            img.className = 'chat-message-image';
            img.src = fileUrl;
            img.alt = file.originalName;
            img.loading = 'lazy';
            img.addEventListener('contextmenu', (e) => onImageContextMenu(e, file));
            container.appendChild(img);
            return container;
        }

        if (isWebmVideo) {
            container.appendChild(createVideoCircle(fileUrl));
            return container;
        }

        if (isVideoType(file.mimeType)) {
            const video = document.createElement('video');
            video.className = 'chat-message-video';
            video.src = fileUrl;
            video.controls = true;
            container.appendChild(video);
            return container;
        }

        if (isVoice) {
            container.appendChild(createVoiceMessage(fileUrl));
            return container;
        }

        if (isAudioType(file.mimeType)) {
            const audio = document.createElement('audio');
            audio.className = 'chat-message-audio';
            audio.src = fileUrl;
            audio.controls = true;
            container.appendChild(audio);
            return container;
        }

        const link = document.createElement('a');
        link.className = 'chat-message-file-link';
        link.href = fileUrl;
        link.download = file.originalName;
        link.textContent = `📎 ${file.originalName} (${formatFileSize(file.size)})`;
        container.appendChild(link);
        return container;
    };
}
