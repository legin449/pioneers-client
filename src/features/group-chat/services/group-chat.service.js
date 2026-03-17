/**
 * @fileoverview Service для бизнес-логики групповых чатов
 * 
 * Предоставляет API для:
 * - Создания и управления группами
 * - Отправки и получения сообщений
 * - Управления участниками
 * - Работы с WebSocket сигнализацией
 * 
 * @module group-chat/services/group-chat.service
 */

import { groupChatStore } from '../stores/group-chat.store.js';
import { sendSignalPayload } from '../../presence/signal-transport.js';
import { getCaller } from '../../auth/auth-state.js';
import {
    WS_MESSAGE_TYPES,
    MAX_GROUP_NAME_LENGTH,
    MAX_GROUP_DESCRIPTION_LENGTH,
    validateGroupData,
    validateMessageData,
    validateGroupChatId
} from '../constants/group-chat.constants.js';

/**
 * Класс для бизнес-логики групповых чатов
 * 
 * @class GroupChatService
 * @example
 * const service = new GroupChatService(groupChatStore);
 * 
 * // Создать группу
 * const success = await service.createGroup('Моя группа', 'Описание');
 * 
 * // Отправить сообщение
 * await service.sendMessage(1, 'Привет!');
 * 
 * // Подписаться на изменения
 * service.subscribe((state) => {
 *   console.log('Groups updated:', state.groups);
 * });
 */
export class GroupChatService {
    /**
     * Создает экземпляр GroupChatService
     * 
     * @param {GroupChatStore} store - Store для управления состоянием
     */
    constructor(store) {
        /**
         * Store для управления состоянием
         * @type {GroupChatStore}
         * @private
         */
        this.store = store || groupChatStore;

        /**
         * Подписка на Store
         * @type {Function|null}
         * @private
         */
        this.unsubscribe = null;
    }

    // ============================================================================
    // SUBSCRIPTIONS
    // ============================================================================

    /**
     * Подписывается на изменения состояния
     * 
     * @param {Function} callback - Функция, вызываемая при изменении состояния
     * @returns {Function} Функция для отмены подписки
     */
    subscribe(callback) {
        this.unsubscribe = this.store.subscribe(callback);
        return this.unsubscribe;
    }

