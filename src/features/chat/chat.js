import {t} from '../../ui/i18n.js';

// Lazy import to avoid circular dependency
let renderUsersListFn = null;
async function getRenderUsersList() {
    if (!renderUsersListFn) {
        const module = await import('../presence/usersPanel.js');
        renderUsersListFn = module.renderUsersList;
    }
    return renderUsersListFn;
}

function renderUsersList() {
    getRenderUsersList().then(fn => fn()).catch(() => {});
}
import { requestChatHistory, sendChatMessage, uploadFile, getFileUrl, editMessage, deleteMessage, requestUnreadMessages } from '../presence/signal-transport.js';
import { getCaller } from '../auth/auth-state.js';

const chatTitle = document.getElementById('chat-title');
const chatStatus = document.getElementById('chat-status');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');
const chatAttach = document.getElementById('chat-attach');

const chatStore = new Map();
const chatMeta = new Map();
let activeChatUser = null;
let isLoadingHistory = false;
const unreadCounts = new Map();
const lastInteraction = new Map();

let editingMessageId = null;
let messageContextMenu = null;
let videoRecordBtn = null;
let voiceRecordBtn = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordingType = null;
let recordingStream = null;
let recordingTimer = null;
let recordingSeconds = 0;

/**
 * Simple markdown parser.
 *
 * @param {string} text - Text with markdown.
 * @returns {string} HTML string.
 */
function parseMarkdown(text) {
    if (!text) return '';
    
    let html = text;
    
    // Escape HTML first
    html = html.replace(/&/g, '&amp;');
    html = html.replace(/</g, '&lt;');
    html = html.replace(/>/g, '&gt;');
    
    // Code blocks: ```code``` - store raw code in data attribute
    html = html.replace(/```([\s\S]*?)```/g, function(match, code) {
        // Create unique ID for this code block
        const id = 'code-' + Math.random().toString(36).substr(2, 9);
        // Store raw code (already HTML-escaped) in a way that preserves newlines
        const rawCode = code.trim();
        return '<pre class="code-pre" data-raw="' + encodeURIComponent(rawCode) + '"><code>' + rawCode + '</code></pre>';
    });
    
    // Inline code: `text`
    html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    
    // Bold: **text**
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // Italic: *text*
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    
    // Strikethrough: ~~text~~
    html = html.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    
    // Links: [text](url)
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    
    // Newlines
    html = html.replace(/\n/g, '<br>');
    
    return html;
}

/**
 * Formats timestamp to HH:mm string for chat message metadata.
 *
 * @param {number|string|Date} timestamp - Input timestamp.
 * @returns {string}
 */
function formatTime(timestamp) {
    const date = new Date(timestamp);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}

/**
 * Formats file size to human readable string.
 *
 * @param {number} bytes - File size in bytes.
 * @returns {string}
 */
function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
}

/**
 * Checks if a mime type is an image.
 *
 * @param {string} mimeType - The mime type.
 * @returns {boolean}
 */
function isImageType(mimeType) {
    return mimeType && mimeType.startsWith('image/');
}

/**
 * Checks if a mime type is a video.
 *
 * @param {string} mimeType - The mime type.
 * @returns {boolean}
 */
function isVideoType(mimeType) {
    return mimeType && mimeType.startsWith('video/');
}

/**
 * Checks if a mime type is audio.
 *
 * @param {string} mimeType - The mime type.
 * @returns {boolean}
 */
function isAudioType(mimeType) {
    return mimeType && mimeType.startsWith('audio/');
}

/**
 * Renders a file attachment in a message.
 *
 * @param {Object} file - File data.
 * @returns {HTMLElement}
 */
