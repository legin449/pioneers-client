import { t } from '../../ui/i18n.js';

function isSelfPreviewStream(streamId) {
    return streamId === 'cameraVideo' || streamId === 'displayVideo';
}

export const VIDEO_MANAGER_LAYOUT_EVENT_NAME = 'video-manager:layout-changed';

export class VideoStreamManager {
    /**
     * @param {string} containerId - DOM id of video container element.
     */
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.streams = new Map();
        this.videoElements = new Map();
        this.tileElements = new Map();
        this.speakingStates = new Map();
        this.renderSuspendedStates = new Map();
        this.streamAudioElements = new Map();
        this.streamPlaybackStates = new Map();
        this.layoutMode = 'grid';
        this.mainVideoId = null;
        this.volumeContextMenu = null;
        this.videoContextMenuHandlers = new Map();
        this.streamContextMenuHandlers = new Map();
        this.fullscreenThumbnailsPosition = null;
        this.thumbnailsDockDrag = null;
        this.suppressThumbnailClick = false;
        this.lastLayoutSnapshotKey = '';

        this.videoClickHandler = this.handleVideoClick.bind(this);
        this.resizeHandler = this.handleResize.bind(this);
        this.fullscreenChangeHandler = this.handleDocumentFullscreenChange.bind(this);
        this.documentPointerDownHandler = this.handleDocumentPointerDown.bind(this);
        this.documentPointerMoveHandler = this.handleDocumentPointerMove.bind(this);
        this.documentPointerUpHandler = this.handleDocumentPointerUp.bind(this);
        this.documentKeyDownHandler = this.handleDocumentKeyDown.bind(this);

