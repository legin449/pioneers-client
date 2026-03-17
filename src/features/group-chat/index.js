/**
 * @fileoverview Главный модуль групповых чатов
 * 
 * Предоставляет публичный API для работы с групповыми чатами:
 * - Управление группами (createGroup, getGroups, setActiveGroup)
 * - Управление сообщениями (sendMessage, getMessageHistory)
 * - Управление участниками (addMember, removeMember)
 * - Групповые звонки (startCall, joinCall, leaveCall)
 * - WebSocket обработчики
 * - UI компоненты
 * 
 * @module group-chat
 * @example
 * // Импорт API
 * import {
 *   createGroup,
 *   sendMessage,
 *   handleGroupChatMessage,
 *   GroupListUI,
 *   GroupChatUI
 * } from './features/group-chat/index.js';
 * 
 * // Создать группу
 * createGroup('Моя группа', 'Описание');
 * 
 * // Отправить сообщение
 * sendMessage(1, 'Привет!');
 * 
 * // Обработать WebSocket событие
 * handleGroupChatMessage('group_created', data);
 * 
 * // Создать UI компонент
 * const groupListUI = new GroupListUI(container);
 */

// ============================================================================
// EXPORTS - STORES
// ============================================================================

export { groupChatStore, GroupChatStore } from './stores/group-chat.store.js';
export { groupCallStore, GroupCallStore } from './stores/group-call.store.js';

// ============================================================================
// EXPORTS - SERVICES
// ============================================================================

export { groupChatService, GroupChatService } from './services/group-chat.service.js';
export { groupCallService, GroupCallService } from './services/group-call.service.js';

// ============================================================================
// EXPORTS - HANDLERS
// ============================================================================

export {
    groupChatHandlers,
    handleGroupChatMessage,
    requestGroupChatsOnConnect,
    requestActiveGroupCallsOnConnect
} from './handlers/group-chat.handler.js';

// ============================================================================
// EXPORTS - UI COMPONENTS
// ============================================================================

export { GroupListUI } from './ui/group-list.ui.js';
export { GroupChatUI } from './ui/group-chat.ui.js';

// ============================================================================
// EXPORTS - CONSTANTS
// ============================================================================

export {
    MAX_GROUP_NAME_LENGTH,
    MAX_GROUP_DESCRIPTION_LENGTH,
    MAX_GROUP_MEMBERS,
    MESSAGES_LOAD_LIMIT,
    MESSAGES_PAGE_SIZE,
    MESSAGE_PREVIEW_LENGTH,
    GROUP_CALL_ROOM_PREFIX,
    CALL_NOTIFICATION_TIMEOUT,
    WS_MESSAGE_TYPES,
    generateGroupCallRoomName,
    isValidGroupCallRoomName,
    parseGroupCallRoomName,
    formatFileSize,
    isImageType,
    isVideoType,
    isAudioType
} from './constants/group-chat.constants.js';

// ============================================================================
// EXPORTS - UTILITIES
// ============================================================================

export {
    validateGroupData,
    validateMessageData,
    validateMember,
    validateGroupChatId,
    validateIncomingMessage,
    validateGroupDataFromServer
} from './utils/validation.js';

export {
    formatTime,
    formatDateTime,
    formatRelativeTime,
    escapeHtml,
    truncateText,
    parseMarkdown,
    getFirstLetter,
    formatMembersCount,
    formatDuration,
    isToday,
    isYesterday
} from './utils/formatting.js';

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Создает новый групповой чат
 * 
 * @param {string} name - Название группы
 * @param {string} [description=''] - Описание группы
 * @returns {boolean} true если запрос отправлен успешно
 */
export const createGroup = (name, description = '') => {
    return groupChatService.createGroup(name, description);
};

/**
 * Запрашивает список всех групповых чатов
 * 
 * @returns {boolean} true если запрос отправлен успешно
 */
export const getGroups = () => {
    return groupChatService.getAllGroups();
};

/**
 * Отправляет сообщение в групповой чат
 * 
 * @param {number} groupId - ID группы
 * @param {string} text - Текст сообщения
 * @param {number|null} [fileId=null] - ID файла (опционально)
 * @returns {boolean} true если сообщение отправлено
 */
export const sendMessage = (groupId, text, fileId = null) => {
    return groupChatService.sendMessage(groupId, text, fileId);
};

/**
 * Устанавливает активную группу
 * 
 * @param {number} groupId - ID группы
 * @returns {boolean} true если группа установлена
 */
export const setActiveGroup = (groupId) => {
    return groupChatService.setActiveGroup(groupId);
};

/**
 * Возвращает активную группу
 * 
 * @returns {GroupChat|null} Активная группа или null
 */
export const getActiveGroup = () => {
    return groupChatService.getActiveGroup();
};

/**
 * Начинает групповой звонок
 * 
 * @param {number} groupId - ID группы
 * @returns {Promise<boolean>} true если звонок начат успешно
 */
export const startGroupCall = async (groupId) => {
    return await groupCallService.startCall(groupId);
};

/**
 * Присоединяется к существующему звонку
 * 
 * @param {number} groupId - ID группы
 * @returns {Promise<boolean>} true если присоединение успешно
 */
export const joinGroupCall = async (groupId) => {
    return await groupCallService.joinCall(groupId);
};

/**
 * Покидает групповой звонок
 * 
 * @param {number} groupId - ID группы
 * @returns {Promise<boolean>} true если успешно покинули звонок
 */
export const leaveGroupCall = async (groupId) => {
    return await groupCallService.leaveCall(groupId);
};

/**
 * Подписывается на изменения состояния групповых чатов
 * 
 * @param {Function} callback - Функция, вызываемая при изменении состояния
 * @returns {Function} Функция для отмены подписки
 */
export const subscribeToGroups = (callback) => {
    return groupChatStore.subscribe(callback);
};

/**
 * Подписывается на изменения состояния звонков
 * 
 * @param {Function} callback - Функция, вызываемая при изменении состояния
 * @returns {Function} Функция для отмены подписки
 */
export const subscribeToCalls = (callback) => {
    return groupCallStore.subscribe(callback);
};
