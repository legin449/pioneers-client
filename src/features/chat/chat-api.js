import { getApiKey, getCaller, getUserId, setUserId } from '../auth/auth-state.js';
import { getApiUrl } from '../../config/server-config.js';

export const chatMapping = new Map();

export const userIdToUsername = new Map();

export async function getChats() {
    const apiKey = getApiKey();
    const username = getCaller();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }

    const response = await fetch(getApiUrl('/api/v1/getChats'), {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({ username })
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to get chats: ${errorText}`);
    }

    const chats = await response.json();
    
    // Update mapping
    chatMapping.clear();
    userIdToUsername.clear();
    
    for (const chat of chats) {
        // API returns: chat_id, chat_title, chat_created_at, chat_participants
        const participants = chat.chat_participants || chat.participants || [];
        const participantUserIds = participants.map(p => p.user_id);
        const chatId = chat.chat_id || chat.id;
        const chatTitle = chat.chat_title || chat.title || 'Chat';
        
        chatMapping.set(chatId, {
            chatId: chatId,
            title: chatTitle,
            participantUserIds,
            unreadCount: 0
        });
    }
    
    return chats;
}

export function findChatByParticipants(participantUserIds) {
    const sortedIds = [...participantUserIds].sort((a, b) => a - b);
    
    for (const [, chat] of chatMapping) {
        const chatSortedIds = [...chat.participantUserIds].sort((a, b) => a - b);
        if (chatSortedIds.length === sortedIds.length &&
            chatSortedIds.every((id, idx) => id === sortedIds[idx])) {
            return chat;
        }
    }
    
    return null;
}

export function getChatById(chatId) {
    return chatMapping.get(chatId) || null;
}

export function updateUnreadCount(chatId, count) {
    const chat = chatMapping.get(chatId);
    if (chat) {
        chat.unreadCount = count;
    }
}

export async function createChat(title, participants) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }

    const response = await fetch(getApiUrl('/api/v1/createChat'), {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            title,
            participants
        })
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to create chat: ${errorText}`);
    }

    const result = await response.json();
    
    // Update mapping if chat was created
    if (result.id) {
        const participantUserIds = participants.map(p => p.user_id);
        chatMapping.set(result.id, {
            chatId: result.id,
            title: result.title || title,
            participantUserIds,
            unreadCount: 0
        });
    }
    
    return result;
}

export const usernameToUserIdMap = new Map();

export function resolveUserIdByUsername(username) {
    return usernameToUserIdMap.get(username) || null;
}

export function updateUsernameMapping(users) {
    const myUsername = getCaller();
    for (const user of users) {
        // user comes from normalizeUsers which has user_id field
        // or from raw data which has id field
        const userId = user.user_id || user.id;
        if (userId && user.username) {
            usernameToUserIdMap.set(user.username, userId);
            // Also store current user's ID for chat operations
            if (user.username === myUsername) {
                setUserId(userId);
            }
        }
    }
}

export async function sendMessageHttp(chatId, text, fileId = null) {
    const apiKey = getApiKey();
    const userId = getUserId();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }

    const body = {
        chat_id: chatId,
        sender_id: userId,
        content: text
    };
    if (fileId !== null) {
        body.file_id = fileId;
    }

    const response = await fetch(getApiUrl('/api/v1/sendMessage'), {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to send message: ${errorText}`);
    }

    const responseText = await response.text();
    return responseText ? JSON.parse(responseText) : { success: true };
}

export async function loadChatsList() {
    try {
        const chats = await getChats();
        return chats;
    } catch (error) {
        console.error('Failed to load chats:', error);
        return [];
    }
}

export async function getMessagesCursor(chatId, cursor = null, limit = 50, direction = 0) {
    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error('Not authenticated');
    }

    const response = await fetch(getApiUrl('/api/v1/getMessages'), {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            chat_id: chatId,
            cursor: cursor,
            limit: limit,
            direction: direction
        })
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to get messages: ${errorText}`);
    }

    return response.json();
}
