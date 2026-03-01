const chatTitle = document.getElementById('chat-title');
const chatStatus = document.getElementById('chat-status');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

const chatStore = new Map();
let activeChatUser = null;

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}

function buildDemoHistoryFor(user) {
    const now = Date.now();
    const me = Caller || 'me';

    return [
        {
            id: `${user}-demo-1`,
            from: user,
            to: me,
            text: `Привет, это демо-чат с ${user}.`,
            timestamp: now - 1000 * 60 * 12
        },
        {
            id: `${user}-demo-2`,
            from: me,
            to: user,
            text: 'Ок, история пока загружается из заглушки.',
            timestamp: now - 1000 * 60 * 9
        },
        {
            id: `${user}-demo-3`,
            from: user,
            to: me,
            text: 'Когда будет GET на сервере, подключим реальный источник.',
            timestamp: now - 1000 * 60 * 3
        }
    ];
}

function fetchChatHistoryMock(user) {
    return new Promise((resolve) => {
        setTimeout(() => {
            resolve(buildDemoHistoryFor(user));
        }, 250);
    });
}

function renderChatMessages(messages) {
    chatMessages.innerHTML = '';

    if (!messages || messages.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'chat-empty';
        empty.textContent = 'Нет сообщений. Напишите первым.';
        chatMessages.appendChild(empty);
        return;
    }

    const me = Caller || 'me';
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

function setChatInputState(enabled) {
    chatInput.disabled = !enabled;
    chatSend.disabled = !enabled;

    if (enabled) {
        chatInput.placeholder = `Сообщение для ${activeChatUser}`;
    } else {
        chatInput.placeholder = 'Выберите собеседника';
    }
}

async function openChatWithUser(username) {
    activeChatUser = username || null;

    if (!activeChatUser) {
        chatTitle.textContent = 'Выберите собеседника';
        chatStatus.textContent = 'История чата загрузится здесь';
        setChatInputState(false);
        renderChatMessages([]);
        return;
    }

    chatTitle.textContent = activeChatUser;
    chatStatus.textContent = 'Загрузка истории...';
    setChatInputState(true);

    if (!chatStore.has(activeChatUser)) {
        const history = await fetchChatHistoryMock(activeChatUser);
        chatStore.set(activeChatUser, history);
    }

    const history = chatStore.get(activeChatUser) || [];
    chatStatus.textContent = `Демо-история: ${history.length} сообщений`;
    renderChatMessages(history);
}

function appendMessage(user, message) {
    const history = chatStore.get(user) || [];
    history.push(message);
    chatStore.set(user, history);

    if (activeChatUser === user) {
        renderChatMessages(history);
        chatStatus.textContent = `Демо-история: ${history.length} сообщений`;
    }
}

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
        from: Caller || 'me',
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
            to: Caller || 'me',
            text: `Демо-ответ от ${activeChatUser}: "${text}"`,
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

function onCalleeSelected(username) {
    openChatWithUser(username);
}

setChatInputState(false);
renderChatMessages([]);
