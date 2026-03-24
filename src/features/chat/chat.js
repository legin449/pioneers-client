import {getCaller, getUserId} from '../auth/auth-state.js';
import {requestUnreadMessages, uploadFile, getFileUrl, editMessage, deleteMessage, getFileInfoById} from '../presence/signal-transport.js';
import {sendMessageHttp} from './chat-api.js';
import {findChatByParticipants, getChatById, resolveUserIdByUsername, getMessagesCursor} from './chat-api.js';
import {t} from '../../ui/i18n.js';
import {playAppNotificationSound} from '../../ui/audio-notifications.js';
import {parseMarkdown, formatTime, formatFileSize, getFileIcon} from './chat-utils.js';
import {createContextMenu, attachCopyButtons} from './chat-dom-utils.js';
import {createChatFileManager} from './chat-file-preview.js';
import {createChatRecordingManager} from './chat-recording.js';
import {createFileAttachmentRenderer} from './chat-attachments.js';
import {createChatEventHandlers} from './chat-events.js';

const chatTitle = document.getElementById('chat-title');
const chatStatus = document.getElementById('chat-status');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');
const chatAttach = document.getElementById('chat-attach');
const scrollToBottomBtn = document.getElementById('scroll-to-bottom');

const chatStore = new Map();
const chatMeta = new Map();
let activeChatId = null;
let isLoadingHistory = false;

let editingMessageId = null;
let chatInitialized = false;
let pendingFiles = [];

const fileManager = createChatFileManager({
    chatInput,
    t,
    formatFileSize,
    getFileIcon,
    isChatActive: () => Boolean(activeChatId),
    onFilesChanged: (files) => {
        pendingFiles = files;
        updateSendButtonState();
    },
    onUserRemovedAllFiles: () => {
        if (!activeChatId) return;
        const history = chatStore.get(activeChatId) || [];
        chatStatus.textContent = t('chat.demoHistoryCount', {count: history.length});
    },
    setStatus: (text) => {
        chatStatus.textContent = text;
    }
});

const recordingManager = createChatRecordingManager({
    getActiveChatId: () => activeChatId,
    uploadFile,
    sendRecordingMessage: (chatId, fileId) => sendMessageHttp(chatId, '', fileId),
    t,
    setStatus: (text) => {
        chatStatus.textContent = text;
    },
    showUploadProgress: fileManager.showUploadProgress,
    hideUploadProgress: fileManager.hideUploadProgress
});

const {
    appendMessage,
    handleIncomingChatMessage: handleIncomingChatMessageInternal,
    handleChatHistoryResponse: handleChatHistoryResponseInternal,
    handleUnreadMessagesResponse: handleUnreadMessagesResponseInternal,
    handleMessageEdited: handleMessageEditedInternal,
    handleMessageDeleted: handleMessageDeletedInternal
} = createChatEventHandlers({
    chatStore,
    chatMeta,
    getActiveChatId: () => activeChatId,
    setLoadingHistory: (isLoading) => {
        isLoadingHistory = isLoading;
    },
    renderChatMessages,
    setStatus: (text) => {
        chatStatus.textContent = text;
    },
    getCaller,
    playAppNotificationSound,
    t
});

const renderFileAttachment = createFileAttachmentRenderer({
    getFileUrl,
    formatFileSize,
    onImageContextMenu: showImageContextMenu
});

function showMessageContextMenu(e, message) {
    e.preventDefault();
    createContextMenu(e, 'message-context-menu', [
        {
            action: 'edit',
            label: 'Edit',
            onClick: () => startEditingMessage(message)
        },
        {
            action: 'delete',
            label: 'Delete',
            onClick: () => {
                if (confirm('Delete this message?')) {
                    deleteMessageFromChat(message.id, activeChatId);
                }
            }
        }
    ]);
}

