import {getCaller} from '../auth/auth-state.js';
import { t } from '../../ui/i18n.js';
const chatTitle = document.getElementById('chat-title');
const chatStatus = document.getElementById('chat-status');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

const chatStore = new Map();
let activeChatUser = null;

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
 * Builds mock chat history for selected user.
 *
 * @param {string} user - Chat participant username.
 * @returns {Array<{id: string, from: string, to: string, text: string, timestamp: number}>}
 */
function buildDemoHistoryFor(user) {
    const now = Date.now();
    const me = getCaller() || 'me';

    return [
        {
            id: `${user}-demo-1`,
            from: user,
            to: me,
            text: t('chat.demoHello', { user }),
            timestamp: now - 1000 * 60 * 12
        },
        {
            id: `${user}-demo-2`,
            from: me,
            to: user,
            text: t('chat.demoLoading'),
            timestamp: now - 1000 * 60 * 9
        },
        {
            id: `${user}-demo-3`,
            from: user,
            to: me,
            text: t('chat.demoRealSource'),
            timestamp: now - 1000 * 60 * 3
        }
    ];
}

/**
 * Simulates async history fetch from backend for selected user.
 *
 * @param {string} user - Chat participant username.
 * @returns {Promise<Array<{id: string, from: string, to: string, text: string, timestamp: number}>>}
 */
function fetchChatHistoryMock(user) {
    return new Promise((resolve) => {
        setTimeout(() => {
            resolve(buildDemoHistoryFor(user));
        }, 250);
    });
}

/**
 * Renders chat message list or empty state into chat container.
 *
 * @param {Array<{id: string, from: string, to: string, text: string, timestamp: number}>} messages - Messages to render.
 * @returns {void}
 */
function renderChatMessages(messages) {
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

    chatMessages.scrollTop = chatMessages.scrollHeight;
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
        chatInput.placeholder = t('chat.messageForUser', { user: activeChatUser });
    } else {
        chatInput.placeholder = t('chat.selectInterlocutor');
    }
}

/**
 * Opens chat with target user and loads cached/mock history.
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

    if (!chatStore.has(activeChatUser)) {
        const history = await fetchChatHistoryMock(activeChatUser);
        chatStore.set(activeChatUser, history);
    }

    const history = chatStore.get(activeChatUser) || [];
    chatStatus.textContent = t('chat.demoHistoryCount', { count: history.length });
    renderChatMessages(history);
}

/**
 * Appends message to local in-memory store and re-renders active dialog.
 *
 * @param {string} user - Conversation key.
 * @param {{id: string, from: string, to: string, text: string, timestamp: number}} message - Message payload.
 * @returns {void}
 */
function appendMessage(user, message) {
    const history = chatStore.get(user) || [];
    history.push(message);
    chatStore.set(user, history);

    const myUsername = getCaller() || "me";
    const isIncomingMessage = Boolean(message && message.from && message.from !== myUsername);
    if (isIncomingMessage && typeof playAppNotificationSound === "function") {
        playAppNotificationSound('new-chat-message');
    }

    if (activeChatUser === user) {
        renderChatMessages(history);
        chatStatus.textContent = t('chat.demoHistoryCount', { count: history.length });
    }
}

/**
 * Sends current input as outgoing message and emits mock response.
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

    const outgoing = {
        id: `${activeChatUser}-out-${Date.now()}`,
        from: getCaller() || 'me',
        to: activeChatUser,
        text,
        timestamp: Date.now()
    };

    appendMessage(activeChatUser, outgoing);
    chatInput.value = '';

    setTimeout(() => {
        const incoming = {
            id: `${activeChatUser}-in-${Date.now()}`,
            from: activeChatUser,
            to: getCaller() || 'me',
            text: t('chat.demoReply', { user: activeChatUser, text }),
            timestamp: Date.now()
        };
        appendMessage(activeChatUser, incoming);
    }, 600);
}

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

setChatInputState(false);
renderChatMessages([]);
