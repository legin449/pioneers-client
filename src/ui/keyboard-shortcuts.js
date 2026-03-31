/**
 * Keyboard shortcuts system for quick access to common actions
 */

import { t } from './i18n.js';
import { toast } from './toast-notifications.js';

// State
let shortcutsEnabled = true;
const registeredShortcuts = new Map();

/**
 * Default keyboard shortcuts
 */
const DEFAULT_SHORTCUTS = {
    // Focus chat input
    'focus-chat': {
        key: 'Enter',
        ctrl: false,
        alt: false,
        shift: false,
        description: 'Focus chat input',
        action: () => {
            const chatInput = document.getElementById('chat-input');
            if (chatInput && !chatInput.disabled) {
                chatInput.focus();
            }
        }
    },
    // Toggle microphone
    'toggle-mic': {
        key: 'm',
        ctrl: false,
        alt: false,
        shift: false,
        description: 'Toggle microphone',
        action: () => {
            const micButton = document.getElementById('mic');
            if (micButton && !micButton.disabled) {
                micButton.click();
            }
        }
    },
    // Toggle camera
    'toggle-camera': {
        key: 'v',
        ctrl: false,
        alt: false,
        shift: false,
        description: 'Toggle camera',
        action: () => {
            const cameraButton = document.getElementById('camera');
            if (cameraButton && !cameraButton.disabled) {
                cameraButton.click();
            }
        }
    },
    // End call
    'end-call': {
        key: 'Escape',
        ctrl: false,
        alt: false,
        shift: false,
        description: 'End call / Close modal',
        allowInInput: true,
        action: () => {
            // First check for modals to close
            const modals = document.querySelectorAll('.app-version-modal:not(.hidden), .media-viewer.open, .soundpad-panel:not(.hidden)');
            if (modals.length > 0) {
                modals.forEach(modal => {
                    if (modal.classList.contains('media-viewer')) {
                        modal.classList.remove('open');
                    } else if (modal.classList.contains('soundpad-panel')) {
                        modal.classList.add('hidden');
                    } else {
                        modal.classList.add('hidden');
                    }
                });
                return;
            }
            
            // Then try to end call
            const endCallButton = document.getElementById('endCall');
            if (endCallButton && !endCallButton.disabled) {
                endCallButton.click();
            }
        }
    },
    // Toggle screen share
    'toggle-screen': {
        key: 's',
        ctrl: false,
        alt: false,
        shift: false,
        description: 'Toggle screen share',
        action: () => {
            const streamButton = document.getElementById('streamButton');
            if (streamButton && !streamButton.disabled) {
                streamButton.click();
            }
        }
    },
    // Search users
    'search-users': {
        key: 'k',
        ctrl: true,
        alt: false,
        shift: false,
        description: 'Search users',
        action: () => {
            const userSearch = document.getElementById('user-search');
            if (userSearch) {
                userSearch.focus();
            }
        }
    },
    // Show shortcuts help
    'show-help': {
        key: '?',
        ctrl: false,
        alt: false,
        shift: true,
        description: 'Show keyboard shortcuts',
        action: showShortcutsHelp
    }
};

/**
 * Shows a modal with all available keyboard shortcuts
 */