function startEditingMessage(message) {
    editingMessageId = message.id;
    chatInput.value = message.text;
    chatInput.focus();
    
    chatSend.innerHTML = '<span>Edit</span>';
    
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

function deleteMessageFromChat(messageId, chatId) {
    deleteMessage(messageId, chatId);
    
    const history = chatStore.get(chatId) || [];
    const index = history.findIndex(m => m.id === messageId);
    if (index !== -1) {
        history.splice(index, 1);
        chatStore.set(chatId, history);
    }
    
    if (activeChatId === chatId) {
        renderChatMessages(history, false);
    }
}

function showImageContextMenu(e, file) {
    e.preventDefault();
    e.stopPropagation();
    createContextMenu(e, 'image-context-menu', [
        {
            action: 'download',
            label: 'Download image',
            onClick: () => downloadFile(file.filename, file.originalName)
        }
    ]);
}

function downloadFile(filename, originalName) {
    const link = document.createElement('a');
    link.href = getFileUrl(filename);
    link.download = originalName;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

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
            const textDiv = document.createElement('div');
            textDiv.className = 'chat-message-text';
            textDiv.innerHTML = parseMarkdown(message.text);
            content.appendChild(textDiv);
        }

        if (message.file) {
            const fileAttachment = renderFileAttachment(message.file);
            content.appendChild(fileAttachment);
            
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
        
        if (isOutgoing) {
            item.addEventListener('contextmenu', (e) => showMessageContextMenu(e, message));
        }
        chatMessages.appendChild(item);
    });

    attachCopyButtons(chatMessages);
    
    // Scroll after DOM has fully updated and layout recalculated
    if (scrollToBottom) {
        // Scroll to the last message element directly
        setTimeout(() => {
            const lastMessage = chatMessages.lastElementChild;
            if (lastMessage) {
                lastMessage.scrollIntoView({ behavior: 'smooth', block: 'end' });
            } else {
                chatMessages.scrollTo({
                    top: chatMessages.scrollHeight,
                    behavior: 'smooth'
                });
            }
        }, 0);
    } else {
        requestAnimationFrame(() => {
            chatMessages.scrollTop = chatMessages.scrollHeight - previousScrollHeight + previousScrollTop;
        });
    }
}

function updateSendButtonState() {
    const hasText = chatInput.value.trim().length > 0;
    const hasFiles = pendingFiles.length > 0;
    chatSend.disabled = !hasText && !hasFiles;
}

function autoResizeTextarea() {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
}

function setChatInputState(enabled) {
    chatInput.disabled = !enabled;
    if (chatAttach) {
        chatAttach.disabled = !enabled;
    }
    recordingManager.setControlsDisabled(!enabled);
    
    if (enabled) {
        chatInput.placeholder = t('chat.messageForUser', {user: activeChatId});
    } else {
        chatInput.placeholder = t('chat.selectInterlocutor');
    }
    
    updateSendButtonState();
}

function toCursorStoredMessage(msg) {
    return {
        id: msg.id,
        chat_id: msg.chat_id,
        from: msg.username || msg.sender,
        sender: msg.username || msg.sender,
        text: msg.content,
        timestamp: new Date(msg.created_at).getTime(),
        fileId: msg.file_id || null
    };
}

function mergeHistory(chatId, messages, mode) {
    const existing = chatStore.get(chatId) || [];
    if (mode === 'replace') {
        chatStore.set(chatId, messages);
        return;
    }
    chatStore.set(chatId, mode === 'prepend' ? [...messages, ...existing] : [...existing, ...messages]);
}

