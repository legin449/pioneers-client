/**
 * Sidebar resize functionality
 * Allows resizing the channels panel by dragging its right edge
 */

const SIDEBAR_WIDTH_STORAGE_KEY = 'pioneers_sidebar_width';

/**
 * Initializes sidebar resize functionality
 * @returns {void}
 */
function initSidebarResize() {
    const channelsPanel = document.querySelector('.channels-panel');
    const sidebar = document.querySelector('.sidebar');
    
    if (!channelsPanel) {
        return;
    }

    let startX = 0;
    let startWidth = 0;
    let isResizing = false;
    const EDGE_SIZE = 6;
    const MIN_WIDTH = 200;
    const MAX_WIDTH = 400;

    /**
     * Loads stored sidebar width from localStorage
     * @returns {number|null}
     */
    const loadStoredWidth = () => {
        try {
            const rawValue = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
            const parsedValue = Number.parseFloat(rawValue || '');
            return Number.isFinite(parsedValue) ? parsedValue : null;
        } catch (_) {
            return null;
        }
    };

    /**
     * Persists sidebar width to localStorage
     * @param {number} width 
     */
    const persistWidth = (width) => {
        if (!Number.isFinite(width)) {
            return;
        }
        try {
            localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(Math.round(width)));
        } catch (_) {
            // Ignore persistence failures
        }
    };

    /**
     * Applies width to sidebar and updates CSS variable
     * @param {number} width 
     */
    const applyWidth = (width) => {
        const boundedWidth = Math.min(Math.max(width, MIN_WIDTH), MAX_WIDTH);
        channelsPanel.style.width = `${boundedWidth}px`;
        channelsPanel.style.minWidth = `${boundedWidth}px`;
        channelsPanel.style.maxWidth = `${boundedWidth}px`;
        
        // Update CSS variable for other components if needed
        document.documentElement.style.setProperty('--sidebar-width', `${boundedWidth}px`);
    };

    /**
     * Handles mouse move during resize
     * @param {MouseEvent} event 
     */
    const onMouseMove = (event) => {
        if (!isResizing) {
            return;
        }
        const deltaX = event.clientX - startX;
        const newWidth = startWidth + deltaX;
        applyWidth(newWidth);
    };

    /**
     * Handles mouse up after resize
     */
    const onMouseUp = () => {
        if (!isResizing) {
            return;
        }
        
        isResizing = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        
        // Remove resize handle visibility
        channelsPanel.classList.remove('resizing');
        
        persistWidth(channelsPanel.getBoundingClientRect().width);
    };

    /**
     * Shows resize cursor when near the edge
     * @param {MouseEvent} event 
     */
    const onMouseOver = (event) => {
        if (isResizing) {
            return;
        }
        
        const rect = channelsPanel.getBoundingClientRect();
        const nearRight = rect.right - event.clientX <= EDGE_SIZE;
        
        if (nearRight) {
            channelsPanel.style.cursor = 'ew-resize';
        } else {
            channelsPanel.style.cursor = '';
        }
    };

    /**
     * Starts resize on mousedown near the edge
     * @param {MouseEvent} event 
     */
    const onMouseDown = (event) => {
        const rect = channelsPanel.getBoundingClientRect();
        const nearRight = rect.right - event.clientX <= EDGE_SIZE;
        
        if (!nearRight) {
            return;
        }
        
        isResizing = true;
        startX = event.clientX;
        startWidth = rect.width;
        
        document.body.style.cursor = 'ew-resize';
        document.body.style.userSelect = 'none';
        channelsPanel.classList.add('resizing');
        
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        
        event.preventDefault();
    };

    // Attach event listeners
    channelsPanel.addEventListener('mousemove', onMouseOver);
    channelsPanel.addEventListener('mousedown', onMouseDown);

    // Load stored width on init
    const storedWidth = loadStoredWidth();
    if (storedWidth !== null) {
        applyWidth(storedWidth);
    }

    // Double-click to reset to default width
    channelsPanel.addEventListener('dblclick', (event) => {
        const rect = channelsPanel.getBoundingClientRect();
        const nearRight = rect.right - event.clientX <= EDGE_SIZE * 2;
        
        if (nearRight) {
            localStorage.removeItem(SIDEBAR_WIDTH_STORAGE_KEY);
            channelsPanel.style.width = '';
            channelsPanel.style.minWidth = '';
            channelsPanel.style.maxWidth = '';
            document.documentElement.style.removeProperty('--sidebar-width');
        }
    });
}

export { initSidebarResize };