/**
 * Enables mouse-based resize for the video panel container by dragging its bottom edge.
 *
 * @returns {void}
 */
function initVideoPanelResize() {
    if (!videoPanelContainer) {
        return;
    }

    let startY = 0;
    let startHeight = 0;
    let isResizing = false;
    let savedHeightBeforeFullscreen = null;
    const EDGE_SIZE = 8;

    const onMouseMove = (event) => {
        if (!isResizing) {
            return;
        }
        const deltaY = event.clientY - startY;
        const nextHeight = startHeight + deltaY;
        if (nextHeight > 0) {
            videoPanelContainer.style.height = `${nextHeight}px`;
        }
    };

    const onMouseUp = () => {
        isResizing = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    };

    const onFullscreenChange = () => {
        if (document.fullscreenElement) {
            savedHeightBeforeFullscreen = videoPanelContainer.style.height;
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
        savedHeightBeforeFullscreen = null;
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
}

initVideoPanelResize();