function renderFileAttachment(file) {
    const container = document.createElement('div');
    container.className = 'chat-message-file';

    if (isImageType(file.mimeType)) {
        const img = document.createElement('img');
        img.className = 'chat-message-image';
        img.src = getFileUrl(file.filename);
        img.alt = file.originalName;
        img.loading = 'lazy';
       img.addEventListener('contextmenu', (e) => showImageContextMenu(e, file));
       img.addEventListener('click', () => showImageOverlay(img.src, file.originalName));
       container.appendChild(img);
    } else if (file.mimeType === 'video/webm' || file.originalName.endsWith('.webm')) {
        // Video circle (like Telegram)
        const videoContainer = document.createElement('div');
        videoContainer.className = 'video-circle-container';
        
        const video = document.createElement('video');
        video.className = 'video-circle';
        video.src = getFileUrl(file.filename);
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        
        // Auto-play on hover
        videoContainer.addEventListener('mouseenter', () => {
            video.play().catch(() => {});
        });
        videoContainer.addEventListener('mouseleave', () => {
            video.pause();
            video.currentTime = 0;
        });
        
        // Click to expand
        videoContainer.addEventListener('click', () => {
            if (video.classList.contains('video-circle-playing')) {
                video.classList.remove('video-circle-playing');
                video.pause();
            } else {
                video.classList.add('video-circle-playing');
                video.muted = false;
                video.play().catch(() => {});
            }
        });
        
        const overlay = document.createElement('div');
        overlay.className = 'video-circle-overlay';
        overlay.innerHTML = '<svg class="video-circle-play-icon" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
        
        videoContainer.appendChild(video);
        videoContainer.appendChild(overlay);
        container.appendChild(videoContainer);
    } else if (isVideoType(file.mimeType)) {
       const video = document.createElement('video');
       video.className = 'chat-message-video';
       video.src = getFileUrl(file.filename);
       video.controls = true;
       container.appendChild(video);
       video.addEventListener('click', () => showVideoOverlay(video.src, file.originalName));
   } else if (file.mimeType === 'audio/webm' || file.mimeType === 'audio/ogg' || file.originalName.endsWith('.webm') || file.originalName.endsWith('.ogg')) {
        // Voice message
        const voiceContainer = document.createElement('div');
        voiceContainer.className = 'voice-message';
        
        const playBtn = document.createElement('button');
        playBtn.className = 'voice-play-btn';
        playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
        
        const waveform = document.createElement('div');
        waveform.className = 'voice-waveform';
        // Generate fake waveform
        for (let i = 0; i < 20; i++) {
            const bar = document.createElement('div');
            bar.className = 'voice-waveform-bar';
            bar.style.height = `${4 + Math.random() * 12}px`;
            bar.style.animationDelay = `${i * 0.05}s`;
            waveform.appendChild(bar);
        }
        
        const audio = document.createElement('audio');
        audio.src = getFileUrl(file.filename);
        audio.style.display = 'none';
        
        const duration = document.createElement('span');
        duration.className = 'voice-duration';
        duration.textContent = '0:00';
        
        audio.addEventListener('loadedmetadata', () => {
            const mins = Math.floor(audio.duration / 60);
            const secs = Math.floor(audio.duration % 60);
            duration.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
        });
        
        audio.addEventListener('timeupdate', () => {
            const mins = Math.floor(audio.currentTime / 60);
            const secs = Math.floor(audio.currentTime % 60);
            duration.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
        });
        
        playBtn.addEventListener('click', () => {
            if (audio.paused) {
                audio.play().catch(() => {});
                playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>';
            } else {
                audio.pause();
                playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
            }
        });
        
        voiceContainer.appendChild(playBtn);
        voiceContainer.appendChild(waveform);
        voiceContainer.appendChild(duration);
        voiceContainer.appendChild(audio);
        container.appendChild(voiceContainer);
    } else if (isAudioType(file.mimeType)) {
        const audio = document.createElement('audio');
        audio.className = 'chat-message-audio';
        audio.src = getFileUrl(file.filename);
        audio.controls = true;
        container.appendChild(audio);
    } else {
        const link = document.createElement('a');
        link.className = 'chat-message-file-link';
        link.href = getFileUrl(file.filename);
        link.download = file.originalName;
        link.textContent = `📎 ${file.originalName} (${formatFileSize(file.size)})`;
        container.appendChild(link);
    }

    return container;
}

/**
 * Shows context menu for image.
 *
 * @param {MouseEvent} e - Context menu event.
 * @param {Object} file - File data.
 */
function showMessageContextMenu(e, message) {
    e.preventDefault();
    
    // Remove any existing context menu
    const existingMenu = document.querySelector('.message-context-menu');
    if (existingMenu) {
        existingMenu.remove();
    }
    const existingImageMenu = document.querySelector('.image-context-menu');
    if (existingImageMenu) {
        existingImageMenu.remove();
    }
    
    const menu = document.createElement('div');
    menu.className = 'message-context-menu';
    menu.innerHTML = `
        <div class="context-menu-item" data-action="edit">Edit</div>
        <div class="context-menu-item" data-action="delete">Delete</div>
    `;
    
    menu.style.left = `${e.pageX}px`;
    menu.style.top = `${e.pageY}px`;
    
    document.body.appendChild(menu);
    
    menu.querySelector('[data-action="edit"]').addEventListener('click', () => {
        startEditingMessage(message);
        menu.remove();
    });
    
    menu.querySelector('[data-action="delete"]').addEventListener('click', () => {
        if (confirm('Delete this message?')) {
            deleteMessageFromChat(message.id, activeChatUser);
        }
        menu.remove();
    });
    
    // Close menu on click outside
    setTimeout(() => {
        document.addEventListener('click', function closeMenu() {
            menu.remove();
            document.removeEventListener('click', closeMenu);
        });
    }, 0);
}

function startEditingMessage(message) {
    editingMessageId = message.id;
    chatInput.value = message.text;
    chatInput.focus();
    
    // Update send button to show edit mode
    chatSend.innerHTML = '<span>Edit</span>';
    
    // Add cancel button if not exists
    if (!document.getElementById('cancel-edit-btn')) {
        const cancelBtn = document.createElement('button');
        cancelBtn.id = 'cancel-edit-btn';
        cancelBtn.className = 'cancel-edit-btn';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = cancelEditing;
        chatSend.parentNode.insertBefore(cancelBtn, chatSend.nextSibling);
    }
}

function cancelEditing() {
    editingMessageId = null;
    chatInput.value = '';
    chatSend.innerHTML = '<span>Send</span><span class="btn-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2.01 21L23 12L2.01 3L2 10L17 12L2 14L2.01 21Z" fill="currentColor"/></svg></span>';
    
    const cancelBtn = document.getElementById('cancel-edit-btn');
    if (cancelBtn) {
        cancelBtn.remove();
    }
}

function deleteMessageFromChat(messageId, partner) {
    deleteMessage(messageId, partner);
    
    // Remove from local store
    const history = chatStore.get(partner) || [];
    const index = history.findIndex(m => m.id === messageId);
    if (index !== -1) {
        history.splice(index, 1);
        chatStore.set(partner, history);
    }
    
    if (activeChatUser === partner) {
        renderChatMessages(history);
    }
}

