import {getFileInfoById} from '../presence/signal-transport.js';

export function createChatEventHandlers({
    chatStore,
    chatMeta,
    getActiveChatId,
    setLoadingHistory,
    renderChatMessages,
    setStatus,
    getCaller,
    playAppNotificationSound,
    t
}) {
    function toTimestamp(value) {
        return new Date(value).getTime();
    }

    async function loadFileInfo(fileId) {
        if (!fileId) return null;
        try {
            const fileInfo = await getFileInfoById(fileId);
            return {
                id: fileInfo.id,
                filename: fileInfo.filename,
                originalName: fileInfo.originalName,
                mimeType: fileInfo.mimeType,
                size: fileInfo.size
            };
        } catch (error) {
            console.error('Failed to load file info:', error);
            return null;
        }
    }

    function toStoredMessage(message) {
        return {
            id: message.id,
            from: message.from || message.sender,
            to: message.to || message.receiver,
            text: message.text,
            timestamp: toTimestamp(message.createdAt || message.timestamp),
            file: message.file || null
        };
    }

    function toHistoryMessage(msg, chatId) {
        return {
            id: msg.id,
            chat_id: chatId,
            from: msg.sender,
            to: msg.receiver,
            text: msg.text,
            timestamp: toTimestamp(msg.createdAt),
            file: msg.file || null,
            fileId: msg.file_id || null
        };
    }

    function rerenderIfActive(chatId, history, scrollToBottom = false) {
        if (getActiveChatId() !== chatId) {
            return;
        }
        renderChatMessages(history, scrollToBottom);
    }

    function appendMessage(chatId, message, shouldScrollToBottom = false) {
        const history = chatStore.get(chatId) || [];
        if (history.some(m => m.id === message.id)) {
            return;
        }

        history.push(toStoredMessage(message));
        history.sort((a, b) => a.timestamp - b.timestamp);
        chatStore.set(chatId, history);

        const isIncomingMessage = Boolean(message && message.from && message.from !== (getCaller() || 'me'));
        if (isIncomingMessage) {
            playAppNotificationSound('new-chat-message');
        }

        rerenderIfActive(chatId, history, shouldScrollToBottom);
        if (chatMeta.get(chatId) && getActiveChatId() === chatId) {
            setStatus(t('chat.demoHistoryCount', {count: history.length}));
        }
    }

    function prependMessages(chatId, messages) {
        const history = chatStore.get(chatId) || [];
        const existingIds = new Set(history.map(m => m.id));
        const newMessages = messages
            .map(msg => toHistoryMessage(msg))
            .filter(m => !existingIds.has(m.id));

        chatStore.set(chatId, [...newMessages, ...history].sort((a, b) => a.timestamp - b.timestamp));
        rerenderIfActive(chatId, chatStore.get(chatId), false);
    }

    async function handleIncomingChatMessage(message) {
        const {from, to, data} = message;
        const file = data.file || null;
        const fileId = data.file_id || null;
        
        // Load file info if file_id is present but file object is missing
        let fileInfo = file;
        if (!fileInfo && fileId) {
            fileInfo = await loadFileInfo(fileId);
        }
        
        const normalizedData = {
            id: data.id,
            from: data.username || from,
            to: data.receiver || to,
            text: data.content ?? data.text ?? '',
            createdAt: data.created_at || data.createdAt,
            file: fileInfo
        };
        // Scroll to bottom when receiving new message via socket
        appendMessage(Number(data.chat_id), normalizedData, true);
    }

    async function handleChatHistoryResponse(data) {
        const {chat_id, partner, messages, hasMore, offset, totalCount} = data;
        const chatId = chat_id || partner;
        setLoadingHistory(false);

        chatMeta.set(chatId, {
            offset: offset || 0,
            hasMore: hasMore || false,
            totalCount: totalCount || 0
        });

        if (!messages || messages.length === 0) {
            if (getActiveChatId() === chatId) {
                chatStore.set(chatId, []);
                renderChatMessages([]);
                setStatus(t('chat.empty'));
            }
            return;
        }

        if (offset === 0) {
            // Load file info for messages with file_id
            const messagesWithFiles = await Promise.all(
                messages.map(async (msg) => {
                    const formatted = toHistoryMessage(msg, chatId);
                    if (formatted.fileId && !formatted.file) {
                        formatted.file = await loadFileInfo(formatted.fileId);
                    }
                    return formatted;
                })
            );
            chatStore.set(chatId, messagesWithFiles.reverse());
            if (getActiveChatId() === chatId) {
                rerenderIfActive(chatId, chatStore.get(chatId));
                setStatus(t('chat.demoHistoryCount', {count: messagesWithFiles.length}));
            }
            return;
        }

        prependMessages(chatId, messages);
    }

    async function handleUnreadMessagesResponse(data) {
        const {messages, chat_id} = data;
        if (!messages || messages.length === 0) {
            return;
        }

        for (const msg of messages) {
            const msgChatId = msg.chat_id || chat_id;
            if (msgChatId) {
                const message = {
                    id: msg.id,
                    chat_id: msgChatId,
                    from: msg.sender,
                    to: msg.receiver,
                    text: msg.text,
                    createdAt: msg.createdAt,
                    file: msg.file || null
                };
                // Load file info if file_id is present but file object is missing
                if (msg.file_id && !msg.file) {
                    message.file = await loadFileInfo(msg.file_id);
                }
                appendMessage(msgChatId, message);
            }
        }
    }

    function forTargetChats(chatId) {
        return chatId ? [[chatId, chatStore.get(chatId) || []]] : chatStore.entries();
    }

    function handleMessageEdited(data) {
        const {messageId, text, editedAt, chat_id} = data;
        for (const [chatId, history] of forTargetChats(chat_id || null)) {
            const msg = history.find(m => m.id === messageId);
            if (!msg) continue;
            msg.text = text;
            msg.editedAt = editedAt;
            if (getActiveChatId() === chatId) {
                renderChatMessages(history, false);
            }
            break;
        }
    }

    function handleMessageDeleted(data) {
        const {messageId, chat_id} = data;
        for (const [chatId, history] of forTargetChats(chat_id || null)) {
            const index = history.findIndex(m => m.id === messageId);
            if (index === -1) continue;
            history.splice(index, 1);
            chatStore.set(chatId, history);
            if (getActiveChatId() === chatId) {
                renderChatMessages(history, false);
            }
            break;
        }
    }

    return {
        appendMessage,
        prependMessages,
        handleIncomingChatMessage,
        handleChatHistoryResponse,
        handleUnreadMessagesResponse,
        handleMessageEdited,
        handleMessageDeleted
    };
}