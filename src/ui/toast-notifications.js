/**
 * Toast notification system for user feedback
 * Provides non-intrusive notifications for various app events
 */

let toastContainer = null;
const TOAST_DURATION_MS = 3000;
const TOAST_ANIMATION_MS = 300;

/**
 * Toast types with corresponding styles
 */
const TOAST_TYPES = {
    success: {
        icon: '✓',
        className: 'toast-success'
    },
    error: {
        icon: '✗',
        className: 'toast-error'
    },
    info: {
        icon: 'ℹ',
        className: 'toast-info'
    },
    warning: {
        icon: '⚠',
        className: 'toast-warning'
    }
};

/**
 * Ensures the toast container exists in the DOM
 * @returns {HTMLElement}
 */
function ensureToastContainer() {
    if (toastContainer && document.body.contains(toastContainer)) {
        return toastContainer;
    }

    toastContainer = document.createElement('div');
    toastContainer.id = 'toast-container';
    toastContainer.className = 'toast-container';
    document.body.appendChild(toastContainer);
    
    return toastContainer;
}

/**
 * Shows a toast notification
 * @param {string} message - The message to display
 * @param {string} type - Toast type: 'success', 'error', 'info', 'warning'
 * @param {number} [duration] - Duration in ms (default: 3000)
 * @returns {HTMLElement} The toast element
 */
export function showToast(message, type = 'info', duration = TOAST_DURATION_MS) {
    const container = ensureToastContainer();
    const typeConfig = TOAST_TYPES[type] || TOAST_TYPES.info;

    const toast = document.createElement('div');
    toast.className = `toast ${typeConfig.className}`;
    
    const icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.textContent = typeConfig.icon;
    
    const text = document.createElement('span');
    text.className = 'toast-message';
    text.textContent = message;
    
    const closeBtn = document.createElement('button');
    closeBtn.className = 'toast-close';
    closeBtn.innerHTML = '×';
    closeBtn.onclick = () => removeToast(toast);
    
    toast.appendChild(icon);
    toast.appendChild(text);
    toast.appendChild(closeBtn);
    
    container.appendChild(toast);
    
    // Trigger animation
    requestAnimationFrame(() => {
        toast.classList.add('toast-visible');
    });
    
    // Auto-remove after duration
    if (duration > 0) {
        setTimeout(() => removeToast(toast), duration);
    }
    
    return toast;
}

/**
 * Removes a toast with animation
 * @param {HTMLElement} toast 
 */
function removeToast(toast) {
    if (!toast || !toast.parentNode) return;
    
    toast.classList.remove('toast-visible');
    toast.classList.add('toast-hiding');
    
    setTimeout(() => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    }, TOAST_ANIMATION_MS);
}

/**
 * Convenience methods for different toast types
 */
export const toast = {
    success: (message, duration) => showToast(message, 'success', duration),
    error: (message, duration) => showToast(message, 'error', duration),
    info: (message, duration) => showToast(message, 'info', duration),
    warning: (message, duration) => showToast(message, 'warning', duration)
};

// Expose globally for easy access
window.showToast = showToast;
window.toast = toast;

export default toast;