function showImageContextMenu(e, file) {
    e.preventDefault();
    e.stopPropagation();
    
    // Remove any existing context menu
    const existingMenu = document.querySelector('.image-context-menu');
    if (existingMenu) {
        existingMenu.remove();
    }
    const existingMsgMenu = document.querySelector('.message-context-menu');
    if (existingMsgMenu) {
        existingMsgMenu.remove();
    }
    
    const menu = document.createElement('div');
    menu.className = 'image-context-menu';
    menu.innerHTML = `
        <div class="context-menu-item" data-action="download">Download image</div>
    `;
    
    menu.style.left = `${e.pageX}px`;
    menu.style.top = `${e.pageY}px`;
    
    document.body.appendChild(menu);
    
    menu.querySelector('[data-action="download"]').addEventListener('click', () => {
        downloadFile(file.filename, file.originalName);
        menu.remove();
    });
    
    // Close menu on click outside
    setTimeout(() => {
        document.addEventListener('click', function closeMenu() {
            menu.remove();
            document.removeEventListener('click', closeMenu);
        });
    }, 0);
}

/**
 * Downloads a file.
 *
 * @param {string} filename - Stored filename.
 * @param {string} originalName - Original filename.
 */
function downloadFile(filename, originalName) {
    const link = document.createElement('a');
    link.href = getFileUrl(filename);
    link.download = originalName;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

/**
 * Renders chat message list or empty state into chat container.
 *
 * @param {Array<{id: string, from: string, to: string, text: string, timestamp: number, file?: Object}>} messages - Messages to render.
 * @param {boolean} scrollToBottom - Whether to scroll to bottom after rendering.
 * @returns {void}
 */
function renderChatMessages(messages, scrollToBottom = true) {
    const previousScrollHeight = chatMessages.scrollHeight;
    const previousScrollTop = chatMessages.scrollTop;

    chatMessages.innerHTML = '';

    if (!messages || messages.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'chat-empty';
        empty.textContent = t('chat.empty');
        chatMessages.appendChild(empty);
        return;
    }

    // Sort messages by timestamp to ensure chronological order
    const sortedMessages = [...messages].sort((a, b) => a.timestamp - b.timestamp);

    const me = getCaller() || 'me';
    sortedMessages.forEach((message) => {
        const isOutgoing = message.from === me;

        const item = document.createElement('div');
        
        // Check if this is a system message
        if (message.isSystem) {
            console.log('Rendering system message:', message);
            item.className = 'chat-message system-message';
            item.dataset.messageId = message.id;
            
            const textEl = document.createElement('div');
            textEl.className = 'system-message-text';
            textEl.textContent = message.text;
            item.appendChild(textEl);
            chatMessages.appendChild(item);
            return;
        }
        
        item.className = `chat-message ${isOutgoing ? 'outgoing' : 'incoming'}`;
        item.dataset.messageId = message.id;

        const meta = document.createElement('div');
        meta.className = 'chat-message-meta';
        meta.textContent = `${message.from} • ${formatTime(message.timestamp)}`;

        const content = document.createElement('div');
        content.className = 'chat-message-content';

        if (message.text) {
            const textDiv = document.createElement('div');
            textDiv.className = 'chat-message-text';
            textDiv.innerHTML = parseMarkdown(message.text);
            content.appendChild(textDiv);
        }

        if (message.file) {
            const fileAttachment = renderFileAttachment(message.file);
            content.appendChild(fileAttachment);
            
            // Add media class for video circles and voice messages (no bubble)
            const isVideoCircle = message.file.mimeType === 'video/webm' || message.file.originalName?.endsWith('.webm');
            const isVoice = message.file.mimeType === 'audio/webm' || message.file.mimeType === 'audio/ogg' || 
                           message.file.originalName?.endsWith('.webm') || message.file.originalName?.endsWith('.ogg');
            const isOnlyMedia = (isVideoCircle || isVoice) && !message.text;
            
            if (isOnlyMedia) {
                item.classList.add('chat-message-media');
            }
        }

        item.appendChild(meta);
        item.appendChild(content);
        
        // Add right-click context menu for own messages
        if (isOutgoing) {
            item.addEventListener('contextmenu', (e) => showMessageContextMenu(e, message));
        }
        chatMessages.appendChild(item);
    });

    if (scrollToBottom) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    } else {
        chatMessages.scrollTop = chatMessages.scrollHeight - previousScrollHeight + previousScrollTop;
    }
    
    // Attach copy button handlers - use event delegation
    chatMessages.querySelectorAll('.code-pre').forEach(pre => {
        const btn = document.createElement('button');
        btn.className = 'code-copy-btn';
        btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
        btn.title = 'Copy code';
        btn.onclick = function() {
            // Get raw code from data attribute
            const rawCode = pre.getAttribute('data-raw');
            let code;
            if (rawCode) {
                code = decodeURIComponent(rawCode);
            } else {
                // Fallback to textContent
                code = pre.querySelector('code').textContent;
            }
            navigator.clipboard.writeText(code).then(() => {
                this.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';
                this.classList.add('copied');
                const btnEl = this;
                setTimeout(() => {
                    btnEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
                    btnEl.classList.remove('copied');
                }, 2000);
            });
        };
        
        const wrapper = document.createElement('div');
        wrapper.className = 'code-block';
        pre.parentNode.insertBefore(wrapper, pre);
        wrapper.appendChild(btn);
        wrapper.appendChild(pre);
    });
    
    // Old copy button handlers (for backward compatibility)
    chatMessages.querySelectorAll('.code-copy-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const codeId = this.getAttribute('data-code-id');
            const codeElement = document.getElementById(codeId);
            if (codeElement) {
                // Get code from base64 data attribute to preserve newlines
                const codeBase64 = this.getAttribute('data-code-base64');
                let code;
                try {
                    code = decodeURIComponent(escape(atob(codeBase64)));
                } catch (e) {
                    // Fallback to textContent
                    code = codeElement.textContent;
                }
                navigator.clipboard.writeText(code).then(() => {
                    this.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';
                    this.classList.add('copied');
                    setTimeout(() => {
                        this.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
                        this.classList.remove('copied');
                    }, 2000);
                });
            }
        });
    });
}

