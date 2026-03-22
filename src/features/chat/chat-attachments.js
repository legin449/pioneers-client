import {isImageType, isVideoType, isAudioType} from './chat-utils.js';

// Global media viewer state
let mediaViewerOpen = false;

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
        if (!isFinite(time) || isNaN(time)) {
            duration.textContent = '--:--';
            return;
        }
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

    // Click to play/pause with sound
    videoContainer.addEventListener('click', () => {
        if (video.paused) {
            video.muted = false;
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

// Create modern video player with custom controls
function createModernVideoPlayer(fileUrl, fileName) {
    const container = document.createElement('div');
    container.className = 'chat-video-player';

    const video = document.createElement('video');
    video.src = fileUrl;
    video.playsInline = true;
    container.appendChild(video);

    // Custom controls container
    const controls = document.createElement('div');
    controls.className = 'video-controls';
    
    // Progress bar
    const progressContainer = document.createElement('div');
    progressContainer.className = 'video-progress';
    
    const progressBar = document.createElement('div');
    progressBar.className = 'video-progress-bar';
    
    const progressFill = document.createElement('div');
    progressFill.className = 'video-progress-fill';
    
    const progressHandle = document.createElement('div');
    progressHandle.className = 'video-progress-handle';
    
    progressBar.appendChild(progressFill);
    progressBar.appendChild(progressHandle);
    progressContainer.appendChild(progressBar);
    
    // Time display
    const timeDisplay = document.createElement('div');
    timeDisplay.className = 'video-time';
    timeDisplay.textContent = '0:00 / 0:00';
    
    // Buttons row
    const buttonsRow = document.createElement('div');
    buttonsRow.className = 'video-buttons-row';
    
    // Play/Pause button
    const playBtn = document.createElement('button');
    playBtn.className = 'video-btn video-play-btn';
    playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
    
    // Volume controls
    const volumeContainer = document.createElement('div');
    volumeContainer.className = 'video-volume-container';
    
    const volumeBtn = document.createElement('button');
    volumeBtn.className = 'video-btn video-volume-btn';
    volumeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" fill="currentColor"/></svg>';
    
    const volumeSlider = document.createElement('input');
    volumeSlider.type = 'range';
    volumeSlider.className = 'video-volume-slider';
    volumeSlider.min = 0;
    volumeSlider.max = 100;
    volumeSlider.value = 100;
    
    volumeContainer.appendChild(volumeBtn);
    volumeContainer.appendChild(volumeSlider);
    
    // Speed button
    const speedBtn = document.createElement('button');
    speedBtn.className = 'video-btn video-speed-btn';
    speedBtn.textContent = '1x';
    speedBtn.title = 'Playback speed';
    
    // Fullscreen button
    const fullscreenBtn = document.createElement('button');
    fullscreenBtn.className = 'video-btn video-fullscreen-btn';
    fullscreenBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" fill="currentColor"/></svg>';
    
    // Skip buttons
    const skipBackBtn = document.createElement('button');
    skipBackBtn.className = 'video-btn video-skip-btn';
    skipBackBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z" fill="currentColor"/></svg>';
    skipBackBtn.title = 'Skip back 10s';
    
    const skipForwardBtn = document.createElement('button');
    skipForwardBtn.className = 'video-btn video-skip-btn';
    skipForwardBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" fill="currentColor"/></svg>';
    skipForwardBtn.title = 'Skip forward 10s';
    
    // File name
    const fileNameEl = document.createElement('div');
    fileNameEl.className = 'video-filename';
    fileNameEl.textContent = fileName;
    
    buttonsRow.appendChild(playBtn);
    buttonsRow.appendChild(volumeContainer);
    buttonsRow.appendChild(skipBackBtn);
    buttonsRow.appendChild(skipForwardBtn);
    buttonsRow.appendChild(speedBtn);
    buttonsRow.appendChild(fullscreenBtn);
    
    controls.appendChild(progressContainer);
    controls.appendChild(timeDisplay);
    controls.appendChild(buttonsRow);
    controls.appendChild(fileNameEl);
    
    container.appendChild(controls);
    
    // State
    let isPlaying = false;
    const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
    let currentSpeedIndex = 2; // 1x
    
    // Event handlers
    video.addEventListener('loadedmetadata', () => {
        const mins = Math.floor(video.duration / 60);
        const secs = Math.floor(video.duration % 60);
        timeDisplay.textContent = `0:00 / ${mins}:${secs.toString().padStart(2, '0')}`;
    });
    
    video.addEventListener('timeupdate', () => {
        const progress = (video.currentTime / video.duration) * 100;
        progressFill.style.width = `${progress}%`;
        
        const currentMins = Math.floor(video.currentTime / 60);
        const currentSecs = Math.floor(video.currentTime % 60);
        const totalMins = Math.floor(video.duration / 60);
        const totalSecs = Math.floor(video.duration % 60);
        timeDisplay.textContent = `${currentMins}:${currentSecs.toString().padStart(2, '0')} / ${totalMins}:${totalSecs.toString().padStart(2, '0')}`;
    });
    
    playBtn.addEventListener('click', () => {
        if (isPlaying) {
            video.pause();
            playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
        } else {
            video.play();
            playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>';
        }
        isPlaying = !isPlaying;
    });
    
    video.addEventListener('click', () => {
        playBtn.click();
    });
    
    volumeBtn.addEventListener('click', () => {
        if (video.muted) {
            video.muted = false;
            volumeSlider.value = 100;
            volumeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" fill="currentColor"/></svg>';
        } else {
            video.muted = true;
            volumeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" fill="currentColor"/></svg>';
        }
    });
    
    volumeSlider.addEventListener('input', () => {
        video.volume = volumeSlider.value / 100;
        video.muted = volumeSlider.value === 0;
    });
    
    let isDragging = false;
    let dragStartX = 0;
    let hasMoved = false;
    
    const seekVideo = (e) => {
        const rect = progressBar.getBoundingClientRect();
        const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        video.currentTime = percent * video.duration;
    };
    
    progressContainer.addEventListener('click', (e) => {
        // Only seek if we haven't been dragging
        if (!hasMoved) {
            seekVideo(e);
        }
        hasMoved = false;
    });
    
    progressContainer.addEventListener('mousedown', (e) => {
        isDragging = true;
        dragStartX = e.clientX;
        hasMoved = false;
        seekVideo(e);
        e.preventDefault();
    });
    
    document.addEventListener('mousemove', (e) => {
        if (isDragging) {
            // Check if moved significantly
            if (Math.abs(e.clientX - dragStartX) > 5) {
                hasMoved = true;
            }
            seekVideo(e);
        }
    });
    
    document.addEventListener('mouseup', () => {
        isDragging = false;
    });
    
    speedBtn.addEventListener('click', () => {
        currentSpeedIndex = (currentSpeedIndex + 1) % speeds.length;
        video.playbackRate = speeds[currentSpeedIndex];
        speedBtn.textContent = `${speeds[currentSpeedIndex]}x`;
    });
    
    skipBackBtn.addEventListener('click', () => {
        video.currentTime = Math.max(0, video.currentTime - 10);
    });
    
    skipForwardBtn.addEventListener('click', () => {
        video.currentTime = Math.min(video.duration, video.currentTime + 10);
    });
    
    fullscreenBtn.addEventListener('click', (e) => {
        // Open in media viewer instead of native fullscreen
        e.stopPropagation();
        const allVideos = document.querySelectorAll('.chat-video-player video');
        const items = [];
        let startIndex = 0;
        
        allVideos.forEach((vidEl, idx) => {
            if (vidEl.src) {
                const player = vidEl.closest('.chat-video-player');
                const filename = player?.querySelector('.video-filename')?.textContent || 'Video';
                items.push({
                    type: 'video',
                    src: vidEl.src,
                    name: filename
                });
                if (vidEl === video) {
                    startIndex = idx;
                }
            }
        });
        
        if (items.length > 0) {
            openMediaViewer(items, startIndex);
        }
    });
    
    // Show controls on hover
    container.addEventListener('mousemove', () => {
        controls.classList.add('visible');
        clearTimeout(container.hideTimeout);
        container.hideTimeout = setTimeout(() => {
            if (isPlaying) {
                controls.classList.remove('visible');
            }
        }, 3000);
    });
    
    container.addEventListener('mouseleave', () => {
        if (isPlaying) {
            controls.classList.remove('visible');
        }
    });
    
    return container;
}

// Create media viewer modal
function createMediaViewer() {
    const overlay = document.createElement('div');
    overlay.className = 'media-viewer';
    overlay.innerHTML = `
        <div class="media-viewer-backdrop"></div>
        <div class="media-viewer-content">
            <button class="media-viewer-close">
                <svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor"/></svg>
            </button>
            <button class="media-viewer-nav media-viewer-prev">
                <svg viewBox="0 0 24 24"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" fill="currentColor"/></svg>
            </button>
            <button class="media-viewer-nav media-viewer-next">
                <svg viewBox="0 0 24 24"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" fill="currentColor"/></svg>
            </button>
            <div class="zoom-controls">
                <button class="zoom-btn zoom-out-btn" title="Уменьшить">
                    <svg viewBox="0 0 24 24"><path d="M19 13H5v-2h14v2z" fill="currentColor"/></svg>
                </button>
                <span class="zoom-indicator">100%</span>
                <button class="zoom-btn zoom-in-btn" title="Увеличить">
                    <svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" fill="currentColor"/></svg>
                </button>
                <button class="zoom-btn zoom-reset-btn" title="Сбросить">
                    <svg viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" fill="currentColor"/></svg>
                </button>
            </div>
            <div class="media-viewer-container"></div>
            <div class="media-viewer-info"></div>
        </div>
    `;
    return overlay;
}

let mediaViewerInstance = null;
let mediaItems = [];
let currentMediaIndex = 0;

function openMediaViewer(items, startIndex = 0) {
    if (!mediaViewerInstance) {
        mediaViewerInstance = createMediaViewer();
        document.body.appendChild(mediaViewerInstance);
        
        mediaViewerInstance.querySelector('.media-viewer-close').addEventListener('click', closeMediaViewer);
        mediaViewerInstance.querySelector('.media-viewer-backdrop').addEventListener('click', closeMediaViewer);
        mediaViewerInstance.querySelector('.media-viewer-prev').addEventListener('click', () => navigateMedia(-1));
        mediaViewerInstance.querySelector('.media-viewer-next').addEventListener('click', () => navigateMedia(1));
        
        document.addEventListener('keydown', (e) => {
            if (!mediaViewerOpen) return;
            if (e.key === 'Escape') closeMediaViewer();
            if (e.key === 'ArrowLeft') navigateMedia(-1);
            if (e.key === 'ArrowRight') navigateMedia(1);
        });
    }
    
    mediaItems = items;
    currentMediaIndex = startIndex;
    mediaViewerOpen = true;
    mediaViewerInstance.classList.add('open');
    showMediaItem(currentMediaIndex);
}

function closeMediaViewer() {
    mediaViewerOpen = false;
    if (mediaViewerInstance) {
        mediaViewerInstance.classList.remove('open');
    }
    // Stop any playing videos
    const videos = mediaViewerInstance?.querySelectorAll('video');
    videos?.forEach(v => v.pause());
}

function navigateMedia(direction) {
    currentMediaIndex = (currentMediaIndex + direction + mediaItems.length) % mediaItems.length;
    showMediaItem(currentMediaIndex);
}

function showMediaItem(index) {
    const container = mediaViewerInstance.querySelector('.media-viewer-container');
    const info = mediaViewerInstance.querySelector('.media-viewer-info');
    const item = mediaItems[index];
    
    container.innerHTML = '';
    
    // Reset zoom state for new item
    container.dataset.zoom = '1';
    
    if (item.type === 'image') {
        const imgWrapper = document.createElement('div');
        imgWrapper.className = 'image-viewer-wrapper';
        
        const img = document.createElement('img');
        img.className = 'media-viewer-image';
        img.src = item.src;
        img.alt = item.name;
        img.draggable = false;
        
        let scale = 1;
        let isDragging = false;
        let startX = 0, startY = 0;
        let translateX = 0, translateY = 0;
        
        const updateTransform = () => {
            img.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
            imgWrapper.style.cursor = scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in';
            imgWrapper.style.overflow = scale > 1 ? 'visible' : 'hidden';
            
            // Update zoom indicator
            const zoomIndicator = mediaViewerInstance.querySelector('.zoom-indicator');
            if (zoomIndicator) {
                zoomIndicator.textContent = `${Math.round(scale * 100)}%`;
            }
            
            // Update zoom buttons state
            const zoomOutBtn = mediaViewerInstance.querySelector('.zoom-out-btn');
            const zoomInBtn = mediaViewerInstance.querySelector('.zoom-in-btn');
            if (zoomOutBtn) zoomOutBtn.disabled = scale <= 0.5;
            if (zoomInBtn) zoomInBtn.disabled = scale >= 5;
        };
        
        const zoomToScale = (newScale, centerX, centerY) => {
            if (newScale !== scale) {
                const rect = img.getBoundingClientRect();
                const mouseX = centerX !== undefined ? centerX - rect.left - rect.width / 2 : 0;
                const mouseY = centerY !== undefined ? centerY - rect.top - rect.height / 2 : 0;
                
                translateX -= mouseX * (newScale / scale - 1);
                translateY -= mouseY * (newScale / scale - 1);
                scale = newScale;
            }
            updateTransform();
            container.dataset.zoom = scale.toString();
        };
        
        // Zoom buttons
        const zoomControls = mediaViewerInstance.querySelector('.zoom-controls');
        if (zoomControls) {
            const zoomInBtn = zoomControls.querySelector('.zoom-in-btn');
            const zoomOutBtn = zoomControls.querySelector('.zoom-out-btn');
            const resetBtn = zoomControls.querySelector('.zoom-reset-btn');
            
            if (zoomInBtn) {
                zoomInBtn.onclick = () => {
                    const newScale = Math.min(scale * 1.25, 5);
                    zoomToScale(newScale);
                };
            }
            
            if (zoomOutBtn) {
                zoomOutBtn.onclick = () => {
                    const newScale = Math.max(scale * 0.8, 0.5);
                    zoomToScale(newScale);
                };
            }
            
            if (resetBtn) {
                resetBtn.onclick = () => {
                    scale = 1;
                    translateX = 0;
                    translateY = 0;
                    updateTransform();
                    container.dataset.zoom = '1';
                };
            }
        }
        
        // Wheel zoom
        imgWrapper.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? 0.9 : 1.1;
            const newScale = Math.min(Math.max(scale * delta, 0.5), 5);
            zoomToScale(newScale, e.clientX, e.clientY);
        });
        
        // Drag when zoomed
        imgWrapper.addEventListener('mousedown', (e) => {
            if (scale > 1) {
                isDragging = true;
                startX = e.clientX - translateX;
                startY = e.clientY - translateY;
                imgWrapper.style.cursor = 'grabbing';
                img.style.transition = 'none'; // Disable transition during drag for smooth movement
            }
        });
        
        const handleMouseMove = (e) => {
            if (isDragging) {
                translateX = e.clientX - startX;
                translateY = e.clientY - startY;
                img.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
            }
        };
        
        const handleMouseUp = () => {
            if (isDragging) {
                isDragging = false;
                img.style.transition = ''; // Re-enable transition
                updateTransform();
            }
        };
        
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
        
        // Double click to reset zoom
        imgWrapper.addEventListener('dblclick', () => {
            scale = 1;
            translateX = 0;
            translateY = 0;
            updateTransform();
            container.dataset.zoom = '1';
        });
        
        imgWrapper.appendChild(img);
        container.appendChild(imgWrapper);
    } else if (item.type === 'video') {
        const videoWrapper = document.createElement('div');
        videoWrapper.className = 'media-viewer-video-wrapper';
        
        const video = document.createElement('video');
        video.src = item.src;
        video.autoplay = true;
        videoWrapper.appendChild(video);
        
        // Custom controls for fullscreen video
        const controls = document.createElement('div');
        controls.className = 'media-viewer-video-controls';
        
        // Progress bar
        const progressContainer = document.createElement('div');
        progressContainer.className = 'mv-progress';
        
        const progressBar = document.createElement('div');
        progressBar.className = 'mv-progress-bar';
        
        const progressFill = document.createElement('div');
        progressFill.className = 'mv-progress-fill';
        
        const progressHandle = document.createElement('div');
        progressHandle.className = 'mv-progress-handle';
        
        progressBar.appendChild(progressFill);
        progressBar.appendChild(progressHandle);
        progressContainer.appendChild(progressBar);
        
        // Time display
        const timeDisplay = document.createElement('div');
        timeDisplay.className = 'mv-time';
        timeDisplay.textContent = '0:00 / 0:00';
        
        // Buttons row
        const buttonsRow = document.createElement('div');
        buttonsRow.className = 'mv-buttons-row';
        
        // Play/Pause
        const playBtn = document.createElement('button');
        playBtn.className = 'mv-btn mv-play-btn';
        playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>';
        
        // Volume
        const volumeContainer = document.createElement('div');
        volumeContainer.className = 'mv-volume-container';
        
        const volumeBtn = document.createElement('button');
        volumeBtn.className = 'mv-btn mv-volume-btn';
        volumeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" fill="currentColor"/></svg>';
        
        const volumeSlider = document.createElement('input');
        volumeSlider.type = 'range';
        volumeSlider.className = 'mv-volume-slider';
        volumeSlider.min = 0;
        volumeSlider.max = 100;
        volumeSlider.value = 100;
        
        volumeContainer.appendChild(volumeBtn);
        volumeContainer.appendChild(volumeSlider);
        
        // Skip buttons
        const skipBackBtn = document.createElement('button');
        skipBackBtn.className = 'mv-btn mv-skip-btn';
        skipBackBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z" fill="currentColor"/></svg>';
        
        const skipForwardBtn = document.createElement('button');
        skipForwardBtn.className = 'mv-btn mv-skip-btn';
        skipForwardBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" fill="currentColor"/></svg>';
        
        // Speed button
        const speedBtn = document.createElement('button');
        speedBtn.className = 'mv-btn mv-speed-btn';
        speedBtn.textContent = '1x';
        
        // Fullscreen toggle (closes viewer)
        const fullscreenCloseBtn = document.createElement('button');
        fullscreenCloseBtn.className = 'mv-btn mv-fullscreen-btn';
        fullscreenCloseBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" fill="currentColor"/></svg>';
        fullscreenCloseBtn.title = 'Exit fullscreen';
        
        buttonsRow.appendChild(playBtn);
        buttonsRow.appendChild(volumeContainer);
        buttonsRow.appendChild(skipBackBtn);
        buttonsRow.appendChild(skipForwardBtn);
        buttonsRow.appendChild(speedBtn);
        buttonsRow.appendChild(fullscreenCloseBtn);
        
        controls.appendChild(progressContainer);
        controls.appendChild(timeDisplay);
        controls.appendChild(buttonsRow);
        
        videoWrapper.appendChild(controls);
        
        // State
        let isPlaying = true;
        const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
        let currentSpeedIndex = 2;
        
        // Event handlers
        video.addEventListener('loadedmetadata', () => {
            const mins = Math.floor(video.duration / 60);
            const secs = Math.floor(video.duration % 60);
            timeDisplay.textContent = `0:00 / ${mins}:${secs.toString().padStart(2, '0')}`;
        });
        
        video.addEventListener('timeupdate', () => {
            const progress = (video.currentTime / video.duration) * 100;
            progressFill.style.width = `${progress}%`;
            
            const currentMins = Math.floor(video.currentTime / 60);
            const currentSecs = Math.floor(video.currentTime % 60);
            const totalMins = Math.floor(video.duration / 60);
            const totalSecs = Math.floor(video.duration % 60);
            timeDisplay.textContent = `${currentMins}:${currentSecs.toString().padStart(2, '0')} / ${totalMins}:${totalSecs.toString().padStart(2, '0')}`;
        });
        
        playBtn.addEventListener('click', () => {
            if (isPlaying) {
                video.pause();
                playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
            } else {
                video.play();
                playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>';
            }
            isPlaying = !isPlaying;
        });
        
        volumeBtn.addEventListener('click', () => {
            if (video.muted) {
                video.muted = false;
                volumeSlider.value = 100;
                volumeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" fill="currentColor"/></svg>';
            } else {
                video.muted = true;
                volumeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" fill="currentColor"/></svg>';
            }
        });
        
        volumeSlider.addEventListener('input', () => {
            video.volume = volumeSlider.value / 100;
            video.muted = volumeSlider.value === 0;
        });
        
        let isDragging = false;
        let dragStartX = 0;
        let hasMoved = false;
        
        const seekVideo = (e) => {
            const rect = progressBar.getBoundingClientRect();
            const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            video.currentTime = percent * video.duration;
        };
        
        progressContainer.addEventListener('click', (e) => {
            // Only seek if we haven't been dragging
            if (!hasMoved) {
                seekVideo(e);
            }
            hasMoved = false;
        });
        
        progressContainer.addEventListener('mousedown', (e) => {
            isDragging = true;
            dragStartX = e.clientX;
            hasMoved = false;
            seekVideo(e);
            e.preventDefault();
        });
        
        document.addEventListener('mousemove', (e) => {
            if (isDragging) {
                // Check if moved significantly
                if (Math.abs(e.clientX - dragStartX) > 5) {
                    hasMoved = true;
                }
                seekVideo(e);
            }
        });
        
        document.addEventListener('mouseup', () => {
            isDragging = false;
        });
        
        speedBtn.addEventListener('click', () => {
            currentSpeedIndex = (currentSpeedIndex + 1) % speeds.length;
            video.playbackRate = speeds[currentSpeedIndex];
            speedBtn.textContent = `${speeds[currentSpeedIndex]}x`;
        });
        
        skipBackBtn.addEventListener('click', () => {
            video.currentTime = Math.max(0, video.currentTime - 10);
        });
        
        skipForwardBtn.addEventListener('click', () => {
            video.currentTime = Math.min(video.duration, video.currentTime + 10);
        });
        
        fullscreenCloseBtn.addEventListener('click', () => {
            closeMediaViewer();
        });
        
        // Show/hide controls
        videoWrapper.addEventListener('mousemove', () => {
            controls.classList.add('visible');
            clearTimeout(videoWrapper.hideTimeout);
            videoWrapper.hideTimeout = setTimeout(() => {
                if (isPlaying) controls.classList.remove('visible');
            }, 3000);
        });
        
        videoWrapper.addEventListener('mouseleave', () => {
            if (isPlaying) controls.classList.remove('visible');
        });
        
        // Click to toggle play
        video.addEventListener('click', () => {
            playBtn.click();
        });
        
        container.appendChild(videoWrapper);
    }
    
    info.textContent = item.name || '';
    
    // Update navigation visibility
    const prevBtn = mediaViewerInstance.querySelector('.media-viewer-prev');
    const nextBtn = mediaViewerInstance.querySelector('.media-viewer-next');
    prevBtn.style.display = mediaItems.length > 1 ? '' : 'none';
    nextBtn.style.display = mediaItems.length > 1 ? '' : 'none';
}

export function createFileAttachmentRenderer({getFileUrl, formatFileSize, onImageContextMenu}) {
    return function renderFileAttachment(file, messageId = null) {
        const container = document.createElement('div');
        container.className = 'chat-message-file';
        container.dataset.fileId = file.id;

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
            
            // Reserve space while loading to prevent scroll jumps
            img.style.minHeight = '100px';
            
            // Click to open in fullscreen viewer
            img.addEventListener('click', (e) => {
                e.stopPropagation();
                // Collect all images in current chat
                const allImages = document.querySelectorAll('.chat-message-image');
                const items = [];
                let startIndex = 0;
                
                allImages.forEach((imgEl, idx) => {
                    if (imgEl.src && imgEl.complete) {
                        items.push({
                            type: 'image',
                            src: imgEl.src,
                            name: imgEl.alt
                        });
                        if (imgEl === img) {
                            startIndex = idx;
                        }
                    }
                });
                
                if (items.length > 0) {
                    openMediaViewer(items, startIndex);
                }
            });
            
            if (onImageContextMenu) {
                img.addEventListener('contextmenu', (e) => onImageContextMenu(e, file));
            }
            container.appendChild(img);
            return container;
        }

        if (isWebmVideo) {
            container.appendChild(createVideoCircle(fileUrl));
            return container;
        }

        if (isVideoType(file.mimeType)) {
            const videoPlayer = createModernVideoPlayer(fileUrl, file.originalName);
            
            // Double-click for fullscreen
            const video = videoPlayer.querySelector('video');
            video.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                // Collect all videos
                const allVideos = document.querySelectorAll('.chat-video-player video');
                const items = [];
                let startIndex = 0;
                
                allVideos.forEach((vidEl, idx) => {
                    if (vidEl.src) {
                        const player = vidEl.closest('.chat-video-player');
                        const filename = player?.querySelector('.video-filename')?.textContent || 'Video';
                        items.push({
                            type: 'video',
                            src: vidEl.src,
                            name: filename
                        });
                        if (vidEl === video) {
                            startIndex = idx;
                        }
                    }
                });
                
                if (items.length > 0) {
                    openMediaViewer(items, startIndex);
                }
            });
            
            container.appendChild(videoPlayer);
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