async function loadChatHistory(chatId, limit = 50, cursor = null, direction = 0) {
    if (isLoadingHistory) {
        return;
    }

    isLoadingHistory = true;
    chatStatus.textContent = t('chat.loadingHistory') || 'Loading...';

    try {
        const result = await getMessagesCursor(chatId, cursor, limit, direction);
        
        isLoadingHistory = false;
        
        const messages = result.messages || [];
        const newCursor = result.cursor;
        

        if (messages.length > 0) {
            // Load file info for messages with file_id
            const messagesWithFiles = await Promise.all(
                messages.map(async (msg) => {
                    const formatted = toCursorStoredMessage(msg);
                    if (formatted.fileId && !formatted.file) {
                        try {
                            const fileInfo = await getFileInfoById(formatted.fileId);
                            formatted.file = {
                                id: fileInfo.id,
                                filename: fileInfo.filename,
                                originalName: fileInfo.originalName,
                                mimeType: fileInfo.mimeType,
                                size: fileInfo.size
                            };
                        } catch (e) {
                            console.error('Failed to load file info:', e);
                        }
                    }
                    return formatted;
                })
            );
            
            const formattedMessages = messagesWithFiles.sort((a, b) => a.timestamp - b.timestamp);
            const mergeMode = cursor === null ? 'replace' : (direction === 0 ? 'prepend' : 'append');
            mergeHistory(chatId, formattedMessages, mergeMode);

            const meta = chatMeta.get(chatId) || { offset: 0, hasMore: true, totalCount: 0 };
            chatMeta.set(chatId, {
                ...meta,
                cursor: newCursor,
                hasMore: messages.length === limit && newCursor !== null && newCursor !== 0
            });

            if (activeChatId === chatId) {
                renderChatMessages(chatStore.get(chatId));
                chatStatus.textContent = t('chat.demoHistoryCount', {count: messages.length});
            }
        } else {
            if (activeChatId === chatId) {
                chatStore.set(chatId, []);
                renderChatMessages([]);
                chatStatus.textContent = t('chat.empty');
            }
        }
    } catch (error) {
        isLoadingHistory = false;
        console.error('Failed to load chat history:', error);
        chatStatus.textContent = t('chat.historyLoadError') || 'Failed to load history';
    }
}

async function openChatWithUser(username) {
    if (!username) {
        return;
    }
    console.warn('openChatWithUser is deprecated. Use openChatById or openOrCreateChatByParticipant.');
}

async function openChatById(chatId) {
    activeChatId = chatId ? Number(chatId) : null;

    if (!activeChatId) {
        chatTitle.textContent = t('chat.selectFriend');
        chatStatus.textContent = t('chat.historyPlaceholder');
        setChatInputState(false);
        renderChatMessages([]);
        return;
    }

    const chatInfo = getChatById(activeChatId);
    const chatTitleText = chatInfo?.title || `Chat ${activeChatId}`;
    
    chatTitle.textContent = chatTitleText;
    chatStatus.textContent = t('chat.loadingHistory');
    setChatInputState(true);

    chatMeta.set(activeChatId, {
        offset: 0,
        hasMore: true,
        totalCount: 0
    });

    if (!chatStore.has(activeChatId)) {
        chatStore.set(activeChatId, []);
    }

    await loadChatHistory(activeChatId);
}

async function openOrCreateChatByParticipant(otherUserId) {
    const myUserId = getUserId();
    
    const existingChat = findChatByParticipants([myUserId, otherUserId]);
    
    if (existingChat) {
        await openChatById(existingChat.chatId);
        return existingChat.chatId;
    }
    
    console.warn('Cannot create chat: current user ID not available');
    return null;
}

async function loadMoreMessages() {
    if (!activeChatId || isLoadingHistory) {
        return;
    }

    const meta = chatMeta.get(activeChatId);
    if (!meta || !meta.hasMore) {
        return;
    }

    await loadChatHistory(activeChatId, 50, meta.cursor, 0);
}

function resetComposer() {
    chatInput.value = '';
    autoResizeTextarea();
    updateSendButtonState();
}

function applyLocalEdit(text) {
    const history = chatStore.get(activeChatId) || [];
    const msg = history.find(m => m.id === editingMessageId);
    if (msg) {
        msg.text = text;
        msg.editedAt = new Date().toISOString();
    }
    renderChatMessages(history, false);
    cancelEditing();
}