/**
 * Shows file preview before sending.
 *
 * @param {File} file - Selected file.
 */
function showFilePreview(file) {
    pendingFiles = [file];
    
    // Remove existing preview
    const existingPreview = document.querySelector('.file-preview');
    if (existingPreview) {
        existingPreview.remove();
    }
    
    const preview = document.createElement('div');
    preview.className = 'file-preview';
    
    if (file.type.startsWith('image/')) {
        const img = document.createElement('img');
        img.className = 'file-preview-image';
        img.src = URL.createObjectURL(file);
        preview.appendChild(img);
    }
    
    const info = document.createElement('div');
    info.className = 'file-preview-info';
    info.innerHTML = `
        <span class="file-preview-name">${file.name}</span>
        <span class="file-preview-size">(${formatFileSize(file.size)})</span>
        <button class="file-preview-remove" title="Remove file">×</button>
    `;
    
    info.querySelector('.file-preview-remove').addEventListener('click', () => {
        removeFilePreview();
    });
    
    preview.appendChild(info);
    
    // Insert before input
    const messenger = document.querySelector('.messenger');
    if (messenger) {
        messenger.insertBefore(preview, chatInput);
    }
    
    chatStatus.textContent = t('chat.fileReady') || 'File ready to send';
    updateSendButtonState();
}

/**
 * Removes file preview and clears pending file.
 */
function removeFilePreview() {
    pendingFiles = [];
    const preview = document.querySelector('.file-preview');
    if (preview) {
        preview.remove();
    }
    removeFilesPreview();
    updateSendButtonState();
    if (activeChatUser) {
        const history = chatStore.get(activeChatUser) || [];
        chatStatus.textContent = t('chat.demoHistoryCount', {count: history.length});
    }
}

/**
 * Updates send button state based on input and pending file.
 */
function updateSendButtonState() {
    const hasText = chatInput.value.trim().length > 0;
    const hasFiles = pendingFiles.length > 0;
    chatSend.disabled = !hasText && !hasFiles;
}

/**
 * Enables/disables chat input controls based on selected conversation.
 *
 * @param {boolean} enabled - Whether controls should be interactive.
 * @returns {void}
 */
function autoResizeTextarea() {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
}

function setChatInputState(enabled) {
    chatInput.disabled = !enabled;
    if (chatAttach) {
        chatAttach.disabled = !enabled;
    }
    if (videoRecordBtn) {
        videoRecordBtn.disabled = !enabled;
    }
    if (voiceRecordBtn) {
        voiceRecordBtn.disabled = !enabled;
    }
    
    if (enabled) {
        chatInput.placeholder = t('chat.messageForUser', {user: activeChatUser});
    } else {
        chatInput.placeholder = t('chat.selectInterlocutor');
    }
    
    updateSendButtonState();
}

/**
 * Loads chat history from server.
 *
 * @param {string} user - Chat participant username.
 * @param {number} limit - Number of messages to load.
 * @param {number} offset - Offset for pagination.
 * @returns {Promise<void>}
 */
async function loadChatHistory(user, limit = 100, offset = 0) {
    if (isLoadingHistory) {
        console.log('Already loading history, skipping');
        return;
    }

    isLoadingHistory = true;
    chatStatus.textContent = t('chat.loadingHistory') || 'Loading...';

    console.log('Requesting chat history for:', user, 'limit:', limit, 'offset:', offset);
    const sent = requestChatHistory(user, limit, offset);
    
    if (!sent) {
        console.error('Failed to send chat history request - WebSocket not connected');
        isLoadingHistory = false;
        chatStatus.textContent = t('chat.connectionError') || 'Connection error';
    }

    // Timeout to reset loading state if no response
    setTimeout(() => {
        if (isLoadingHistory) {
            console.warn('Chat history request timed out');
            isLoadingHistory = false;
            chatStatus.textContent = t('chat.historyLoadError') || 'Failed to load history';
        }
    }, 10000);
}

/**
 * Opens chat with target user and loads history.
 *
 * @param {string|null} username - Selected chat user.
 * @returns {Promise<void>}
 */
async function openChatWithUser(username) {
    activeChatUser = username || null;

    // Clear unread count when opening chat
    if (activeChatUser) {
        unreadCounts.delete(activeChatUser);
    }

    if (!activeChatUser) {
        chatTitle.textContent = t('chat.selectFriend');
        chatStatus.textContent = t('chat.historyPlaceholder');
        setChatInputState(false);
        renderChatMessages([]);
        return;
    }

    chatTitle.textContent = activeChatUser;
    chatStatus.textContent = t('chat.loadingHistory');
    setChatInputState(true);

    chatMeta.set(activeChatUser, {
        offset: 0,
        hasMore: true,
        totalCount: 0
    });

    if (!chatStore.has(activeChatUser)) {
        chatStore.set(activeChatUser, []);
    }

    await loadChatHistory(activeChatUser);
    
}

