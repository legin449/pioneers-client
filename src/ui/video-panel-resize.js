import {videoPanelContainer, contentContainer} from './dom-elements.js';
import { t } from './i18n.js';

const VIDEO_PANEL_HEIGHT_STORAGE_KEY = 'pioneers_video_panel_height';
/**
 * Enables mouse-based resize for the video panel container by dragging its bottom edge.
 *
 * @returns {void}
 */
function initVideoPanelResize() {
    if (!videoPanelContainer) {
        return;
    }

    const contentRoot = contentContainer || document.querySelector('.content');
    const chatHeader = document.querySelector('.chat-header');
    const chatMessages = document.getElementById('chat-messages');
    const chatInput = document.querySelector('.chat-input');

    let startY = 0;
    let startHeight = 0;
    let isResizing = false;
    let savedHeightBeforeFullscreen = null;
    let savedVideoPanelRowBeforeFullscreen = null;
    let cachedChatMessagesMinHeight = null;
    const EDGE_SIZE = 8;
    const MIN_VIDEO_PANEL_HEIGHT = 120;
    const CHAT_MESSAGES_MIN_HEIGHT_FALLBACK = 92;

    const toNumber = (value) => Number.parseFloat(value) || 0;
    const loadStoredVideoPanelHeight = () => {
        try {
            const rawValue = localStorage.getItem(VIDEO_PANEL_HEIGHT_STORAGE_KEY);
            const parsedValue = Number.parseFloat(rawValue || '');
            return Number.isFinite(parsedValue) ? parsedValue : null;
        } catch (_) {
            return null;
        }
    };
    const persistVideoPanelHeight = (height) => {
        if (!Number.isFinite(height)) {
            return;
        }

        try {
            localStorage.setItem(
                VIDEO_PANEL_HEIGHT_STORAGE_KEY,
                String(Math.round(height))
            );
        } catch (_) {
            // Ignore persistence failures and keep resize behavior functional.
        }
    };

    const getChatMessagesMinHeight = () => {
        if (cachedChatMessagesMinHeight !== null) {
            return cachedChatMessagesMinHeight;
        }

        if (!chatMessages) {
            cachedChatMessagesMinHeight = CHAT_MESSAGES_MIN_HEIGHT_FALLBACK;
            return cachedChatMessagesMinHeight;
        }

        const probeMessage = document.createElement('div');
        probeMessage.className = 'chat-message incoming';

        const probeMeta = document.createElement('div');
        probeMeta.className = 'chat-message-meta';
        probeMeta.textContent = `${t('common.user')} • 00:00`;

        const probeText = document.createElement('div');
        probeText.className = 'chat-message-text';
        probeText.textContent = t('common.message');

        probeMessage.appendChild(probeMeta);
        probeMessage.appendChild(probeText);
        probeMessage.style.visibility = 'hidden';
        probeMessage.style.pointerEvents = 'none';

        chatMessages.appendChild(probeMessage);
        const chatMessagesStyles = window.getComputedStyle(chatMessages);
        const probeStyles = window.getComputedStyle(probeMessage);
        const probeHeight =
            probeMessage.getBoundingClientRect().height +
            toNumber(probeStyles.marginBottom);

        cachedChatMessagesMinHeight = Math.ceil(
            toNumber(chatMessagesStyles.paddingTop) +
            toNumber(chatMessagesStyles.paddingBottom) +
            probeHeight
        );
        chatMessages.removeChild(probeMessage);

        return cachedChatMessagesMinHeight;
    };

    const getVideoPanelMaxHeight = () => {
        if (!contentRoot || contentRoot.classList.contains('chat-only')) {
            return Number.POSITIVE_INFINITY;
        }

        const contentHeight = contentRoot.getBoundingClientRect().height;
        const headerHeight = chatHeader ? chatHeader.getBoundingClientRect().height : 0;
        const inputHeight = chatInput ? chatInput.getBoundingClientRect().height : 0;
        const minChatMessagesHeight = getChatMessagesMinHeight();

        return Math.max(
            MIN_VIDEO_PANEL_HEIGHT,
            contentHeight - headerHeight - inputHeight - minChatMessagesHeight
        );
    };

    const syncLayoutFromVideoHeight = (nextHeight) => {
        videoPanelContainer.style.height = `${nextHeight}px`;
        if (contentRoot) {
            contentRoot.style.setProperty('--video-panel-row', `${nextHeight}px`);
            contentRoot.style.setProperty(
                '--chat-messages-min-height',
                `${getChatMessagesMinHeight()}px`
            );
        }
    };

    const enforceVideoHeightBounds = () => {
        if (!contentRoot || contentRoot.classList.contains('chat-only')) {
            return;
        }
        const maxHeight = getVideoPanelMaxHeight();
        const currentHeight = videoPanelContainer.getBoundingClientRect().height;
        const boundedHeight = Math.min(Math.max(currentHeight, MIN_VIDEO_PANEL_HEIGHT), maxHeight);
        syncLayoutFromVideoHeight(boundedHeight);
    };

    const onMouseMove = (event) => {
        if (!isResizing) {
            return;
        }
        const deltaY = event.clientY - startY;
        const nextHeight = startHeight + deltaY;
        const maxHeight = getVideoPanelMaxHeight();
        const boundedHeight = Math.min(
            Math.max(nextHeight, MIN_VIDEO_PANEL_HEIGHT),
            maxHeight
        );
        syncLayoutFromVideoHeight(boundedHeight);
    };

    const onMouseUp = () => {
        const shouldPersist = isResizing;
        isResizing = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';

        if (!shouldPersist || document.fullscreenElement) {
            return;
        }

        persistVideoPanelHeight(videoPanelContainer.getBoundingClientRect().height);
    };

    const onFullscreenChange = () => {
        if (document.fullscreenElement) {
            savedHeightBeforeFullscreen = videoPanelContainer.style.height;
            savedVideoPanelRowBeforeFullscreen = contentRoot
                ? contentRoot.style.getPropertyValue('--video-panel-row')
                : null;
            onMouseUp();
            videoPanelContainer.style.cursor = '';
            videoPanelContainer.style.height = '100%';
            return;
        }

        if (savedHeightBeforeFullscreen === null || savedHeightBeforeFullscreen === '') {
            videoPanelContainer.style.removeProperty('height');
        } else {
            videoPanelContainer.style.height = savedHeightBeforeFullscreen;
        }

        if (contentRoot) {
            if (
                savedVideoPanelRowBeforeFullscreen === null ||
                savedVideoPanelRowBeforeFullscreen.trim() === ''
            ) {
                contentRoot.style.removeProperty('--video-panel-row');
            } else {
                contentRoot.style.setProperty(
                    '--video-panel-row',
                    savedVideoPanelRowBeforeFullscreen
                );
            }
        }

        savedHeightBeforeFullscreen = null;
        savedVideoPanelRowBeforeFullscreen = null;
        enforceVideoHeightBounds();
    };

    videoPanelContainer.addEventListener('mousemove', (event) => {
        if (document.fullscreenElement) {
            videoPanelContainer.style.cursor = '';
            return;
        }

        const rect = videoPanelContainer.getBoundingClientRect();
        const nearBottom = rect.bottom - event.clientY <= EDGE_SIZE;
        videoPanelContainer.style.cursor = nearBottom ? 'ns-resize' : '';
    });

    videoPanelContainer.addEventListener('mousedown', (event) => {
        if (document.fullscreenElement) {
            return;
        }

        const rect = videoPanelContainer.getBoundingClientRect();
        const nearBottom = rect.bottom - event.clientY <= EDGE_SIZE;
        if (!nearBottom) {
            return;
        }
        isResizing = true;
        startY = event.clientY;
        startHeight = rect.height;
        document.body.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        event.preventDefault();
    });

    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('resize', enforceVideoHeightBounds);
    const storedVideoPanelHeight = loadStoredVideoPanelHeight();
    if (storedVideoPanelHeight !== null) {
        const maxHeight = getVideoPanelMaxHeight();
        const boundedHeight = Math.min(
            Math.max(storedVideoPanelHeight, MIN_VIDEO_PANEL_HEIGHT),
            maxHeight
        );
        syncLayoutFromVideoHeight(boundedHeight);
    } else {
        enforceVideoHeightBounds();
    }
}

initVideoPanelResize();