async function sendPendingFiles(text) {
    try {
        for (let i = 0; i < pendingFiles.length; i++) {
            const file = pendingFiles[i];
            const fileNum = i + 1;
            const totalFiles = pendingFiles.length;
            
            // Show progress for this file
            fileManager.showUploadProgress(file.name, 0);
            chatStatus.textContent = totalFiles > 1 
                ? t('chat.uploadingFileOf')?.replace('{current}', fileNum).replace('{total}', totalFiles) || `Uploading file ${fileNum}/${totalFiles}...`
                : t('chat.uploading') || 'Uploading...';
            
            const uploadedFile = await uploadFile(file, (progress) => {
                fileManager.showUploadProgress(file.name, progress);
            });
            
            await sendMessageHttp(activeChatId, text, uploadedFile.id);
        }
        
        fileManager.hideUploadProgress();
        fileManager.clearPendingFiles();
        return true;
    } catch (error) {
        console.error('Failed to upload files:', error);
        fileManager.hideUploadProgress();
        chatStatus.textContent = t('chat.uploadFailed') || 'Upload failed';
        return false;
    }
}

async function sendCurrentMessage() {
    if (!activeChatId) {
        return;
    }

    const text = chatInput.value.trim();
    const hasFiles = pendingFiles.length > 0;

    if (!text && !hasFiles) {
        return;
    }

    if (editingMessageId !== null) {
        editMessage(editingMessageId, text, activeChatId);
        applyLocalEdit(text);
        return;
    }

    if (!hasFiles) {
        await sendMessageHttp(activeChatId, text, null);
        resetComposer();
        return;
    }

    if (await sendPendingFiles(text)) {
        resetComposer();
    }
}

function openFilePicker() {
    fileManager.openFilePicker();
}
export const handleIncomingChatMessage = handleIncomingChatMessageInternal;
export const handleChatHistoryResponse = handleChatHistoryResponseInternal;
export const handleUnreadMessagesResponse = handleUnreadMessagesResponseInternal;

function updateScrollToBottomButton() {
    if (!scrollToBottomBtn) return;
    
    const isNearBottom = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight < 100;
    
    if (isNearBottom) {
        scrollToBottomBtn.classList.add('hidden');
    } else {
        scrollToBottomBtn.classList.remove('hidden');
    }
}

function onChatMessagesScroll() {
    if (chatMessages.scrollTop < 50 && !isLoadingHistory) {
        loadMoreMessages();
    }
    
    updateScrollToBottomButton();
}

function scrollToBottom() {
    chatMessages.scrollTo({
        top: chatMessages.scrollHeight,
        behavior: 'smooth'
    });
}

function onChatInputKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendCurrentMessage();
    }
}

function onChatInputInput() {
    updateSendButtonState();
    autoResizeTextarea();
}

async function onCalleeSelected(username) {
    if (!username) {
        return;
    }
    
    const userId = resolveUserIdByUsername(username);
    
    if (!userId) {
        console.warn(`onCalleeSelected: userId not found for username ${username}. Make sure user is online.`);
        return;
    }
    
    await openOrCreateChatByParticipant(userId);
}

export function requestInitialUnreadMessages() {
    requestUnreadMessages();
}

export function initChatModule() {
    if (chatInitialized) {
        return;
    }

    chatMessages.addEventListener('scroll', onChatMessagesScroll);
    chatSend.addEventListener('click', sendCurrentMessage);
    chatInput.addEventListener('keydown', onChatInputKeydown);
    chatInput.addEventListener('input', onChatInputInput);

    if (chatAttach) {
        chatAttach.addEventListener('click', openFilePicker);
    }

    if (scrollToBottomBtn) {
        scrollToBottomBtn.addEventListener('click', scrollToBottom);
    }

    recordingManager.initRecordingButtons();
    window.cancelMediaRecording = recordingManager.stopRecordingPreview;
    window.stopAndSendRecording = recordingManager.stopAndSendRecording;

    fileManager.initDragAndDrop();

    setChatInputState(false);
    renderChatMessages([]);
    chatInitialized = true;
}


export const handleMessageEdited = handleMessageEditedInternal;
export const handleMessageDeleted = handleMessageDeletedInternal;

export function getActiveChatId() {
    return activeChatId;
}

export {onCalleeSelected, openChatWithUser, openChatById, openOrCreateChatByParticipant, appendMessage, openFilePicker};