/**
 * Appends message to local in-memory store and re-renders active dialog.
 *
 * @param {string} user - Conversation key.
 * @param {{id: number, from: string, to: string, text: string, createdAt: string, file?: Object}} message - Message payload.
 * @returns {void}
 */
function appendMessage(user, message) {
    console.log('appendMessage called:', { user, isSystem: message.isSystem, text: message.text });
    const history = chatStore.get(user) || [];

    const exists = history.some(m => m.id === message.id);
    if (exists) {
        return;
    }

    const formattedMessage = {
        id: message.id,
        from: message.from || message.sender,
        to: message.to || message.receiver,
        text: message.text,
        timestamp: new Date(message.createdAt || message.timestamp).getTime(),
        file: message.file || null,
        isSystem: message.isSystem || false
    };

    history.push(formattedMessage);
    chatStore.set(user, history);

    // Update last interaction time
    lastInteraction.set(user, formattedMessage.timestamp);

    const myUsername = getCaller() || "me";
    const isIncomingMessage = Boolean(message && message.from && message.from !== myUsername);
    if (isIncomingMessage && typeof playAppNotificationSound === "function") {
        playAppNotificationSound('new-chat-message');
    }

    // Increment unread count if message is incoming and chat is not active
    if (isIncomingMessage && activeChatUser !== user) {
        const currentCount = unreadCounts.get(user) || 0;
        unreadCounts.set(user, currentCount + 1);
        renderUsersList();
    }

    if (activeChatUser === user) {
        renderChatMessages(history);
        // Scroll to bottom on new message
        chatMessages.scrollTop = chatMessages.scrollHeight;
        const meta = chatMeta.get(user);
        if (meta) {
            chatStatus.textContent = t('chat.demoHistoryCount', {count: history.length});
        }
    }
}
function prependMessages(user, messages) {
    const history = chatStore.get(user) || [];

    const formattedMessages = messages.map(msg => ({
        id: msg.id,
        from: msg.sender,
        to: msg.receiver,
        text: msg.text,
        timestamp: new Date(msg.createdAt).getTime(),
        file: msg.file || null,
        isSystem: msg.isSystem || false
    }));

    const existingIds = new Set(history.map(m => m.id));
    const newMessages = formattedMessages.filter(m => !existingIds.has(m.id));

    chatStore.set(user, [...newMessages, ...history]);

    if (activeChatUser === user) {
        renderChatMessages(chatStore.get(user), false);
    }
}
async function loadMoreMessages() {
    if (!activeChatUser || isLoadingHistory) {
        return;
    }

    const meta = chatMeta.get(activeChatUser);
    if (!meta || !meta.hasMore) {
        return;
    }

    const offset = meta.offset + 100;
    chatMeta.set(activeChatUser, {...meta, offset});

    await loadChatHistory(activeChatUser, 100, offset);
}

/**
 * Sends message with optional file attachment.
 *
 * @returns {Promise<void>}
 */
async function sendCurrentMessage() {
    if (!activeChatUser) {
        return;
    }

    const text = chatInput.value.trim();
    const hasFiles = pendingFiles.length > 0;

    if (!text && !hasFiles) {
        return;
    }

    // Handle editing
    if (editingMessageId !== null) {
        editMessage(editingMessageId, text, activeChatUser);
        
        // Update local store
        const history = chatStore.get(activeChatUser) || [];
        const msg = history.find(m => m.id === editingMessageId);
        if (msg) {
            msg.text = text;
            msg.editedAt = new Date().toISOString();
        }
        renderChatMessages(history);
        
        cancelEditing();
        return;
    }

    // Upload files first if present
    if (hasFiles) {
        chatStatus.textContent = t('chat.uploading') || 'Uploading...';
        
        try {
            for (const file of pendingFiles) {
               const uploadedFile = await uploadFile(file);
               sendChatMessage(activeChatUser, text, uploadedFile.id);
           }
           removeFilesPreview();
            removeFilePreview();
       } catch (error) {
            console.error('Failed to upload files:', error);
            chatStatus.textContent = t('chat.uploadFailed') || 'Upload failed';
            return;
        }
    } else {
        // Send message without file
        sendChatMessage(activeChatUser, text, null);
    }
    
    // Update last interaction time
    lastInteraction.set(activeChatUser, Date.now());
    renderUsersList();
    
    chatInput.value = '';
    autoResizeTextarea();
    updateSendButtonState();
}

/**
 * Handles file selection and shows preview.
 *
 * @param {Event} event - File input change event.
 * @returns {void}
 */
async function handleFileSelect(event) {
    const files = Array.from(event.target.files);
    if (files.length === 0 || !activeChatUser) {
        return;
    }

    // Show preview for all files
    pendingFiles = files;
    showFilesPreview(files);
    updateSendButtonState();
    event.target.value = '';
}

let pendingFiles = [];

