import {getCaller} from '../auth/auth-state.js';
import {sendChatMessage, requestChatHistory, requestUnreadMessages, uploadFile, getFileUrl} from '../presence/signal-transport.js';
import {t} from '../../ui/i18n.js';

const chatTitle = document.getElementById('chat-title');
const chatStatus = document.getElementById('chat-status');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

const chatStore = new Map();
const chatMeta = new Map();
let activeChatUser = null;
let isLoadingHistory = false;
let isUploadingFile = false;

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
        img.onclick = () => openImageModal(img.src);
        container.appendChild(img);
    } else if (isVideoType(file.mimeType)) {
        const video = document.createElement('video');
        video.className = 'chat-message-video';
        video.src = getFileUrl(file.filename);
        video.controls = true;
        container.appendChild(video);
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
 * Opens an image in a modal view.
 *
 * @param {string} src - Image source URL.
 */
function openImageModal(src) {
    const modal = document.createElement('div');
    modal.className = 'image-modal';
    modal.onclick = () => modal.remove();

    const img = document.createElement('img');
    img.src = src;
    modal.appendChild(img);

    document.body.appendChild(modal);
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

    const me = getCaller() || 'me';
    messages.forEach((message) => {
        const isOutgoing = message.from === me;

        const item = document.createElement('div');
        item.className = `chat-message ${isOutgoing ? 'outgoing' : 'incoming'}`;
        item.dataset.messageId = message.id;

        const meta = document.createElement('div');
        meta.className = 'chat-message-meta';
        meta.textContent = `${message.from} • ${formatTime(message.timestamp)}`;

        const content = document.createElement('div');
        content.className = 'chat-message-content';

        if (message.text) {
            const text = document.createElement('div');
            text.className = 'chat-message-text';
            text.textContent = message.text;
            content.appendChild(text);
        }

        if (message.file) {
            const fileAttachment = renderFileAttachment(message.file);
            content.appendChild(fileAttachment);
        }

        item.appendChild(meta);
        item.appendChild(content);
        chatMessages.appendChild(item);
    });

    if (scrollToBottom) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    } else {
        chatMessages.scrollTop = chatMessages.scrollHeight - previousScrollHeight + previousScrollTop;
    }
}

/**
 * Enables/disables chat input controls based on selected conversation.
 *
 * @param {boolean} enabled - Whether controls should be interactive.
 * @returns {void}
 */
function setChatInputState(enabled) {
    chatInput.disabled = !enabled;
    chatSend.disabled = !enabled;

    if (enabled) {
        chatInput.placeholder = t('chat.messageForUser', {user: activeChatUser});
    } else {
        chatInput.placeholder = t('chat.selectInterlocutor');
    }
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
        return;
    }

    isLoadingHistory = true;
    chatStatus.textContent = t('chat.loadingHistory');

    requestChatHistory(user, limit, offset);
}

/**
 * Opens chat with target user and loads history.
 *
 * @param {string|null} username - Selected chat user.
 * @returns {Promise<void>}
 */
async function openChatWithUser(username) {
    activeChatUser = username || null;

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
        file: message.file || null
    };

    history.push(formattedMessage);
    chatStore.set(user, history);

    const myUsername = getCaller() || "me";
    const isIncomingMessage = Boolean(message && message.from && message.from !== myUsername);
    if (isIncomingMessage && typeof playAppNotificationSound === "function") {
        playAppNotificationSound('new-chat-message');
    }

    if (activeChatUser === user) {
        renderChatMessages(history);
        const meta = chatMeta.get(user);
        if (meta) {
            chatStatus.textContent = t('chat.demoHistoryCount', {count: history.length});
        }
    }
}

/**
 * Prepends older messages to the beginning of history (for infinite scroll).
 *
 * @param {string} user - Conversation key.
 * @param {Array} messages - Older messages to prepend.
 * @returns {void}
 */
function prependMessages(user, messages) {
    const history = chatStore.get(user) || [];

    const formattedMessages = messages.map(msg => ({
        id: msg.id,
        from: msg.sender,
        to: msg.receiver,
        text: msg.text,
        timestamp: new Date(msg.createdAt).getTime(),
        file: msg.file || null
    }));

    const existingIds = new Set(history.map(m => m.id));
    const newMessages = formattedMessages.filter(m => !existingIds.has(m.id));

    chatStore.set(user, [...newMessages, ...history]);

    if (activeChatUser === user) {
        renderChatMessages(chatStore.get(user), false);
    }
}

/**
 * Loads more messages when scrolling to top.
 *
 * @returns {Promise<void>}
 */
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
 * Sends current input as outgoing message.
 *
 * @returns {void}
 */
function sendCurrentMessage() {
    if (!activeChatUser) {
        return;
    }

    const text = chatInput.value.trim();
    if (!text && !isUploadingFile) {
        return;
    }

    const success = sendChatMessage(activeChatUser, text);
    if (success) {
        chatInput.value = '';
    }
}

/**
 * Handles file selection and upload.
 *
 * @param {Event} event - File input change event.
 * @returns {Promise<void>}
 */
async function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file || !activeChatUser) {
        return;
    }

    isUploadingFile = true;
    chatStatus.textContent = t('chat.uploading') || 'Uploading...';

    try {
        const uploadedFile = await uploadFile(file);

        // Send message with file attachment
        sendChatMessage(activeChatUser, '', uploadedFile.id);
    } catch (error) {
        console.error('Failed to upload file:', error);
        chatStatus.textContent = t('chat.uploadFailed') || 'Upload failed';
    } finally {
        isUploadingFile = false;
        event.target.value = '';
        const meta = chatMeta.get(activeChatUser);
        if (meta) {
            chatStatus.textContent = t('chat.demoHistoryCount', {count: chatStore.get(activeChatUser)?.length || 0});
        }
    }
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
                file: msg.file || null
            }));
            chatStore.set(partner, formattedMessages.reverse());

            if (activeChatUser === partner) {
                renderChatMessages(chatStore.get(partner));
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
}

// Infinite scroll handler
chatMessages.addEventListener('scroll', () => {
    if (chatMessages.scrollTop < 50 && !isLoadingHistory) {
        loadMoreMessages();
    }
});

chatSend.addEventListener('click', sendCurrentMessage);
chatInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendCurrentMessage();
    }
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

/**
 * Creates file input and attaches to chat.
 *
 * @returns {HTMLInputElement}
 */
function createFileInput() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip,.rar';
    input.style.display = 'none';
    input.addEventListener('change', handleFileSelect);
    document.body.appendChild(input);
    return input;
}

let fileInput = null;

/**
 * Opens file picker dialog.
 *
 * @returns {void}
 */
function openFilePicker() {
    if (!fileInput) {
        fileInput = createFileInput();
    }
    fileInput.click();
}

// Initialize attach button
const chatAttach = document.getElementById('chat-attach');

function updateAttachButtonState(enabled) {
    if (chatAttach) {
        chatAttach.disabled = !enabled;
    }
}

// Override setChatInputState to also update attach button
const originalSetChatInputState = setChatInputState;
setChatInputState = function(enabled) {
    originalSetChatInputState(enabled);
    updateAttachButtonState(enabled);
};

if (chatAttach) {
    chatAttach.addEventListener('click', () => {
        openFilePicker();
    });
}

// Export file picker function for UI button
export {openFilePicker};

setChatInputState(false);
renderChatMessages([]);

export {onCalleeSelected, openChatWithUser, appendMessage};
