/**
 * Manages video stream tiles and layout modes in the call panel.
 */
class VideoStreamManager {
    /**
     * @param {string} containerId - DOM id of video container element.
     */
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.streams = new Map();
        this.videoElements = new Map();
        this.tileElements = new Map();
        this.layoutMode = 'grid';
        this.mainVideoId = null;
        this.volumeContextMenu = null;
        this.videoContextMenuHandlers = new Map();

        this.videoClickHandler = this.handleVideoClick.bind(this);
        this.resizeHandler = this.handleResize.bind(this);
        this.fullscreenChangeHandler = this.handleDocumentFullscreenChange.bind(this);
        this.documentPointerDownHandler = this.handleDocumentPointerDown.bind(this);
        this.documentKeyDownHandler = this.handleDocumentKeyDown.bind(this);

        window.addEventListener('resize', this.resizeHandler);
        document.addEventListener('fullscreenchange', this.fullscreenChangeHandler);
        document.addEventListener('pointerdown', this.documentPointerDownHandler);
        document.addEventListener('keydown', this.documentKeyDownHandler);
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
        document.removeEventListener('keydown', this.documentKeyDownHandler);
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
            console.warn(`Stream with id ${streamId} already exists.`);
            return null;
        }

        const tile = document.createElement('div');
        tile.className = 'video-tile';
        tile.dataset.streamId = streamId;

        const videoElement = document.createElement('video');
        videoElement.id = `stream-${streamId}`;
        videoElement.className = 'resizable-container';
        videoElement.autoplay = true;
        videoElement.playsInline = true;

        if (options.muted) videoElement.muted = true;
        if (options.controls) videoElement.controls = true;
        if (typeof quickMuteSnapshot !== 'undefined' && quickMuteSnapshot) {
            if (typeof registerQuickMuteVideoState === 'function') {
                registerQuickMuteVideoState(streamId, videoElement);
            }
            videoElement.muted = true;
        }

        videoElement.srcObject = stream;
        videoElement.addEventListener('click', this.videoClickHandler);
        const contextHandler = this.handleVideoContextMenu.bind(this);
        videoElement.addEventListener('contextmenu', contextHandler);
        this.videoContextMenuHandlers.set(streamId, contextHandler);

        const fullscreenButton = document.createElement('button');
        fullscreenButton.type = 'button';
        fullscreenButton.className = 'video-fs-btn';
        fullscreenButton.title = 'Fullscreen';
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

        videoElement.play().catch((error) => {
            console.warn('Autoplay failed:', error);
        });

        if (this.layoutMode === 'fullscreen') {
            this.enterFullscreenMode(this.mainVideoId || streamId);
        } else if (this.layoutMode === 'pip') {
            this.enterPipMode(this.mainVideoId || streamId);
        } else {
            this.container.appendChild(tile);
            this.updateGridLayout();
        }

        this.syncFullscreenButtonsVisibility();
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
        this.openVolumeMenu(videoElement, event.clientX, event.clientY);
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

        const menu = document.createElement('div');
        menu.className = 'video-volume-menu';

        const title = document.createElement('div');
        title.className = 'video-volume-title';
        title.textContent = 'Volume';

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
            const volumePercent = Math.round((videoElement.volume ?? 1) * 100);
            slider.value = String(volumePercent);
            valueLabel.textContent = `${volumePercent}%`;
            muteButton.textContent = videoElement.muted ? 'Unmute' : 'Mute';
        };

        muteButton.addEventListener('click', (event) => {
            event.stopPropagation();
            videoElement.muted = !videoElement.muted;
            syncUi();
        });

        slider.addEventListener('input', (event) => {
            event.stopPropagation();
            const value = Number(slider.value) / 100;
            videoElement.volume = value;
            videoElement.muted = value === 0;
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
            return true;
        }

        if (this.layoutMode === 'fullscreen' && this.mainVideoId) {
            this.enterFullscreenMode(this.mainVideoId);
        } else if (this.layoutMode === 'pip' && this.mainVideoId) {
            this.enterPipMode(this.mainVideoId);
        } else {
            this.updateGridLayout();
        }

        return true;
    }

    /**
     * Requests browser fullscreen and switches manager to fullscreen layout.
     *
     * @param {string} streamId - Stream id to focus.
     * @returns {Promise<void>}
     */
    async openFullscreen(streamId) {
        if (!this.tileElements.has(streamId)) return;

        this.mainVideoId = streamId;

        if (document.fullscreenElement) {
            this.enterFullscreenMode(streamId);
            return;
        }

        try {
            await document.documentElement.requestFullscreen();
            this.enterFullscreenMode(streamId);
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

        if (this.layoutMode === 'fullscreen' && this.mainVideoId) {
            this.enterFullscreenMode(this.mainVideoId);
        }
    }

    /**
     * Keeps internal layout mode in sync with document fullscreen state.
     *
     * @returns {void}
     */
    handleDocumentFullscreenChange() {
        this.syncFullscreenButtonsVisibility();

        if (!document.fullscreenElement && this.layoutMode === 'fullscreen') {
            this.exitFullscreenMode();
            return;
        }

        if (document.fullscreenElement && this.layoutMode !== 'fullscreen' && this.mainVideoId) {
            this.enterFullscreenMode(this.mainVideoId);
        }
    }

    /**
     * Hides fullscreen buttons while document is already in fullscreen mode.
     *
     * @returns {void}
     */
    syncFullscreenButtonsVisibility() {
        const isDocumentFullscreen = Boolean(document.fullscreenElement);

        this.tileElements.forEach((tile) => {
            const fullscreenButton = tile.querySelector('.video-fs-btn');
            if (fullscreenButton) {
                fullscreenButton.hidden = isDocumentFullscreen;
            }
        });
    }

    /**
     * Handles click on stream video and toggles focus/fullscreen modes.
     *
     * @param {MouseEvent} event - Click event.
     * @returns {void}
     */
    handleVideoClick(event) {
        const videoElement = event.currentTarget;
        const streamId = videoElement.id.replace('stream-', '');

        if (this.layoutMode === 'fullscreen') {
            if (streamId === this.mainVideoId) {
                if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {
                        this.exitFullscreenMode();
                    });
                } else {
                    this.exitFullscreenMode();
                }
            } else {
                this.enterFullscreenMode(streamId);
            }
            return;
        }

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
        this.renderFocusLayout(mainStreamId, false);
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
     * Switches layout to fullscreen focus mode.
     *
     * @param {string|null} [mainStreamId=null] - Stream id to focus.
     * @returns {void}
     */
    enterFullscreenMode(mainStreamId = null) {
        if (this.tileElements.size === 0) return;

        const targetId = mainStreamId || this.mainVideoId || Array.from(this.tileElements.keys())[0];
        if (!this.tileElements.has(targetId)) {
            console.warn(`Stream ${targetId} not found`);
            return;
        }

        this.layoutMode = 'fullscreen';
        this.mainVideoId = targetId;
        this.renderFocusLayout(targetId, true);
    }

    /**
     * Exits fullscreen focus mode back to grid.
     *
     * @returns {void}
     */
    exitFullscreenMode() {
        if (this.layoutMode !== 'fullscreen') return;

        this.layoutMode = 'grid';
        this.mainVideoId = null;
        this.restoreGridLayout();
    }

    /**
     * Renders focus layout with one main tile and optional thumbnails row.
     *
     * @param {string} mainStreamId - Stream id for main tile.
     * @param {boolean} isFullscreen - Whether fullscreen mode is active.
     * @returns {void}
     */
    renderFocusLayout(mainStreamId, isFullscreen) {
        this.clearContainer();
        this.container.classList.add('video-focus-mode');
        this.container.classList.toggle('video-container-fullscreen', isFullscreen);

        const mainContainer = document.createElement('div');
        mainContainer.className = 'main-video-container';

        const thumbnailsContainer = document.createElement('div');
        thumbnailsContainer.className = `thumbnails-container ${isFullscreen ? 'fullscreen-thumbnails-dock' : ''}`.trim();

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
                if (this.layoutMode === 'fullscreen') {
                    this.enterFullscreenMode(streamId);
                } else {
                    this.enterPipMode(streamId);
                }
            };

            thumbnailsRow.appendChild(tile);
        });

        if (isFullscreen) {
            const exitButton = document.createElement('button');
            exitButton.type = 'button';
            exitButton.className = 'fullscreen-exit-btn';
            exitButton.textContent = 'Выход из fullscreen';
            exitButton.addEventListener('click', async (event) => {
                event.stopPropagation();
                if (document.fullscreenElement) {
                    await document.exitFullscreen();
                } else {
                    this.exitFullscreenMode();
                }
            });
            mainContainer.appendChild(exitButton);
        }

        this.container.appendChild(mainContainer);

        if (thumbnailsRow.childElementCount > 0) {
            thumbnailsContainer.appendChild(thumbnailsRow);
            this.container.appendChild(thumbnailsContainer);
        }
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
        this.container.classList.remove('video-container-fullscreen');

        this.tileElements.forEach((tile) => {
            this.resetTileStyles(tile);
            this.container.appendChild(tile);
        });

        this.updateGridLayout();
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
            this.container.classList.remove('video-container-fullscreen');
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
     * Removes stream tile, stops stream tracks and cleans manager maps.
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

        const stream = this.streams.get(streamId);
        if (stream) {
            stream.getTracks().forEach((track) => track.stop());
        }

        videoElement.srcObject = null;
        this.videoElements.delete(streamId);
        this.streams.delete(streamId);
        const removed = this.removeTile(streamId);
        if (this.tileElements.size === 0 && document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }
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
    }
}