    /**
     * Отменяет подписку на изменения состояния
     */
    unsubscribeAll() {
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
        }
    }

    // ============================================================================
    // GROUP MANAGEMENT
    // ============================================================================

    /**
     * Создает новый групповой чат
     * 
     * @param {string} name - Название группы
     * @param {string} [description=''] - Описание группы
     * @returns {boolean} true если запрос отправлен успешно
     * 
     * @example
     * const success = service.createGroup('Моя группа', 'Описание группы');
     * if (success) {
     *   console.log('Запрос на создание отправлен');
     * }
     */
    createGroup(name, description = '') {
        // Валидация данных
        const validation = validateGroupData({ name, description });

        if (!validation.valid) {
            console.error('GroupChatService.createGroup: validation failed', validation.errors);
            return false;
        }

        // Отправляем запрос на сервер
        const result = sendSignalPayload(
            WS_MESSAGE_TYPES.CREATE_GROUP_CHAT,
            { name, description },
            null
        );

        return result;
    }

    /**
     * Запрашивает список всех групповых чатов
     * 
     * @returns {boolean} true если запрос отправлен успешно
     * 
     * @example
     * service.getAllGroups();
     */
    getAllGroups() {
        return sendSignalPayload(WS_MESSAGE_TYPES.GET_GROUP_CHATS, {}, null);
    }

    /**
     * Возвращает группу по ID
     * 
     * @param {number} groupId - ID группы
     * @returns {GroupChat|null} Группа или null
     */
    getGroup(groupId) {
        return this.store.getGroup(groupId);
    }

    /**
     * Возвращает все группы
     * 
     * @returns {Array<GroupChat>} Массив групп
     */
    getAllGroupsLocal() {
        return this.store.getAllGroups();
    }

    /**
     * Возвращает активную группу
     * 
     * @returns {GroupChat|null} Активная группа или null
     */
    getActiveGroup() {
        return this.store.getActiveGroup();
    }

    /**
     * Устанавливает активную группу
     * 
     * @param {number} groupId - ID группы
     * @returns {boolean} true если группа установлена
     */
    setActiveGroup(groupId) {
        return this.store.setActiveGroup(groupId);
    }

    /**
     * Очищает активную группу
     */
    clearActiveGroup() {
        this.store.clearActiveGroup();
    }

    // ============================================================================
    // MESSAGES
    // ============================================================================

    /**
     * Отправляет сообщение в групповой чат
     * 
     * @param {number} groupId - ID группы
     * @param {string} text - Текст сообщения
     * @param {number|null} [fileId=null] - ID файла (опционально)
     * @returns {boolean} true если сообщение отправлено
     * 
     * @example
     * // Отправить текстовое сообщение
     * service.sendMessage(1, 'Привет всем!');
     * 
     * // Отправить сообщение с файлом
     * service.sendMessage(1, 'Вот файл', 123);
     */
    sendMessage(groupId, text, fileId = null) {
        // Валидация
        const validation = validateMessageData({ groupChatId: groupId, text, fileId });

        if (!validation.valid) {
            console.error('GroupChatService.sendMessage: validation failed', validation.errors);
            return false;
        }

        // Проверяем, что группа существует
        if (!this.store.hasGroup(groupId)) {
            console.error(`GroupChatService.sendMessage: group ${groupId} not found`);
            return false;
        }

        // Отправляем сообщение
        const data = { groupChatId: groupId, text };
        if (fileId !== null) {
            data.fileId = fileId;
        }

        return sendSignalPayload(WS_MESSAGE_TYPES.GROUP_CHAT_MESSAGE, data, null);
    }

    /**
     * Запрашивает историю сообщений группы
     * 
     * @param {number} groupId - ID группы
     * @param {number} [limit=100] - Количество сообщений
     * @param {number} [offset=0] - Смещение для пагинации
     * @returns {boolean} true если запрос отправлен успешно
     * 
     * @example
     * // Загрузить последние 100 сообщений
     * service.getMessageHistory(1);
     * 
     * // Загрузить следующие 100 сообщений
     * service.getMessageHistory(1, 100, 100);
     */
    getMessageHistory(groupId, limit = 100, offset = 0) {
        const validation = validateGroupChatId(groupId);

        if (!validation.valid) {
            console.error('GroupChatService.getMessageHistory: validation failed', validation.errors);
            return false;
        }

        return sendSignalPayload(
            WS_MESSAGE_TYPES.GROUP_CHAT_HISTORY_REQUEST,
            { groupChatId: groupId, limit, offset },
            null
        );
    }

    /**
     * Возвращает сообщения группы
     * 
     * @param {number} groupId - ID группы
     * @returns {Array<GroupMessage>} Массив сообщений
     */
    getMessages(groupId) {
        return this.store.getMessages(groupId);
    }

    // ============================================================================
    // MEMBERS
    // ============================================================================

    /**
     * Добавляет участника в группу
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если запрос отправлен успешно
     * 
     * @example
     * service.addMember(1, 'user123');
     */
    addMember(groupId, username) {
        const groupValidation = validateGroupChatId(groupId);

        if (!groupValidation.valid) {
            console.error('GroupChatService.addMember: groupId validation failed', groupValidation.errors);
            return false;
        }

        if (!username || typeof username !== 'string') {
            console.error('GroupChatService.addMember: username must be a string');
            return false;
        }

        return sendSignalPayload(
            WS_MESSAGE_TYPES.ADD_GROUP_MEMBER,
            { groupChatId: groupId, username },
            null
        );
    }

    /**
     * Удаляет участника из группы
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если запрос отправлен успешно
     */
    removeMember(groupId, username) {
        const groupValidation = validateGroupChatId(groupId);

        if (!groupValidation.valid) {
            console.error('GroupChatService.removeMember: groupId validation failed', groupValidation.errors);
            return false;
        }

        if (!username || typeof username !== 'string') {
            console.error('GroupChatService.removeMember: username must be a string');
            return false;
        }

        return sendSignalPayload(
            WS_MESSAGE_TYPES.REMOVE_GROUP_MEMBER,
            { groupChatId: groupId, username },
            null
        );
    }

    /**
     * Запрашивает список участников группы
     * 
     * @param {number} groupId - ID группы
     * @returns {boolean} true если запрос отправлен успешно
     */
    getMembers(groupId) {
        const validation = validateGroupChatId(groupId);

        if (!validation.valid) {
            console.error('GroupChatService.getMembers: validation failed', validation.errors);
            return false;
        }

        return sendSignalPayload(WS_MESSAGE_TYPES.GET_GROUP_MEMBERS, groupId, null);
    }

    // ============================================================================
    // EVENT HANDLERS (WebSocket callbacks)
    // ============================================================================

    /**
     * Обрабатывает создание новой группы (WebSocket event)
     * 
     * @param {Object} data - Данные группы от сервера
     * @returns {boolean} true если группа добавлена
     * 
     * @example
     * // Вызывается из WebSocket обработчика
     * service.handleGroupCreated({
     *   id: 1,
     *   name: 'Моя группа',
     *   ...
     * });
     */
    handleGroupCreated(data) {
        if (!data || typeof data !== 'object') {
            console.error('GroupChatService.handleGroupCreated: invalid data');
            return false;
        }

        return this.store.addGroup({
            id: data.id,
            name: data.name || '',
            description: data.description || '',
            avatarUrl: data.avatarUrl || null,
            ownerId: data.ownerId || '',
            createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
            updatedAt: data.updatedAt ? new Date(data.updatedAt) : new Date(),
            members: data.members || []
        });
    }

    /**
     * Обрабатывает получение списка групп (WebSocket event)
     * 
     * @param {Array} groups - Массив групп от сервера
     * @returns {boolean} true если группы установлены
     */
    handleGroupChats(groups) {
        if (!Array.isArray(groups)) {
            console.error('GroupChatService.handleGroupChats: groups must be an array');
            return false;
        }

        const normalizedGroups = groups.map((group) => ({
            id: group.id,
            name: group.name || '',
            description: group.description || '',
            avatarUrl: group.avatarUrl || null,
            ownerId: group.ownerId || '',
            createdAt: group.createdAt ? new Date(group.createdAt) : new Date(),
            updatedAt: group.updatedAt ? new Date(group.updatedAt) : new Date(),
            members: group.members || []
        }));

        return this.store.setGroups(normalizedGroups);
    }

    /**
     * Обрабатывает получение нового сообщения (WebSocket event)
     * 
     * @param {Object} message - Сообщение от сервера
     * @returns {boolean} true если сообщение добавлено
     */
    handleGroupChatMessage(message) {
        if (!message || !message.data) {
            console.error('GroupChatService.handleGroupChatMessage: invalid message');
            return false;
        }

        const groupChatId = message.data.groupChatId || parseInt(message.receiver, 10);

        if (!groupChatId) {
            console.error('GroupChatService.handleGroupChatMessage: missing groupChatId');
            return false;
        }

        return this.store.addMessage(groupChatId, {
            id: message.data.id,
            sender: message.data.sender || '',
            groupChatId: groupChatId,
            text: message.data.text || '',
            createdAt: message.data.createdAt ? new Date(message.data.createdAt) : new Date(),
            file: message.data.file || null
        });
    }

    /**
     * Обрабатывает получение истории сообщений (WebSocket event)
     * 
     * @param {Object} data - Данные истории от сервера
     * @returns {boolean} true если история установлена
     */
    handleGroupChatHistory(data) {
        if (!data || !data.groupChatId || !Array.isArray(data.messages)) {
            console.error('GroupChatService.handleGroupChatHistory: invalid data');
            return false;
        }

        const normalizedMessages = data.messages.map((msg) => ({
            id: msg.id,
            sender: msg.sender || '',
            groupChatId: data.groupChatId,
            text: msg.text || '',
            createdAt: msg.createdAt ? new Date(msg.createdAt) : new Date(),
            file: msg.file || null
        }));

        this.store.setLoading(false);

        // Если offset = 0, заменяем все сообщения
        // Иначе добавляем новые сообщения в начало
        if (data.offset === 0) {
            return this.store.setMessages(data.groupChatId, normalizedMessages);
        } else {
            // Добавляем старые сообщения в начало
            const existingMessages = this.store.getMessages(data.groupChatId);
            const allMessages = [...normalizedMessages, ...existingMessages];
            return this.store.setMessages(data.groupChatId, allMessages);
        }
    }

    /**
     * Обрабатывает добавление участника (WebSocket event)
     * 
     * @param {Object} data - Данные от сервера
     * @returns {boolean} true если участник добавлен
     */
    handleGroupMemberAdded(data) {
        if (!data || !data.groupChatId || !data.username) {
            console.error('GroupChatService.handleGroupMemberAdded: invalid data');
            return false;
        }

        return this.store.addMember(data.groupChatId, {
            username: data.username,
            role: data.role || 'member',
            joinedAt: data.joinedAt ? new Date(data.joinedAt) : new Date()
        });
    }

    /**
     * Обрабатывает удаление участника (WebSocket event)
     * 
     * @param {Object} data - Данные от сервера
     * @returns {boolean} true если участник удален
     */
    handleGroupMemberRemoved(data) {
        if (!data || !data.groupChatId || !data.username) {
            console.error('GroupChatService.handleGroupMemberRemoved: invalid data');
            return false;
        }

        return this.store.removeMember(data.groupChatId, data.username);
    }

    // ============================================================================
    // UTILITY
    // ============================================================================

    /**
     * Очищает все данные
     */
    clear() {
        this.store.clear();
        this.unsubscribeAll();
    }

    /**
     * Возвращает текущего пользователя
     * 
     * @returns {string} Имя пользователя
     * @private
     */
    getCurrentUser() {
        return getCaller() || '';
    }
}

// Создаем singleton экземпляр
/**
 * Singleton экземпляр GroupChatService
 * @type {GroupChatService}
 */
export const groupChatService = new GroupChatService(groupChatStore);