function showFilesPreview(files) {
    // Remove existing preview
    removeFilesPreview();
    
    pendingFiles = files;
    
    if (files.length === 1) {
        showFilePreview(files[0]);
        return;
    }
    
    // Create container for multiple files
    const container = document.createElement('div');
    container.className = 'pending-files-container';
    container.id = 'pending-files-preview';
    
    files.forEach((file, index) => {
        const thumb = document.createElement('div');
        thumb.className = 'pending-file-thumb';
        
        if (file.type.startsWith('image/')) {
            const img = document.createElement('img');
            img.src = URL.createObjectURL(file);
            thumb.appendChild(img);
        } else {
            const icon = document.createElement('div');
            icon.className = 'file-icon';
            icon.textContent = getFileIcon(file.type);
            thumb.appendChild(icon);
        }
        
        // Remove button
        const removeBtn = document.createElement('div');
        removeBtn.className = 'pending-file-remove';
        removeBtn.textContent = '×';
        removeBtn.onclick = () => {
            pendingFiles.splice(index, 1);
            if (pendingFiles.length === 0) {
                removeFilesPreview();
            } else {
                showFilesPreview(pendingFiles);
            }
        };
        thumb.appendChild(removeBtn);
        
        container.appendChild(thumb);
    });
    
    // Insert before input
    const messenger = document.querySelector('.messenger');
    if (messenger) {
        messenger.insertBefore(container, chatInput);
    }
    
    chatStatus.textContent = t('chat.filesReady') || `${files.length} files ready to send`;
    updateSendButtonState();
}

function removeFilesPreview() {
    const preview = document.getElementById('pending-files-preview');
    if (preview) {
        preview.remove();
    }
    pendingFiles = [];
}

function getFileIcon(mimeType) {
    if (mimeType.startsWith('image/')) return '🖼️';
    if (mimeType.startsWith('video/')) return '🎬';
    if (mimeType.startsWith('audio/')) return '🎵';
    if (mimeType.includes('pdf')) return '📄';
    if (mimeType.includes('zip') || mimeType.includes('rar')) return '📦';
    return '📎';
}

/**
 * Opens file picker dialog.
 *
 * @returns {void}
 */
function openFilePicker() {
    if (!activeChatUser) return;
    
    let fileInput = document.getElementById('chat-file-input');
    if (!fileInput) {
        fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.id = 'chat-file-input';
        fileInput.accept = 'image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip,.rar';
        fileInput.multiple = true;
        fileInput.style.display = 'none';
        fileInput.addEventListener('change', handleFileSelect);
        document.body.appendChild(fileInput);
    }
    fileInput.click();
}

/**
 * Handles incoming chat message from WebSocket.
 *
 * @param {Object} message - WebSocket message with chat data.
 * @returns {void}
 */
export function handleIncomingChatMessage(message) {
    const {from, to, data} = message;
    const myUsername = getCaller() || 'me';
    const chatPartner = from === myUsername ? to : from;

    appendMessage(chatPartner, {
        id: data.id,
        from: data.sender || from,
        to: data.receiver || to,
        text: data.text,
        createdAt: data.createdAt,
        file: data.file || null
    });
}

/**
 * Handles chat history response from server.
 *
 * @param {Object} data - Chat history data.
 * @returns {void}
 */
export function handleChatHistoryResponse(data) {
    console.log('Received chat history response:', data);
    
    const {partner, messages, hasMore, offset, totalCount} = data;

    isLoadingHistory = false;

    chatMeta.set(partner, {
        offset: offset || 0,
        hasMore: hasMore || false,
        totalCount: totalCount || 0
    });

    if (messages && messages.length > 0) {
        if (offset === 0) {
            const formattedMessages = messages.map(msg => ({
                id: msg.id,
                from: msg.sender,
                to: msg.receiver,
                text: msg.text,
                timestamp: new Date(msg.createdAt).getTime(),
                file: msg.file || null,
                isSystem: msg.isSystem || false
            }));
            chatStore.set(partner, formattedMessages.reverse());

            if (activeChatUser === partner) {
                renderChatMessages(chatStore.get(partner));
                // Scroll to bottom after loading history
                chatMessages.scrollTop = chatMessages.scrollHeight;
                chatStatus.textContent = t('chat.demoHistoryCount', {count: formattedMessages.length});
            }
        } else {
            prependMessages(partner, messages);
        }
    } else {
        if (activeChatUser === partner) {
            chatStore.set(partner, []);
            renderChatMessages([]);
            chatStatus.textContent = t('chat.empty');
        }
    }
}

/**
 * Handles unread messages response from server.
 *
 * @param {Object} data - Unread messages data.
 * @returns {void}
 */
export function handleUnreadMessagesResponse(data) {
    const {messages} = data;

    if (!messages || messages.length === 0) {
        return;
    }

    const myUsername = getCaller() || 'me';

    messages.forEach(msg => {
        const chatPartner = msg.sender === myUsername ? msg.receiver : msg.sender;
        appendMessage(chatPartner, {
            id: msg.id,
            from: msg.sender,
            to: msg.receiver,
            text: msg.text,
            createdAt: msg.createdAt,
            file: msg.file || null
        });
    });
    renderUsersList();
}

// Infinite scroll handler
chatMessages.addEventListener('scroll', () => {
    if (chatMessages.scrollTop < 50 && !isLoadingHistory) {
        loadMoreMessages();
    }
});

// Send button click
chatSend.addEventListener('click', sendCurrentMessage);

// Handle Enter key: Enter = send, Shift+Enter = newline
chatInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendCurrentMessage();
    }
    // Shift+Enter allows newline (default behavior)
});

// Update send button on input and auto-resize
chatInput.addEventListener('input', () => {
    updateSendButtonState();
    autoResizeTextarea();
});

/**
 * Handles user selection from users panel and opens related chat.
 *
 * @param {string|null} username - Selected username.
 * @returns {void}
 */
function onCalleeSelected(username) {
    openChatWithUser(username);
}

