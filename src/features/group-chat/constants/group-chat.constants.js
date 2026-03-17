/**
 * @fileoverview Константы для групповых чатов и звонков
 *
 * Содержит все константы, используемые в модуле групповых чатов:
 * - Лимиты для валидации
 * - Префиксы для имен комнат
 * - Константы для UI
 * - Таймауты и интервалы
 *
 * @module group-chat/constants
 */

// ============================================================================
// GROUP CHAT CONSTANTS
// ============================================================================

/**
 * Максимальная длина названия группы
 * @constant {number}
 */
export const MAX_GROUP_NAME_LENGTH = 100;

/**
 * Максимальная длина описания группы
 * @constant {number}
 */
export const MAX_GROUP_DESCRIPTION_LENGTH = 500;

/**
 * Максимальное количество участников в группе
 * @constant {number}
 */
export const MAX_GROUP_MEMBERS = 100;

/**
 * Лимит сообщений при загрузке истории
 * @constant {number}
 */
export const MESSAGES_LOAD_LIMIT = 100;

/**
 * Лимит сообщений при пагинации
 * @constant {number}
 */
export const MESSAGES_PAGE_SIZE = 30;

/**
 * Максимальная длина превью сообщения в списке групп
 * @constant {number}
 */
export const MESSAGE_PREVIEW_LENGTH = 30;

// ============================================================================
// GROUP CALL CONSTANTS
// ============================================================================

/**
 * Префикс для имен комнат групповых звонков
 * Формат: group-{groupChatId}-{timestamp}
 *
 * @constant {string}
 * @example
 * // Валидное имя комнаты: group-123-1699999999999
 * const roomName = generateGroupCallRoomName(123); // group-123-1699999999999
 */
export const GROUP_CALL_ROOM_PREFIX = 'group-';

/**
 * Время отображения уведомления о звонке (мс)
 * @constant {number}
 */
export const CALL_NOTIFICATION_TIMEOUT = 30000;

/**
 * Задержка перед скрытием UI элемента (мс)
 * @constant {number}
 */
export const UI_HIDE_DELAY = 100;

/**
 * Таймаут для загрузки истории сообщений (мс)
 * @constant {number}
 */
export const HISTORY_LOAD_TIMEOUT = 10000;

/**
 * Интервал для пинга WebSocket (мс)
 * @constant {number}
 */
export const WS_PING_INTERVAL = 30000;

// ============================================================================
// WEBSOCKET MESSAGE TYPES
// ============================================================================

/**
 * Типы сообщений WebSocket для групповых чатов
 * @constant {Object}
 */
export const WS_MESSAGE_TYPES = {
    // Управление группами
    CREATE_GROUP_CHAT: 'create_group_chat',
    GET_GROUP_CHATS: 'get_group_chats',
    GROUP_CREATED: 'group_created',
    GROUP_CHATS: 'group_chats',

    // Сообщения
    GROUP_CHAT_MESSAGE: 'group_chat_message',
    GROUP_CHAT_HISTORY_REQUEST: 'group_chat_history_request',
    GROUP_CHAT_HISTORY: 'group_chat_history',

    // Участники
    ADD_GROUP_MEMBER: 'add_group_member',
    REMOVE_GROUP_MEMBER: 'remove_group_member',
    GROUP_MEMBER_ADDED: 'group_member_added',
    GROUP_MEMBER_REMOVED: 'group_member_removed',
    GET_GROUP_MEMBERS: 'get_group_members',
    GROUP_MEMBERS: 'group_members',

    // Звонки
    GROUP_CALL_STARTED: 'group_call_started',
    GROUP_CALL_PARTICIPANT_JOINED: 'group_call_participant_joined',
    GROUP_CALL_PARTICIPANT_LEFT: 'group_call_participant_left',
    GROUP_CALL_ENDED: 'group_call_ended',
    GET_ACTIVE_GROUP_CALLS: 'get_active_group_calls',
    ACTIVE_GROUP_CALLS: 'active_group_calls',
    GROUP_CALL_JOINED: 'group_call_joined',
    GROUP_CALL_LEFT: 'group_call_left',
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Генерирует уникальное имя комнаты для группового звонка
 *
 * @param {number} groupChatId - ID группового чата
 * @returns {string} Уникальное имя комнаты в формате group-{id}-{timestamp}
 * @throws {Error} Если groupChatId не валидный
 *
 * @example
 * const roomName = generateGroupCallRoomName(123);
 * // Результат: group-123-1699999999999
 */
export const generateGroupCallRoomName = (groupChatId) => {
    if (typeof groupChatId !== 'number' || groupChatId <= 0) {
        throw new Error('Invalid groupChatId: must be a positive number');
    }
    return `${GROUP_CALL_ROOM_PREFIX}${groupChatId}-${Date.now()}`;
};

/**
 * Проверяет, является ли имя комнаты валидным для группового звонка
 *
 * @param {string} roomName - Имя комнаты для проверки
 * @returns {boolean} true если это имя комнаты группового звонка
 *
 * @example
 * isValidGroupCallRoomName('group-123-1699999999999'); // true
 * isValidGroupCallRoomName('personal-call-456'); // false
 */
export const isValidGroupCallRoomName = (roomName) => {
    if (typeof roomName !== 'string' || !roomName) {
        return false;
    }

    return roomName.startsWith(GROUP_CALL_ROOM_PREFIX);
};

/**
 * Парсит имя комнаты группового звонка и извлекает ID группы
 *
 * @param {string} roomName - Имя комнаты
 * @returns {{groupChatId: number, timestamp: number} | null} Данные комнаты или null
 *
 * @example
 * const parsed = parseGroupCallRoomName('group-123-1699999999999');
 * // { groupChatId: 123, timestamp: 1699999999999 }
 */
export const parseGroupCallRoomName = (roomName) => {
    if (!isValidGroupCallRoomName(roomName)) {
        return null;
    }

    const match = roomName.match(/^group-(\d+)-(\d+)$/);

    if (!match) {
        return null;
    }

    const groupChatId = parseInt(match[1], 10);
    const timestamp = parseInt(match[2], 10);

    if (isNaN(groupChatId) || isNaN(timestamp)) {
        return null;
    }

    return {
        groupChatId,
        timestamp,
    };
};

/**
 * Форматирует размер файла в человекочитаемый формат
 *
 * @param {number} bytes - Размер файла в байтах
 * @returns {string} Форматированная строка (например, "1.5 MB")
 *
 * @example
 * formatFileSize(1024); // "1.0 KB"
 * formatFileSize(1536000); // "1.5 MB"
 */
export const formatFileSize = (bytes) => {
    if (typeof bytes !== 'number' || bytes < 0) {
        return '0 B';
    }

    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
};

/**
 * Проверяет, является ли MIME тип изображением
 *
 * @param {string} mimeType - MIME тип
 * @returns {boolean} true если это изображение
 */
export const isImageType = (mimeType) => {
    return mimeType && mimeType.startsWith('image/');
};

/**
 * Проверяет, является ли MIME тип видео
 *
 * @param {string} mimeType - MIME тип
 * @returns {boolean} true если это видео
 */
export const isVideoType = (mimeType) => {
    return mimeType && mimeType.startsWith('video/');
};

/**
 * Проверяет, является ли MIME тип аудио
 *
 * @param {string} mimeType - MIME тип
 * @returns {boolean} true если это аудио
 */
export const isAudioType = (mimeType) => {
    return mimeType && mimeType.startsWith('audio/');
};
