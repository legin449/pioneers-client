import { getApiKey, getCaller, getUserId, setUserId } from '../auth/auth-state.js';
import { getApiUrl } from '../../config/server-config.js';

/**
 * Chat ID to username mapping.
 * Key: chat_id (number), Value: { chatId, title, participantUserIds, lastMessage, unreadCount }
 * @type {Map<number, {chatId: number, title: string, participantUserIds: number[], unreadCount: number}>}
 */
export const chatMapping = new Map();

/**
 * User ID to username cache for reverse lookups.
 * @type {Map<number, string>}
 */
export const userIdToUsername = new Map();

/**
 * Fetches all chats for the current user from the API.
 *
 * @returns {Promise<Array<{id: number, title: string, created_at: string, participants: Array<{chat_id: number, user_id: number}>}>>}
 */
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
    console.log('getChats response:', chats);
    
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
    
    console.log('Updated chatMapping:', Array.from(chatMapping.values()));
    return chats;
}

/**
 * Finds a chat by participant user IDs.
 * Useful for 1:1 chats to find existing chat with another user.
 *
 * @param {number[]} participantUserIds - Array of user IDs.
 * @returns {{chatId: number, title: string, participantUserIds: number[], unreadCount: number} | null}
 */
export function findChatByParticipants(participantUserIds) {
    const sortedIds = [...participantUserIds].sort((a, b) => a - b);
    console.log('findChatByParticipants:', { searchingFor: sortedIds, availableChats: Array.from(chatMapping.values()).map(c => ({ id: c.chatId, participants: c.participantUserIds.sort((a, b) => a - b) })) });
    
    for (const [, chat] of chatMapping) {
        const chatSortedIds = [...chat.participantUserIds].sort((a, b) => a - b);
        if (chatSortedIds.length === sortedIds.length &&
            chatSortedIds.every((id, idx) => id === sortedIds[idx])) {
            console.log('findChatByParticipants: MATCH found', chat);
            return chat;
        }
    }
    
    console.log('findChatByParticipants: no match');
    return null;
}

/**
 * Gets chat info by chat ID.
 *
 * @param {number} chatId - Chat ID.
 * @returns {{chatId: number, title: string, participantUserIds: number[], unreadCount: number} | null}
 */
export function getChatById(chatId) {
    return chatMapping.get(chatId) || null;
}

/**
 * Updates unread count for a chat.
 *
 * @param {number} chatId - Chat ID.
 * @param {number} count - New unread count.
 */
export function updateUnreadCount(chatId, count) {
    const chat = chatMapping.get(chatId);
    if (chat) {
        chat.unreadCount = count;
    }
}

/**
 * Creates a new chat with participants.
 *
 * @param {string} title - Chat title.
 * @param {Array<{user_id: number}>} participants - Array of participant user IDs.
 * @returns {Promise<{id?: number, title?: string, created_at?: string, participants?: Array<{chat_id: number, user_id: number}>}>}
 */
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

// TODO: Implement when backend provides chat messages endpoint
// Endpoint: GET /api/v1/getChatMessages?chat_id=<id>&limit=<n>&offset=<n>
// Expected response: { messages: [...], hasMore: boolean, offset: number, totalCount: number }
// /**
//  * Fetches messages for a specific chat.
//  *
//  * @param {number} chatId - Chat ID.
//  * @param {number} limit - Number of messages to fetch.
//  * @param {number} offset - Offset for pagination.
//  * @returns {Promise<Array>}
//  */
// export async function getChatMessages(chatId, limit = 100, offset = 0) {
//     const apiKey = getApiKey();
//     if (!apiKey) {
//         throw new Error('Not authenticated');
//     }
// 
//     const response = await fetch(
//         `${getApiUrl('/api/v1/getChatMessages')}?chat_id=${chatId}&limit=${limit}&offset=${offset}`,
//         {
//             method: 'GET',
//             headers: {
//                 'Authorization': `Bearer ${apiKey}`
//             }
//         }
//     );
// 
//     if (!response.ok) {
//         const errorText = await response.text();
//         throw new Error(`Failed to get chat messages: ${errorText}`);
//     }
// 
//     return response.json();
// }

/**
 * Caches username to userId mapping from getOnline response.
 * Updated by usersPanel when online users are loaded.
 * 
 * @type {Map<string, number>}
 */
export const usernameToUserIdMap = new Map();

/**
 * Resolves username to userId from cached online users.
 * Requires usersPanel to call updateUsernameMapping() after loading online users.
 *
 * @param {string} username - Username to resolve.
 * @returns {number|null} - User ID or null if not found.
 */
export function resolveUserIdByUsername(username) {
    return usernameToUserIdMap.get(username) || null;
}

/**
 * Updates username to userId mapping from online users list.
 * Call this from usersPanel when getOnline returns user_id.
 *
 * @param {Array<{username: string, user_id?: number}>} users - Online users.
 */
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
                console.log('Stored current user ID:', userId, 'for username:', myUsername);
            }
        }
    }
}

/**
 * Sends a message to a chat via HTTP API.
 * Used as primary message sending method.
 *
 * @param {number} chatId - Chat ID.
 * @param {string} text - Message text.
 * @param {number|null} fileId - Optional file ID.
 * @returns {Promise<Object>}
 */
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

/**
 * Loads chats list from API and populates the chat mapping.
 * Call this on app initialization to sync chats with backend.
 *
 * @returns {Promise<Array>} - Array of chats from API.
 */
export async function loadChatsList() {
    try {
        const chats = await getChats();
        console.log('Loaded chats:', chats.length);
        return chats;
    } catch (error) {
        console.error('Failed to load chats:', error);
        return [];
    }
}

/**
 * Fetches messages for a specific chat with cursor-based pagination.
 *
 * @param {number} chatId - Chat ID.
 * @param {number|null} cursor - Cursor (message ID) for pagination. null for first page.
 * @param {number} limit - Number of messages to fetch.
 * @param {number} direction - 0 = older messages, 1 = newer messages.
 * @returns {Promise<{messages: Array, cursor: number|null}>}
 */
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

    const result = await response.json();
    console.log('getMessagesCursor response:', result);
    return result;
}