        window.addEventListener('resize', this.resizeHandler);
        document.addEventListener('fullscreenchange', this.fullscreenChangeHandler);
        document.addEventListener('pointerdown', this.documentPointerDownHandler);
        document.addEventListener('pointermove', this.documentPointerMoveHandler);
        document.addEventListener('pointerup', this.documentPointerUpHandler);
        document.addEventListener('keydown', this.documentKeyDownHandler);
        this.syncFullscreenUiState();
    }

    /**
     * Detaches global listeners and removes all managed streams.
     *
     * @returns {void}
     */
    destroy() {
        window.removeEventListener('resize', this.resizeHandler);
        document.removeEventListener('fullscreenchange', this.fullscreenChangeHandler);
        document.removeEventListener('pointerdown', this.documentPointerDownHandler);
        document.removeEventListener('pointermove', this.documentPointerMoveHandler);
        document.removeEventListener('pointerup', this.documentPointerUpHandler);
        document.removeEventListener('keydown', this.documentKeyDownHandler);
        document.body.classList.remove('app-video-only');
        this.closeVolumeMenu();
        this.removeAllStreams();
    }

    /**
     * Adds media stream tile to the UI and keeps manager maps in sync.
     *
     * @param {MediaStream} stream - Stream to render.
     * @param {string} streamId - Unique stream id.
     * @param {{muted?: boolean, controls?: boolean}} [options={}] - Video element options.
     * @returns {HTMLVideoElement|null}
     */
    addStream(stream, streamId, options = {}) {
        if (this.videoElements.has(streamId)) {
            const existingVideoElement = this.videoElements.get(streamId) || null;
            const existingTile = this.tileElements.get(streamId) || null;
            const renderingSuspended = Boolean(this.renderSuspendedStates.get(streamId));

            this.streams.set(streamId, stream);

            if (existingVideoElement) {
                if (options.muted) existingVideoElement.muted = true;
                if (options.controls) existingVideoElement.controls = true;
                if (isSelfPreviewStream(streamId)) {
                    existingVideoElement.volume = 0;
                    existingVideoElement.muted = true;
                }
                if (renderingSuspended) {
                    existingVideoElement.pause();
                    existingVideoElement.srcObject = null;
                } else {
                    existingVideoElement.srcObject = stream;
                    existingVideoElement.play().catch((error) => {
                        console.warn('Autoplay failed:', error);
                    });
                }
            }

            if (existingTile && this.layoutMode !== 'pip') {
                this.updateGridLayout();
            }

            this.syncFullscreenUiState();
            this.emitLayoutChanged();
            return existingVideoElement;
        }

        const tile = document.createElement('div');
        tile.className = 'video-tile';
        tile.dataset.streamId = streamId;

        const videoElement = document.createElement('video');
        videoElement.id = `stream-${streamId}`;
        videoElement.className = 'resizable-container';
        if (streamId === 'cameraVideo') {
            videoElement.classList.add('local-camera-mirrored');
        }
        videoElement.autoplay = true;
        videoElement.playsInline = true;

        if (options.muted) videoElement.muted = true;
        if (options.controls) videoElement.controls = true;
        if (isSelfPreviewStream(streamId)) {
            videoElement.volume = 0;
            videoElement.muted = true;
        }
        if (window.AppRuntime?.state?.media?.quickMuteSnapshot) {
            videoElement.muted = true;
        }

        videoElement.addEventListener('click', this.videoClickHandler);
        const contextHandler = this.handleVideoContextMenu.bind(this);
        videoElement.addEventListener('contextmenu', contextHandler);
        this.videoContextMenuHandlers.set(streamId, contextHandler);

        const fullscreenButton = document.createElement('button');
        fullscreenButton.type = 'button';
        fullscreenButton.className = 'video-fs-btn';
        fullscreenButton.title = t('video.fullscreen');
        fullscreenButton.textContent = '⛶';
        fullscreenButton.addEventListener('click', async (event) => {
            event.stopPropagation();
            await this.openFullscreen(streamId);
        });

        tile.appendChild(videoElement);
        tile.appendChild(fullscreenButton);

        this.streams.set(streamId, stream);
        this.videoElements.set(streamId, videoElement);
        this.tileElements.set(streamId, tile);
        this.renderSuspendedStates.set(streamId, false);

        videoElement.srcObject = stream;
        videoElement.play().catch((error) => {
            console.warn('Autoplay failed:', error);
        });

        if (this.layoutMode === 'pip') {
            this.enterPipMode(this.mainVideoId || streamId);
        } else {
            this.container.appendChild(tile);
            this.updateGridLayout();
        }

        this.syncFullscreenUiState();
        this.emitLayoutChanged();
        return videoElement;
    }

    /**
     * Handles context-menu click on video element.
     *
     * @param {MouseEvent} event - Context menu event.
     * @returns {void}
     */
    handleVideoContextMenu(event) {
        event.preventDefault();
        event.stopPropagation();
        const videoElement = event.currentTarget;
        const tile = videoElement ? videoElement.closest('.video-tile') : null;
        const streamId = tile && tile.dataset ? tile.dataset.streamId : '';
        const customHandler = this.streamContextMenuHandlers.get(streamId);
        if (typeof customHandler === 'function') {
            customHandler({
                event,
                streamId,
                tile,
                videoElement,
                clientX: event.clientX,
                clientY: event.clientY
            });
            return;
        }
        if (isSelfPreviewStream(streamId)) {
            return;
        }
        this.openVolumeMenu(videoElement, event.clientX, event.clientY);
    }

    registerStreamContextMenuHandler(streamId, handler) {
        if (!streamId || typeof handler !== 'function') {
            return;
        }

        this.streamContextMenuHandlers.set(streamId, handler);
    }

    unregisterStreamContextMenuHandler(streamId) {
        if (!streamId) {
            return;
        }

        this.streamContextMenuHandlers.delete(streamId);
    }

    /**
     * Opens custom volume popup near pointer for given video element.
     *
     * @param {HTMLVideoElement} videoElement - Target video element.
     * @param {number} x - Pointer X coordinate.
     * @param {number} y - Pointer Y coordinate.
     * @returns {void}
     */
    openVolumeMenu(videoElement, x, y) {
        this.closeVolumeMenu();
        const streamId = this.getStreamIdByVideoElement(videoElement);

        const menu = document.createElement('div');
        menu.className = 'video-volume-menu';

        const title = document.createElement('div');
        title.className = 'video-volume-title';
        title.textContent = t('video.volume');

        const row = document.createElement('div');
        row.className = 'video-volume-row';

        const muteButton = document.createElement('button');
        muteButton.type = 'button';
        muteButton.className = 'video-volume-mute';

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.step = '1';
        slider.className = 'video-volume-slider';

        const valueLabel = document.createElement('span');
        valueLabel.className = 'video-volume-value';

        const syncUi = () => {
            const playbackState = this.getStreamPlaybackState(streamId, videoElement);
            const volumePercent = Math.round(playbackState.volume * 100);
            slider.value = String(volumePercent);
            valueLabel.textContent = `${volumePercent}%`;
            muteButton.textContent = playbackState.muted ? t('video.unmute') : t('video.mute');
        };

        muteButton.addEventListener('click', (event) => {
            event.stopPropagation();
            const playbackState = this.getStreamPlaybackState(streamId, videoElement);
            this.applyStreamPlaybackState(streamId, {
                ...playbackState,
                muted: !playbackState.muted
            }, videoElement);
            syncUi();
        });

        slider.addEventListener('input', (event) => {
            event.stopPropagation();
            const value = Number(slider.value) / 100;
            this.applyStreamPlaybackState(streamId, {
                volume: value,
                muted: value === 0 ? true : false
            }, videoElement);
            syncUi();
        });

        row.appendChild(muteButton);
        row.appendChild(slider);
        row.appendChild(valueLabel);
        menu.appendChild(title);
        menu.appendChild(row);
        document.body.appendChild(menu);

        const rect = menu.getBoundingClientRect();
        const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
        const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;

        this.volumeContextMenu = menu;
        syncUi();
    }

    /**
     * Returns managed stream id for a video element.
     *
     * @param {HTMLVideoElement|null|undefined} videoElement
     * @returns {string}
     */
    getStreamIdByVideoElement(videoElement) {
        const tile = videoElement ? videoElement.closest('.video-tile') : null;
        return tile?.dataset?.streamId || '';
    }

    /**
     * Registers hidden or external audio element associated with a stream tile.
     *
     * @param {string} streamId
     * @param {HTMLMediaElement|null|undefined} mediaElement
     * @returns {void}
     */
    registerStreamAudioElement(streamId, mediaElement) {
        if (!streamId || !mediaElement) {
            return;
        }

        if (!this.streamAudioElements.has(streamId)) {
            this.streamAudioElements.set(streamId, new Set());
        }

        const elements = this.streamAudioElements.get(streamId);
        elements.add(mediaElement);

        const savedState = this.streamPlaybackStates.get(streamId);
        if (savedState) {
            this.applyPlaybackStateToElement(mediaElement, savedState);
            return;
        }

        this.streamPlaybackStates.set(streamId, this.readPlaybackStateFromElement(mediaElement));
    }

    /**
     * Unregisters hidden or external audio element associated with a stream tile.
     *
     * @param {string} streamId
     * @param {HTMLMediaElement|null|undefined} mediaElement
     * @returns {void}
     */
    unregisterStreamAudioElement(streamId, mediaElement) {
        if (!streamId || !mediaElement) {
            return;
        }

        const elements = this.streamAudioElements.get(streamId);
        if (!elements) {
            return;
        }

        elements.delete(mediaElement);
        if (elements.size === 0) {
            this.streamAudioElements.delete(streamId);
            if (!this.videoElements.has(streamId)) {
                this.streamPlaybackStates.delete(streamId);
            }
        }
    }

    /**
     * Returns playback state for a stream, preferring attached audio elements over video.
     *
     * @param {string} streamId
     * @param {HTMLMediaElement|null|undefined} fallbackElement
     * @returns {{muted: boolean, volume: number}}
     */
    getStreamPlaybackState(streamId, fallbackElement = null) {
        const playbackElement = this.getPlaybackElements(streamId, fallbackElement)[0] || null;
        if (playbackElement) {
            const state = this.readPlaybackStateFromElement(playbackElement);
            this.streamPlaybackStates.set(streamId, state);
            return state;
        }

        return this.streamPlaybackStates.get(streamId) || {
            muted: false,
            volume: 1
        };
    }

    /**
     * Applies playback state to all elements associated with a stream.
     *
     * @param {string} streamId
     * @param {{muted?: boolean, volume?: number}} nextState
     * @param {HTMLMediaElement|null|undefined} fallbackElement
     * @returns {void}
     */
    applyStreamPlaybackState(streamId, nextState = {}, fallbackElement = null) {
        const currentState = this.getStreamPlaybackState(streamId, fallbackElement);
        const normalizedState = {
            muted: typeof nextState.muted === 'boolean' ? nextState.muted : currentState.muted,
            volume: Number.isFinite(nextState.volume)
                ? Math.max(0, Math.min(1, Number(nextState.volume)))
                : currentState.volume
        };

        this.streamPlaybackStates.set(streamId, normalizedState);
        this.getPlaybackElements(streamId, fallbackElement).forEach((element) => {
            this.applyPlaybackStateToElement(element, normalizedState);
        });
    }

    /**
     * Returns media elements used for stream playback.
     *
     * @param {string} streamId
     * @param {HTMLMediaElement|null|undefined} fallbackElement
     * @returns {HTMLMediaElement[]}
     */
    getPlaybackElements(streamId, fallbackElement = null) {
        const externalAudioElements = Array.from(this.streamAudioElements.get(streamId) || []).filter((element) => {
            return Boolean(element && element.isConnected);
        });

        if (externalAudioElements.length) {
            this.streamAudioElements.set(streamId, new Set(externalAudioElements));
            return externalAudioElements;
        }

        if (fallbackElement) {
            return [fallbackElement];
        }

        const videoElement = this.videoElements.get(streamId) || null;
        return videoElement ? [videoElement] : [];
    }

    /**
     * Reads playback state from a media element.
     *
     * @param {HTMLMediaElement} mediaElement
     * @returns {{muted: boolean, volume: number}}
     */
    readPlaybackStateFromElement(mediaElement) {
        return {
            muted: Boolean(mediaElement?.muted),
            volume: Number.isFinite(mediaElement?.volume) ? Number(mediaElement.volume) : 1
        };
    }

    /**
     * Applies playback state to a media element.
     *
     * @param {HTMLMediaElement} mediaElement
     * @param {{muted: boolean, volume: number}} state
     * @returns {void}
     */
    applyPlaybackStateToElement(mediaElement, state) {
        if (!mediaElement) {
            return;
        }

        mediaElement.volume = state.volume;
        mediaElement.muted = state.muted;
    }

    /**
     * Closes and removes currently opened volume popup.
     *
     * @returns {void}
     */
    closeVolumeMenu() {
        if (this.volumeContextMenu) {
            this.volumeContextMenu.remove();
            this.volumeContextMenu = null;
        }
    }

    /**
     * Closes volume popup when user clicks outside it.
     *
     * @param {PointerEvent} event - Pointer event.
     * @returns {void}
     */
    handleDocumentPointerDown(event) {
        if (!this.volumeContextMenu) return;
        if (this.volumeContextMenu.contains(event.target)) return;
        this.closeVolumeMenu();
    }

    /**
     * Closes volume popup on Escape key.
     *
     * @param {KeyboardEvent} event - Keyboard event.
     * @returns {void}
     */
    handleDocumentKeyDown(event) {
        if (event.key === 'Escape') {
            this.closeVolumeMenu();
        }
    }

    /**
     * Sets avatar overlay content and visibility for a stream tile.
     *
     * @param {string} streamId - Target stream id.
     * @param {string} letter - Avatar letter.
     * @param {string} color - Avatar background color.
     * @param {boolean} visible - Whether overlay should be visible.
     * @returns {boolean}
     */
    setStreamAvatar(streamId, letter, color, visible) {
        const tile = this.tileElements.get(streamId);
        if (!tile) return false;

        let overlay = tile.querySelector('.avatar-video-overlay');
        if (!overlay && visible) {
            overlay = document.createElement('div');
            overlay.className = 'avatar-video-overlay';

            const avatarSurface = document.createElement('div');
            avatarSurface.className = 'avatar-video-surface';

            const avatarCircle = document.createElement('div');
            avatarCircle.className = 'avatar-video-circle';
            avatarSurface.appendChild(avatarCircle);
            overlay.appendChild(avatarSurface);
            tile.appendChild(overlay);
        }

        if (!overlay) return false;

        const avatarCircle = overlay.querySelector('.avatar-video-circle');
        if (avatarCircle) {
            avatarCircle.textContent = letter;
            avatarCircle.style.backgroundColor = color;
        }

        overlay.classList.toggle('hidden', !visible);
        return true;
    }

    /**
     * Sets informational notice overlay for a stream tile.
     *
     * @param {string} streamId
     * @param {string} message
     * @param {boolean} visible
     * @returns {boolean}
     */
    setStreamNotice(streamId, message, visible) {
        const tile = this.tileElements.get(streamId);
        if (!tile) {
            return false;
        }

        let overlay = tile.querySelector('.stream-notice-overlay');
        if (!overlay && visible) {
            overlay = document.createElement('div');
            overlay.className = 'stream-notice-overlay';

            const panel = document.createElement('div');
            panel.className = 'stream-notice-panel';

            const title = document.createElement('div');
            title.className = 'stream-notice-title';
            title.textContent = t('video.paused');

            const body = document.createElement('div');
            body.className = 'stream-notice-body';

            panel.appendChild(title);
            panel.appendChild(body);
            overlay.appendChild(panel);
            tile.appendChild(overlay);
        }

        if (!overlay) {
            return false;
        }

        const body = overlay.querySelector('.stream-notice-body');
        if (body) {
            body.textContent = String(message || '').trim();
        }

        overlay.classList.toggle('hidden', !visible);
        tile.classList.toggle('has-stream-notice', Boolean(visible));
        return true;
    }

    /**
     * Shows a sound notification overlay on a stream tile.
     *
     * @param {string} streamId - Stream ID to show notification on
     * @param {string} soundName - Name of the sound being played
     * @param {number} [duration=2000] - Duration in milliseconds to show the notification
     * @returns {boolean}
     */
    showSoundNotification(streamId, soundName, duration = 2000) {
        const tile = this.tileElements.get(streamId);
        if (!tile) {
            return false;
        }

        // Remove any existing sound notification
        const existingNotification = tile.querySelector('.sound-notification');
        if (existingNotification) {
            existingNotification.remove();
        }

        // Create sound notification element
        const notification = document.createElement('div');
        notification.className = 'sound-notification';
        notification.innerHTML = `
            <div class="sound-notification-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M3 9V15H7L12 20V4L7 9H3Z" fill="currentColor"/>
                    <path d="M16.5 12C16.5 10.23 15.48 8.71 14 7.97V16.02C15.48 15.29 16.5 13.77 16.5 12Z" fill="currentColor"/>
                    <path d="M14 3.23V5.29C16.89 6.15 19 8.83 19 12C19 15.17 16.89 17.85 14 18.71V20.77C18.01 19.86 21 16.28 21 12C21 7.72 18.01 4.14 14 3.23Z" fill="currentColor"/>
                </svg>
            </div>
            <div class="sound-notification-content">
                <div class="sound-notification-title">${t('soundpad.playingSound') || 'Playing'}</div>
                <div class="sound-notification-name">${soundName}</div>
            </div>
        `;

        tile.appendChild(notification);

        // Auto-remove after duration
        setTimeout(() => {
            notification.classList.add('sound-notification-fade-out');
            setTimeout(() => {
                notification.remove();
            }, 300);
        }, duration);

        return true;
    }

    /**
     * Suspends or resumes local rendering for a stream tile without touching the underlying stream.
     *
     * @param {string} streamId
     * @param {boolean} suspended
     * @returns {boolean}
     */
    setStreamRenderingSuspended(streamId, suspended) {
        const videoElement = this.videoElements.get(streamId);
        const tile = this.tileElements.get(streamId);
        if (!videoElement || !tile) {
            return false;
        }

        const shouldSuspend = Boolean(suspended);
        this.renderSuspendedStates.set(streamId, shouldSuspend);
        tile.classList.toggle('is-rendering-suspended', shouldSuspend);

        if (shouldSuspend) {
            videoElement.pause();
            videoElement.srcObject = null;
            return true;
        }

        const stream = this.streams.get(streamId) || null;
        videoElement.srcObject = stream;
        videoElement.play().catch((error) => {
            console.warn('Autoplay failed:', error);
        });
        return true;
    }

    /**
     * Updates speaking highlight state for a stream tile.
     *
     * @param {string} streamId
     * @param {boolean} speaking
     * @param {number} [intensity=0]
     * @returns {boolean}
     */
    setStreamSpeaking(streamId, speaking, intensity = 0) {
        const tile = this.tileElements.get(streamId);
        if (!tile) {
            return false;
        }

        const normalizedIntensity = Number.isFinite(intensity)
            ? Math.max(0, Math.min(1, intensity))
            : 0;

        tile.classList.toggle('is-speaking', Boolean(speaking));
        tile.style.setProperty('--speaking-level', normalizedIntensity.toFixed(3));
        this.speakingStates.set(streamId, {
            speaking: Boolean(speaking),
            intensity: normalizedIntensity
        });
        return true;
    }

    /**
     * Removes tile element and updates current layout mode if needed.
     *
     * @param {string} tileId - Tile/stream id.
     * @returns {boolean}
     */
    removeTile(tileId) {
        const tile = this.tileElements.get(tileId);
        if (!tile) return false;

        tile.remove();
        this.tileElements.delete(tileId);

        if (this.mainVideoId === tileId) {
            this.mainVideoId = Array.from(this.tileElements.keys())[0] || null;
        }

        if (this.tileElements.size === 0) {
            this.layoutMode = 'grid';
            this.mainVideoId = null;
            this.updateGridLayout();
            this.emitLayoutChanged();
            return true;
        }

        if (this.layoutMode === 'pip' && this.mainVideoId) {
            this.enterPipMode(this.mainVideoId);
        } else {
            this.updateGridLayout();
        }

        this.emitLayoutChanged();
        return true;
    }

    /**
     * Requests browser fullscreen and keeps regular stream focus behavior.
     *
     * @param {string} streamId - Stream id to focus.
     * @returns {Promise<void>}
     */
    async openFullscreen(streamId) {
        if (!this.tileElements.has(streamId)) return;

        if (this.layoutMode !== 'pip' || this.mainVideoId !== streamId) {
            this.enterPipMode(streamId);
        }

        if (document.fullscreenElement) {
            this.syncFullscreenUiState();
            return;
        }

        try {
            await document.documentElement.requestFullscreen();
        } catch (error) {
            console.error('Failed to enter fullscreen:', error);
        }
    }

    /**
     * Re-renders focus layouts on viewport resize.
     *
     * @returns {void}
     */
    handleResize() {
        if (this.layoutMode === 'pip' && this.mainVideoId) {
            this.enterPipMode(this.mainVideoId);
        }

        if (document.fullscreenElement) {
            this.keepThumbnailsDockInViewport();
        }
    }

    /**
     * Keeps internal layout mode in sync with document fullscreen state.
     *
     * @returns {void}
     */
    handleDocumentFullscreenChange() {
        this.syncFullscreenUiState();
    }

    /**
     * Syncs fullscreen-specific UI state in renderer.
     *
     * @returns {void}
     */
    syncFullscreenUiState() {
        const isDocumentFullscreen = Boolean(document.fullscreenElement);
        document.body.classList.toggle('app-video-only', isDocumentFullscreen);

        this.tileElements.forEach((tile) => {
            const fullscreenButton = tile.querySelector('.video-fs-btn');
            if (fullscreenButton) {
                fullscreenButton.hidden = isDocumentFullscreen;
            }
        });

        this.renderFullscreenExitButton(isDocumentFullscreen);

        if (!isDocumentFullscreen) {
            this.thumbnailsDockDrag = null;
            this.suppressThumbnailClick = false;
        }

        this.emitLayoutChanged();
    }

    /**
     * Renders global exit button while document is in fullscreen mode.
     *
     * @param {boolean} isDocumentFullscreen - Current fullscreen state.
     * @returns {void}
     */
    renderFullscreenExitButton(isDocumentFullscreen) {
        const existingButton = this.container.querySelector('.fullscreen-exit-btn');
        if (!isDocumentFullscreen) {
            if (existingButton) {
                existingButton.remove();
            }
            return;
        }

        const isFocusMode = this.layoutMode === 'pip';
        const host = isFocusMode
            ? this.container.querySelector('.main-video-container')
            : this.container;
        if (!host) return;

        if (existingButton && existingButton.parentElement !== host) {
            existingButton.remove();
        }

        const button = existingButton && existingButton.parentElement === host
            ? existingButton
            : document.createElement('button');
        if (!button.parentElement) {
            button.type = 'button';
            button.className = 'fullscreen-exit-btn';
            button.textContent = t('video.exitFullscreen');
            button.addEventListener('click', async (event) => {
                event.stopPropagation();
                if (!document.fullscreenElement) return;
                try {
                    await document.exitFullscreen();
                } catch (error) {
                    console.error('Failed to exit fullscreen:', error);
                }
            });
            host.appendChild(button);
        }
    }

    /**
     * Handles pointer move events for dragging fullscreen thumbnails dock.
     *
     * @param {PointerEvent} event - Pointer event.
     * @returns {void}
     */
    handleDocumentPointerMove(event) {
        if (!this.thumbnailsDockDrag || !document.fullscreenElement) return;

        const dock = this.container.querySelector('.thumbnails-container.fullscreen-thumbnails-dock');
        if (!dock) return;

        this.thumbnailsDockDrag.endX = event.clientX;
        this.thumbnailsDockDrag.endY = event.clientY;

        const distanceX = Math.abs(event.clientX - this.thumbnailsDockDrag.startX);
        const distanceY = Math.abs(event.clientY - this.thumbnailsDockDrag.startY);
        if (!this.thumbnailsDockDrag.moved && distanceX + distanceY >= 3) {
            this.thumbnailsDockDrag.moved = true;
            dock.classList.add('is-dragging');
        }
        if (!this.thumbnailsDockDrag.moved) return;

        const margin = 12;
        const maxX = window.innerWidth - this.thumbnailsDockDrag.width - margin;
        const maxY = window.innerHeight - this.thumbnailsDockDrag.height - margin;
        const nextX = Math.min(maxX, Math.max(margin, event.clientX - this.thumbnailsDockDrag.offsetX));
        const nextY = Math.min(maxY, Math.max(margin, event.clientY - this.thumbnailsDockDrag.offsetY));

        this.fullscreenThumbnailsPosition = { x: nextX, y: nextY };
        this.applyFullscreenThumbnailsPosition(dock);
    }

    /**
     * Stops dragging thumbnails dock when pointer is released.
     *
     * @returns {void}
     */
    handleDocumentPointerUp() {
        const dock = this.container.querySelector('.thumbnails-container.fullscreen-thumbnails-dock');
        if (dock) {
            dock.classList.remove('is-dragging');
        }

        if (this.thumbnailsDockDrag && !this.thumbnailsDockDrag.moved) {
            const distanceX = Math.abs(this.thumbnailsDockDrag.endX - this.thumbnailsDockDrag.startX);
            const distanceY = Math.abs(this.thumbnailsDockDrag.endY - this.thumbnailsDockDrag.startY);
            if (distanceX + distanceY >= 2) {
                this.thumbnailsDockDrag.moved = true;
            }
        }

        if (this.thumbnailsDockDrag && this.thumbnailsDockDrag.moved) {
            this.suppressThumbnailClick = true;
            this.snapFullscreenThumbnailsDockToEdge();
        }
        this.thumbnailsDockDrag = null;
    }

    /**
     * Handles click on stream video and toggles focus mode.
     *
     * @param {MouseEvent} event - Click event.
     * @returns {void}
     */
    handleVideoClick(event) {
        const videoElement = event.currentTarget;
        const streamId = videoElement.id.replace('stream-', '');

        if (this.layoutMode === 'pip' && this.mainVideoId === streamId) {
            this.exitPipMode();
        } else {
            this.enterPipMode(streamId);
        }
    }

    /**
     * Switches layout to picture-in-picture style focus mode.
     *
     * @param {string} mainStreamId - Stream id to focus.
     * @returns {void}
     */
    enterPipMode(mainStreamId) {
        if (!this.tileElements.has(mainStreamId)) {
            console.warn(`Stream ${mainStreamId} not found`);
            return;
        }

        this.layoutMode = 'pip';
        this.mainVideoId = mainStreamId;
        this.renderFocusLayout(mainStreamId);
    }

    /**
     * Exits picture-in-picture focus mode back to grid.
     *
     * @returns {void}
     */
    exitPipMode() {
        if (this.layoutMode !== 'pip') return;

        this.layoutMode = 'grid';
        this.mainVideoId = null;
        this.restoreGridLayout();
    }

    /**
     * Returns stream id currently considered focused in UI.
     *
     * @returns {string|null}
     */
    getFocusedStreamId() {
        if (this.layoutMode === 'pip') {
            return this.mainVideoId || null;
        }

        if (this.tileElements.size === 1) {
            return Array.from(this.tileElements.keys())[0] || null;
        }

        return null;
    }

    /**
     * Returns current layout snapshot.
     *
     * @returns {{layoutMode: string, mainStreamId: string|null, focusedStreamId: string|null, streamIds: string[]}}
     */
    getLayoutSnapshot() {
        return {
            layoutMode: this.layoutMode,
            mainStreamId: this.mainVideoId || null,
            focusedStreamId: this.getFocusedStreamId(),
            streamIds: Array.from(this.tileElements.keys())
        };
    }

    /**
     * Emits layout-change event for external listeners.
     *
     * @returns {void}
     */
    emitLayoutChanged() {
        if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
            return;
        }

        const snapshot = this.getLayoutSnapshot();
        const nextKey = JSON.stringify(snapshot);
        if (nextKey === this.lastLayoutSnapshotKey) {
            return;
        }

        this.lastLayoutSnapshotKey = nextKey;
        window.dispatchEvent(new CustomEvent(VIDEO_MANAGER_LAYOUT_EVENT_NAME, {
            detail: snapshot
        }));
    }

    /**
     * Renders focus layout with one main tile and optional thumbnails row.
     *
     * @param {string} mainStreamId - Stream id for main tile.
     * @returns {void}
     */
    renderFocusLayout(mainStreamId) {
        this.clearContainer();
        this.container.classList.add('video-focus-mode');
        const isDocumentFullscreen = Boolean(document.fullscreenElement);

        const mainContainer = document.createElement('div');
        mainContainer.className = 'main-video-container';

        const thumbnailsContainer = document.createElement('div');
        thumbnailsContainer.className = 'thumbnails-container';

        const thumbnailsRow = document.createElement('div');
        thumbnailsRow.className = 'thumbnails-row';

        Array.from(this.tileElements.entries()).forEach(([streamId, tile]) => {
            this.resetTileStyles(tile);

            if (streamId === mainStreamId) {
                tile.classList.add('main-video-tile');
                mainContainer.appendChild(tile);
                return;
            }

            tile.classList.add('thumbnail-tile');
            tile.onclick = (event) => {
                if (event.target.closest('.video-fs-btn')) return;
                if (this.suppressThumbnailClick) {
                    this.suppressThumbnailClick = false;
                    return;
                }
                this.enterPipMode(streamId);
            };

            thumbnailsRow.appendChild(tile);
        });

        this.container.appendChild(mainContainer);

        if (thumbnailsRow.childElementCount > 0) {
            if (isDocumentFullscreen) {
                this.configureFullscreenThumbnailsDock(thumbnailsContainer);
            }
            thumbnailsContainer.appendChild(thumbnailsRow);
            this.container.appendChild(thumbnailsContainer);
        }

        this.syncFullscreenUiState();
    }

    /**
     * Applies fullscreen behavior to thumbnails dock.
     *
     * @param {HTMLElement} thumbnailsContainer - Thumbnails dock element.
     * @returns {void}
     */
    configureFullscreenThumbnailsDock(thumbnailsContainer) {
        thumbnailsContainer.classList.add('fullscreen-thumbnails-dock');
        thumbnailsContainer.addEventListener('pointerdown', (event) => {
            if (!document.fullscreenElement || event.button !== 0) return;

            const rect = thumbnailsContainer.getBoundingClientRect();
            this.thumbnailsDockDrag = {
                width: rect.width,
                height: rect.height,
                offsetX: event.clientX - rect.left,
                offsetY: event.clientY - rect.top,
                startX: event.clientX,
                startY: event.clientY,
                endX: event.clientX,
                endY: event.clientY,
                moved: false
            };
            event.preventDefault();
            event.stopPropagation();
        });
        this.applyFullscreenThumbnailsPosition(thumbnailsContainer);
    }

    /**
     * Applies saved fullscreen thumbnails position, or default bottom-right.
     *
     * @param {HTMLElement} thumbnailsContainer - Thumbnails dock element.
     * @returns {void}
     */
    applyFullscreenThumbnailsPosition(thumbnailsContainer) {
        if (this.fullscreenThumbnailsPosition) {
            thumbnailsContainer.style.left = `${this.fullscreenThumbnailsPosition.x}px`;
            thumbnailsContainer.style.top = `${this.fullscreenThumbnailsPosition.y}px`;
            thumbnailsContainer.style.right = 'auto';
            thumbnailsContainer.style.bottom = 'auto';
            thumbnailsContainer.style.transform = 'none';
            return;
        }

        thumbnailsContainer.style.left = 'auto';
        thumbnailsContainer.style.top = 'auto';
        thumbnailsContainer.style.right = '14px';
        thumbnailsContainer.style.bottom = '14px';
        thumbnailsContainer.style.transform = 'none';
    }

    /**
     * Keeps stored thumbnails dock position within viewport bounds.
     *
     * @returns {void}
     */
    keepThumbnailsDockInViewport() {
        const dock = this.container.querySelector('.thumbnails-container.fullscreen-thumbnails-dock');
        if (!dock || !this.fullscreenThumbnailsPosition) return;

        const margin = 12;
        const rect = dock.getBoundingClientRect();
        const maxX = window.innerWidth - rect.width - margin;
        const maxY = window.innerHeight - rect.height - margin;
        this.fullscreenThumbnailsPosition = {
            x: Math.min(maxX, Math.max(margin, this.fullscreenThumbnailsPosition.x)),
            y: Math.min(maxY, Math.max(margin, this.fullscreenThumbnailsPosition.y))
        };
        this.applyFullscreenThumbnailsPosition(dock);
    }

    /**
     * Snaps fullscreen thumbnails dock to the nearest viewport edges.
     *
     * @returns {void}
     */
    snapFullscreenThumbnailsDockToEdge() {
        const dock = this.container.querySelector('.thumbnails-container.fullscreen-thumbnails-dock');
        if (!dock || !this.fullscreenThumbnailsPosition) return;

        const margin = 12;
        const rect = dock.getBoundingClientRect();
        const threshold = 40;
        const distances = {
            left: this.fullscreenThumbnailsPosition.x,
            right: window.innerWidth - (this.fullscreenThumbnailsPosition.x + rect.width),
            top: this.fullscreenThumbnailsPosition.y,
            bottom: window.innerHeight - (this.fullscreenThumbnailsPosition.y + rect.height)
        };

        if (distances.left <= threshold) {
            this.fullscreenThumbnailsPosition.x = margin;
        } else if (distances.right <= threshold) {
            this.fullscreenThumbnailsPosition.x = window.innerWidth - rect.width - margin;
        }

        if (distances.top <= threshold) {
            this.fullscreenThumbnailsPosition.y = margin;
        } else if (distances.bottom <= threshold) {
            this.fullscreenThumbnailsPosition.y = window.innerHeight - rect.height - margin;
        }

        this.keepThumbnailsDockInViewport();
    }

    /**
     * Resets CSS classes and inline styles of a tile to base state.
     *
     * @param {HTMLElement} tile - Tile element.
     * @returns {void}
     */
    resetTileStyles(tile) {
        tile.className = 'video-tile';
        tile.onclick = null;

        const video = tile.querySelector('video');
        if (video) {
            video.className = 'resizable-container';
            video.style.width = '';
            video.style.height = '';
            video.style.maxWidth = '';
            video.style.maxHeight = '';
            video.style.objectFit = '';
            video.style.position = '';
            video.style.top = '';
            video.style.left = '';
        }
    }

    /**
     * Removes all children from manager container.
     *
     * @returns {void}
     */
    clearContainer() {
        while (this.container.firstChild) {
            this.container.removeChild(this.container.firstChild);
        }
    }

    /**
     * Restores classic grid layout with all existing tiles.
     *
     * @returns {void}
     */
    restoreGridLayout() {
        this.clearContainer();
        this.container.classList.remove('video-focus-mode');

        this.tileElements.forEach((tile) => {
            this.resetTileStyles(tile);
            this.container.appendChild(tile);
        });

        this.updateGridLayout();
        this.syncFullscreenUiState();
    }

    /**
     * Applies grid template based on active tile count.
     *
     * @returns {void}
     */
    updateGridLayout() {
        const count = this.tileElements.size;

        if (count === 0) {
            this.container.style.display = 'none';
            this.container.classList.remove('video-focus-mode');
            return;
        }

        if (this.layoutMode !== 'grid') return;

        this.container.style.display = 'grid';

        if (count === 1) {
            this.container.style.gridTemplateColumns = '1fr';
            this.container.style.gridTemplateRows = '1fr';
        } else if (count === 2) {
            this.container.style.gridTemplateColumns = '1fr 1fr';
            this.container.style.gridTemplateRows = '1fr';
        } else if (count <= 4) {
            this.container.style.gridTemplateColumns = '1fr 1fr';
            this.container.style.gridTemplateRows = '1fr 1fr';
        } else if (count <= 6) {
            this.container.style.gridTemplateColumns = 'repeat(3, 1fr)';
            this.container.style.gridTemplateRows = 'repeat(2, 1fr)';
        } else {
            this.container.style.gridTemplateColumns = 'repeat(4, 1fr)';
            this.container.style.gridTemplateRows = 'auto';
        }
    }

    /**
     * Removes stream tile and cleans manager maps.
     * Media track lifecycle is owned by transport/media modules, not the UI manager.
     *
     * @param {string} streamId - Stream id to remove.
     * @returns {boolean}
     */
    removeStream(streamId) {
        const videoElement = this.videoElements.get(streamId);
        const tile = this.tileElements.get(streamId);
        if (!videoElement || !tile) return false;

        videoElement.removeEventListener('click', this.videoClickHandler);
        const contextHandler = this.videoContextMenuHandlers.get(streamId);
        if (contextHandler) {
            videoElement.removeEventListener('contextmenu', contextHandler);
            this.videoContextMenuHandlers.delete(streamId);
        }

        videoElement.srcObject = null;
        this.videoElements.delete(streamId);
        this.streams.delete(streamId);
        this.speakingStates.delete(streamId);
        this.renderSuspendedStates.delete(streamId);
        tile.style.removeProperty('--speaking-level');
        const removed = this.removeTile(streamId);
        if (this.tileElements.size === 0 && document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }
        this.emitLayoutChanged();
        return removed;
    }

    /**
     * Removes all registered streams from manager.
     *
     * @returns {void}
     */
    removeAllStreams() {
        this.layoutMode = 'grid';
        this.mainVideoId = null;

        const streamIds = Array.from(this.videoElements.keys());
        streamIds.forEach((id) => this.removeStream(id));
        this.streamAudioElements.clear();
        this.streamPlaybackStates.clear();
        this.emitLayoutChanged();
    }
}