/**
 * Request unread messages on module load.
 *
 * @returns {void}
 */
export function requestInitialUnreadMessages() {
    requestUnreadMessages();
}

// Initialize attach button
if (chatAttach) {
    chatAttach.addEventListener('click', openFilePicker);
}

// Initialize drag-and-drop for file upload
if (chatMessages) {
    chatMessages.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        chatMessages.classList.add('drag-over');
    });
    
    chatMessages.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        chatMessages.classList.remove('drag-over');
    });
    
    chatMessages.addEventListener('drop', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        chatMessages.classList.remove('drag-over');
        
        if (!activeChatUser) {
            return;
        }
        
        const files = Array.from(e.dataTransfer.files);
        if (files.length === 0) {
            return;
        }
        
        pendingFiles = files;
        showFilesPreview(files);
        updateSendButtonState();
    });
}

// Initialize recording buttons
initRecordingButtons();

setChatInputState(false);
renderChatMessages([]);


export function handleMessageEdited(data) {
    const { messageId, text, editedAt } = data;
    const myUsername = getCaller() || 'me';
    
    // Find and update message in all conversations
    for (const [partner, history] of chatStore.entries()) {
        const msg = history.find(m => m.id === messageId);
        if (msg) {
            msg.text = text;
            msg.editedAt = editedAt;
            if (activeChatUser === partner) {
                renderChatMessages(history);
            }
            break;
        }
    }
}

export function handleMessageDeleted(data) {
    const { messageId } = data;
    
    // Find and remove message from all conversations
    for (const [partner, history] of chatStore.entries()) {
        const index = history.findIndex(m => m.id === messageId);
        if (index !== -1) {
            history.splice(index, 1);
            chatStore.set(partner, history);
            if (activeChatUser === partner) {
                renderChatMessages(history);
            }
            break;
        }
    }
}

/**
 * Handles system messages from server (call events).
 *
 * @param {Object} data - System message data.
 * @returns {void}
 */
export function handleSystemMessage(data) {
    console.log('Received system message:', data);
    const { id, type, caller, callee, duration } = data;
    
    let text = '';
    
    switch (type) {
        case 'call_started':
            text = `📞 ${caller} начал звонок с ${callee}`;
            break;
        case 'call_ended':
            const mins = Math.floor(duration / 60);
            const secs = duration % 60;
            const timeStr = mins > 0 ? `${mins} мин ${secs} сек` : `${secs} сек`;
            text = `📞 Звонок завершён. Длительность: ${timeStr}`;
            break;
        case 'user_joined':
            text = `📞 ${caller} присоединился к звонку`;
            break;
        case 'user_left':
            text = `📞 ${caller} покинул звонок`;
            break;
        default:
            text = `📞 ${caller} → ${callee}`;
    }
    
    // Use ID from database
    const messageId = id || `system-${Date.now()}`;
    
    // Create system message
    const systemMessage = {
        id: messageId,
        from: 'system',
        to: callee,
        text: text,
        timestamp: Date.now(),
        isSystem: true
    };
    
    // Add to both users' chats
    console.log('Adding system message to chats:', { id: messageId, caller, callee });
    appendMessage(caller, { ...systemMessage, id: `${messageId}-caller` });
    appendMessage(callee, { ...systemMessage, id: `${messageId}-callee` });
}
export {onCalleeSelected, openChatWithUser, appendMessage, openFilePicker};

/**
 * Returns unread messages count for a user.
 *
 * @param {string} username - Username.
 * @returns {number}
 */
export function getUnreadCount(username) {
    return unreadCounts.get(username) || 0;
}

/**
 * Returns last interaction timestamp for a user.
 *
 * @param {string} username - Username.
 * @returns {number}
 */
export function getLastInteraction(username) {
    return lastInteraction.get(username) || 0;
}

/**
 * Updates last interaction timestamp (called when making a call).
 *
 * @param {string} username - Username.
 * @returns {void}
 */
export function updateLastInteraction(username) {
    lastInteraction.set(username, Date.now());
}

/**
 * Clears unread count for a user.
 *
 * @param {string} username - Username.
 * @returns {void}
 */
export function clearUnreadCount(username) {
    unreadCounts.delete(username);
}

// ========== Video Circle Recording ==========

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

async function startVideoRecording() {
    if (!activeChatUser) return;
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { width: 640, height: 640, facingMode: 'user' }, 
            audio: true 
        });
        
        recordingStream = stream;
        recordingType = 'video';
        showRecordingPreview(stream, 'video');
        
    } catch (error) {
        console.error('Failed to start video recording:', error);
        alert('Could not access camera. Please allow camera permissions.');
    }
}

async function startVoiceRecording() {
    if (!activeChatUser) return;
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        recordingStream = stream;
        recordingType = 'audio';
        showRecordingPreview(stream, 'audio');
        
    } catch (error) {
        console.error('Failed to start voice recording:', error);
        alert('Could not access microphone. Please allow microphone permissions.');
    }
}