function showShortcutsHelp() {
    // Remove existing help modal if any
    const existing = document.getElementById('shortcuts-help-modal');
    if (existing) {
        existing.remove();
        return;
    }
    
    const modal = document.createElement('div');
    modal.id = 'shortcuts-help-modal';
    modal.className = 'app-version-modal';
    modal.innerHTML = `
        <div class="app-version-panel" style="max-width: 400px;">
            <button class="app-version-close" type="button">×</button>
            <h3 style="margin-bottom: 16px;">Keyboard Shortcuts</h3>
            <div class="shortcuts-list" style="display: flex; flex-direction: column; gap: 8px;">
                ${Array.from(registeredShortcuts.entries()).map(([id, shortcut]) => {
                    const keyParts = [];
                    if (shortcut.ctrl) keyParts.push('Ctrl');
                    if (shortcut.alt) keyParts.push('Alt');
                    if (shortcut.shift) keyParts.push('Shift');
                    keyParts.push(shortcut.key.toUpperCase());
                    
                    return `
                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.1);">
                            <span style="color: #b9bbbe; font-size: 0.85rem;">${shortcut.description}</span>
                            <div style="display: flex; gap: 4px;">
                                ${keyParts.map(part => `<kbd style="background: #1e2124; padding: 4px 8px; border-radius: 4px; font-size: 0.75rem; font-family: monospace;">${part}</kbd>`).join('<span style="color: #555;">+</span>')}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
    
    // Close on backdrop click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    // Close on close button click
    const closeBtn = modal.querySelector('.app-version-close');
    closeBtn.addEventListener('click', () => modal.remove());
    
    // Close on Escape
    const handleEscape = (e) => {
        if (e.key === 'Escape') {
            modal.remove();
            document.removeEventListener('keydown', handleEscape);
        }
    };
    document.addEventListener('keydown', handleEscape);
    
    document.body.appendChild(modal);
}

/**
 * Checks if an element is an input field
 * @param {HTMLElement} element 
 * @returns {boolean}
 */
function isInputElement(element) {
    if (!element) return false;
    const tagName = element.tagName.toLowerCase();
    return tagName === 'input' || tagName === 'textarea' || element.isContentEditable;
}

/**
 * Handles keyboard events
 * @param {KeyboardEvent} event 
 */
function handleKeyDown(event) {
    if (!shortcutsEnabled) return;
    
    const target = event.target;
    const isInInput = isInputElement(target);
    
    // Check all registered shortcuts
    for (const [id, shortcut] of registeredShortcuts) {
        // Skip if in input and shortcut doesn't allow it
        if (isInInput && !shortcut.allowInInput) {
            continue;
        }
        
        // Check if key matches (case-insensitive)
        const keyMatch = event.key.toLowerCase() === shortcut.key.toLowerCase() ||
                        event.code.toLowerCase() === `key${shortcut.key.toLowerCase()}`;
        
        if (!keyMatch) continue;
        
        // Check modifiers
        const ctrlMatch = shortcut.ctrl === (event.ctrlKey || event.metaKey);
        const altMatch = shortcut.alt === event.altKey;
        const shiftMatch = shortcut.shift === event.shiftKey;
        
        if (keyMatch && ctrlMatch && altMatch && shiftMatch) {
            event.preventDefault();
            try {
                shortcut.action();
            } catch (error) {
                console.error(`Error executing shortcut "${id}":`, error);
            }
            return;
        }
    }
}

/**
 * Registers a new keyboard shortcut
 * @param {string} id - Unique identifier for the shortcut
 * @param {Object} config - Shortcut configuration
 */
export function registerShortcut(id, config) {
    if (registeredShortcuts.has(id)) {
        console.warn(`Shortcut "${id}" already registered. Overwriting.`);
    }
    
    registeredShortcuts.set(id, {
        ...DEFAULT_SHORTCUTS[id],
        ...config
    });
}

/**
 * Unregisters a keyboard shortcut
 * @param {string} id 
 */
export function unregisterShortcut(id) {
    registeredShortcuts.delete(id);
}

/**
 * Enables or disables keyboard shortcuts
 * @param {boolean} enabled 
 */
export function setShortcutsEnabled(enabled) {
    shortcutsEnabled = enabled;
}

/**
 * Initializes the keyboard shortcuts system
 */
export function initKeyboardShortcuts() {
    // Register default shortcuts
    for (const [id, config] of Object.entries(DEFAULT_SHORTCUTS)) {
        registerShortcut(id, config);
    }
    
    // Add global listener
    document.addEventListener('keydown', handleKeyDown);
    
    logger('Keyboard shortcuts initialized');
}

// Simple logger that checks for window.logger
function logger(message) {
    if (typeof window.logger === 'function') {
        window.logger({ scope: 'keyboard-shortcuts', message });
    }
}

// Expose globally
window.registerShortcut = registerShortcut;
window.unregisterShortcut = unregisterShortcut;

export default {
    registerShortcut,
    unregisterShortcut,
    setShortcutsEnabled,
    initKeyboardShortcuts
};