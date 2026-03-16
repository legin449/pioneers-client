import {getCaller} from '../auth/auth-state.js';
import {sendChatMessage, requestChatHistory, requestUnreadMessages} from '../presence/signal-transport.js';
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
 * Renders chat message list or empty state into chat container.
 *
 * @param {Array<{id: string, from: string, to: string, text: string, timestamp: number}>} messages - Messages to render.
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

        const text = document.createElement('div');
        text.className = 'chat-message-text';
        text.textContent = message.text;

        item.appendChild(meta);
        item.appendChild(text);
        chatMessages.appendChild(item);
    });

    if (scrollToBottom) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    } else {
        // Maintain scroll position when prepending older messages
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

    // Reset pagination state for new conversation
    chatMeta.set(activeChatUser, {
        offset: 0,
        hasMore: true,
        totalCount: 0
    });

    // Load history from server
    if (!chatStore.has(activeChatUser)) {
        chatStore.set(activeChatUser, []);
    }

    await loadChatHistory(activeChatUser);
}

/**
 * Appends message to local in-memory store and re-renders active dialog.
 *
 * @param {string} user - Conversation key.
 * @param {{id: number, from: string, to: string, text: string, createdAt: string}} message - Message payload.
 * @returns {void}
 */
function appendMessage(user, message) {
    const history = chatStore.get(user) || [];
    
    // Check for duplicate
    const exists = history.some(m => m.id === message.id);
    if (exists) {
        return;
    }

    const formattedMessage = {
        id: message.id,
        from: message.from || message.sender,
        to: message.to || message.receiver,
        text: message.text,
        timestamp: new Date(message.createdAt || message.timestamp).getTime()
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
        timestamp: new Date(msg.createdAt).getTime()
    }));

    // Filter out duplicates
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
    if (!text) {
        return;
    }

    const success = sendChatMessage(activeChatUser, text);
    if (success) {
        chatInput.value = '';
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
        createdAt: data.createdAt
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

    // Store metadata
    chatMeta.set(partner, {
        offset: offset || 0,
        hasMore: hasMore || false,
        totalCount: totalCount || 0
    });

    if (messages && messages.length > 0) {
        if (offset === 0) {
            // Initial load - replace history
            const formattedMessages = messages.map(msg => ({
                id: msg.id,
                from: msg.sender,
                to: msg.receiver,
                text: msg.text,
                timestamp: new Date(msg.createdAt).getTime()
            }));
            chatStore.set(partner, formattedMessages.reverse()); // Reverse to show oldest first
            
            if (activeChatUser === partner) {
                renderChatMessages(chatStore.get(partner));
                chatStatus.textContent = t('chat.demoHistoryCount', {count: formattedMessages.length});
            }
        } else {
            // Pagination load - prepend older messages
            prependMessages(partner, messages);
        }
    } else {
        // Empty history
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

    // Group messages by sender
    messages.forEach(msg => {
        const chatPartner = msg.sender === myUsername ? msg.receiver : msg.sender;
        appendMessage(chatPartner, {
            id: msg.id,
            from: msg.sender,
            to: msg.receiver,
            text: msg.text,
            createdAt: msg.createdAt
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

setChatInputState(false);
renderChatMessages([]);

export {onCalleeSelected, openChatWithUser, appendMessage};