function showRecordingPreview(stream, type) {
    // Create preview container
    const container = document.createElement('div');
    container.className = 'video-preview-container';
    container.id = 'recording-preview';
    
    if (type === 'video') {
        container.innerHTML = `
            <div class="video-preview-circle">
                <video id="recording-video" autoplay muted playsinline></video>
            </div>
            <div class="recording-actions">
                <span class="recording-indicator"></span>
                <span class="recording-timer" id="recording-timer">0:00</span>
            </div>
            <div class="recording-actions">
                <button class="cancel" onclick="window.cancelMediaRecording()">Cancel</button>
                <button class="send" id="send-recording-btn" onclick="window.stopAndSendRecording()" disabled>Send</button>
            </div>
        `;
        
        document.body.appendChild(container);
        
        const video = document.getElementById('recording-video');
        video.srcObject = stream;
        
    } else {
        container.innerHTML = `
            <div style="text-align: center; color: white;">
                <svg width="80" height="80" viewBox="0 0 24 24" fill="white">
                    <path d="M12 14C13.66 14 15 12.66 15 11V5C15 3.34 13.66 2 12 2C10.34 2 9 3.34 9 5V11C9 12.66 10.34 14 12 14Z"/>
                    <path d="M17 11C17 14.53 14.28 17.43 10.77 17.92V21H8.23V17.92C4.72 17.43 2 14.53 2 11H4.23C4.23 13.76 6.49 16 9.38 16H14.62C17.51 16 19.77 13.76 19.77 11H17Z"/>
                </svg>
                <div class="recording-indicator" style="margin: 20px auto;"></div>
                <div class="recording-timer" id="recording-timer" style="font-size: 1.5rem; margin-top: 10px;">0:00</div>
            </div>
            <div class="recording-actions" style="margin-top: 30px;">
                <button class="cancel" onclick="window.cancelMediaRecording()">Cancel</button>
                <button class="send" id="send-recording-btn" onclick="window.stopAndSendRecording()" disabled>Send</button>
            </div>
        `;
        
        document.body.appendChild(container);
    }
    
    // Start recording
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
    
    // Enable send button after 1 second
    setTimeout(() => {
        const sendBtn = document.getElementById('send-recording-btn');
        if (sendBtn) sendBtn.disabled = false;
    }, 1000);
    
    // Start timer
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

window.cancelMediaRecording = function() {
    stopRecordingPreview();
};

window.stopAndSendRecording = async function() {
    if (!mediaRecorder || mediaRecorder.state === 'inactive') return;
    
    return new Promise((resolve) => {
        mediaRecorder.onstop = async () => {
            const blob = new Blob(recordedChunks, { 
                type: recordingType === 'video' ? 'video/webm' : 'audio/webm' 
            });
            
            const ext = recordingType === 'video' ? 'webm' : 'ogg';
            const mimeExt = recordingType === 'video' ? 'video/webm' : 'audio/ogg';
            const file = new File([blob], `recording.${ext}`, { type: mimeExt });
            
            stopRecordingPreview();
            
            try {
                chatStatus.textContent = t('chat.uploading') || 'Uploading...';
                const uploadedFile = await uploadFile(file);
                sendChatMessage(activeChatUser, '', uploadedFile.id);
            } catch (error) {
                console.error('Failed to upload recording:', error);
                chatStatus.textContent = t('chat.uploadFailed') || 'Upload failed';
            }
            
            resolve();
        };
        
        mediaRecorder.stop();
    });
};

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

/**
 * Shows image overlay with full-size image.
 *
 * @param {string} src - Image source URL.
 * @param {string} alt - Image alt text.
 * @returns {void}
 */
function showImageOverlay(src, alt = '') {
    hideImageOverlay();
    
    const overlay = document.createElement('div');
    overlay.id = 'image-overlay';
    overlay.className = 'image-overlay';
    overlay.innerHTML = `
        <div class="image-overlay-backdrop"></div>
        <div class="image-overlay-container">
            <img src="${src}" alt="${alt}" class="image-overlay-img">
            <button class="image-overlay-close" title="${t('common.close') || 'Close'}">×</button>
        </div>
    `;
    
    overlay.querySelector('.image-overlay-backdrop').addEventListener('click', hideImageOverlay);
    overlay.querySelector('.image-overlay-close').addEventListener('click', hideImageOverlay);
    
    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            hideImageOverlay();
            document.removeEventListener('keydown', handleKeyDown);
        }
    };
    document.addEventListener('keydown', handleKeyDown);
    
    document.body.appendChild(overlay);
}

/**
 * Hides image overlay.
 *
 * @returns {void}
 */
function hideImageOverlay() {
    const overlay = document.getElementById('image-overlay');
    if (overlay) {
        overlay.remove();
    }
}

/**
 * Shows video overlay with full-size video.
 *
 * @param {string} src - Video source URL.
 * @param {string} alt - Video alt text.
 * @returns {void}
 */
function showVideoOverlay(src, alt = '') {
    hideVideoOverlay();
    
    const overlay = document.createElement('div');
    overlay.id = 'video-overlay';
    overlay.className = 'video-overlay';
    overlay.innerHTML = `
        <div class="video-overlay-backdrop"></div>
        <div class="video-overlay-container">
            <video src="${src}" class="video-overlay-video" controls></video>
            <button class="video-overlay-close" title="${t('common.close') || 'Close'}">×</button>
        </div>
    `;
    
    overlay.querySelector('.video-overlay-backdrop').addEventListener('click', hideVideoOverlay);
    overlay.querySelector('.video-overlay-close').addEventListener('click', hideVideoOverlay);
    
    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            hideVideoOverlay();
            document.removeEventListener('keydown', handleKeyDown);
        }
    };
    document.addEventListener('keydown', handleKeyDown);
    
    document.body.appendChild(overlay);
}

/**
 * Hides video overlay.
 *
 * @returns {void}
 */
function hideVideoOverlay() {
    const overlay = document.getElementById('video-overlay');
    if (overlay) {
        overlay.remove();
    }
}
