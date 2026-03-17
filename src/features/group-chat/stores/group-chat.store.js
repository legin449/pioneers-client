/**
 * @fileoverview Store для управления состоянием групповых чатов
 * 
 * Предоставляет класс GroupChatStore для управления:
 * - Списком групповых чатов
 * - Сообщениями групп
 * - Активной группой
 * - Состоянием загрузки
 * 
 * @module group-chat/stores/group-chat.store
 */

/**
 * @typedef {Object} GroupChat
 * @property {number} id - Уникальный ID группы
 * @property {string} name - Название группы
 * @property {string} description - Описание группы
 * @property {string|null} avatarUrl - URL аватара
 * @property {string} ownerId - ID владельца
 * @property {Date} createdAt - Дата создания
 * @property {Date} updatedAt - Дата последнего обновления
 * @property {Array<GroupMember>} members - Список участников
 * @property {string} [lastMessage] - Последнее сообщение
 */

/**
 * @typedef {Object} GroupMember
 * @property {string} username - Имя пользователя
 * @property {string} role - Роль в группе (owner, admin, member)
 * @property {Date} joinedAt - Дата присоединения
 */

/**
 * @typedef {Object} GroupMessage
 * @property {number} id - ID сообщения
 * @property {string} sender - Отправитель
 * @property {number} groupChatId - ID группы
 * @property {string} text - Текст сообщения
 * @property {Date} createdAt - Дата создания
 * @property {FileAttachment|null} file - Файл (опционально)
 */

/**
 * @typedef {Object} FileAttachment
 * @property {number} id - ID файла
 * @property {string} filename - Имя файла на сервере
 * @property {string} originalName - Оригинальное имя файла
 * @property {string} mimeType - MIME тип
 * @property {number} size - Размер в байтах
 */

/**
 * @typedef {Object} GroupChatState
 * @property {Map<number, GroupChat>} groups - Карта групп
 * @property {Map<number, Array<GroupMessage>>} messages - Карта сообщений
 * @property {number|null} activeGroupId - ID активной группы
 * @property {boolean} isLoading - Флаг загрузки
 */

/**
 * Класс для управления состоянием групповых чатов
 * 
 * @class GroupChatStore
 * @example
 * const store = new GroupChatStore();
 * 
 * // Добавить группу
 * store.addGroup({
 *   id: 1,
 *   name: 'Моя группа',
 *   description: 'Описание',
 *   ownerId: 'user123',
 *   createdAt: new Date(),
 *   updatedAt: new Date(),
 *   members: []
 * });
 * 
 * // Получить группу
 * const group = store.getGroup(1);
 * 
 * // Подписаться на изменения
 * const unsubscribe = store.subscribe((state) => {
 *   console.log('State changed:', state);
 * });
 */
export class GroupChatStore {
    /**
     * Создает экземпляр GroupChatStore
     */
    constructor() {
        /**
         * Карта групповых чатов
         * @type {Map<number, GroupChat>}
         * @private
         */
        this.groups = new Map();

        /**
         * Карта сообщений для каждой группы
         * @type {Map<number, Array<GroupMessage>>}
         * @private
         */
        this.messages = new Map();

        /**
         * ID активного группового чата
         * @type {number|null}
         * @private
         */
        this.activeGroupId = null;

        /**
         * Флаг загрузки истории
         * @type {boolean}
         * @private
         */
        this.isLoading = false;

        /**
         * Подписчики на изменения состояния
         * @type {Set<Function>}
         * @private
         */
        this.subscribers = new Set();
    }

    // ============================================================================
    // SUBSCRIPTIONS
    // ============================================================================

    /**
     * Подписывается на изменения состояния
     * 
     * @param {Function} callback - Функция, вызываемая при изменении состояния
     * @returns {Function} Функция для отмены подписки
     * 
     * @example
     * const unsubscribe = store.subscribe((state) => {
     *   console.log('Groups:', state.groups);
     * });
     * 
     * // Позже отменить подписку
     * unsubscribe();
     */
    subscribe(callback) {
        if (typeof callback !== 'function') {
            console.error('GroupChatStore.subscribe: callback must be a function');
            return () => {};
        }

        this.subscribers.add(callback);

        // Возвращаем функцию для отмены подписки
        return () => {
            this.subscribers.delete(callback);
        };
    }

    /**
     * Уведомляет всех подписчиков об изменении состояния
     * @private
     */
    notify() {
        const state = this.getState();

        this.subscribers.forEach((callback) => {
            try {
                callback(state);
            } catch (error) {
                console.error('GroupChatStore subscriber error:', error);
            }
        });
    }

    // ============================================================================
    // STATE GETTERS
    // ============================================================================

    /**
     * Возвращает текущее состояние
     * 
     * @returns {GroupChatState} Текущее состояние
     * 
     * @example
     * const state = store.getState();
     * console.log('Groups count:', state.groups.size);
     */
    getState() {
        return {
            groups: new Map(this.groups),
            messages: new Map(this.messages),
            activeGroupId: this.activeGroupId,
            isLoading: this.isLoading
        };
    }

    /**
     * Возвращает группу по ID
     * 
     * @param {number} groupId - ID группы
     * @returns {GroupChat|undefined} Группа или undefined
     * 
     * @example
     * const group = store.getGroup(1);
     * if (group) {
     *   console.log('Group name:', group.name);
     * }
     */
    getGroup(groupId) {
        return this.groups.get(groupId);
    }

    /**
     * Возвращает все группы
     * 
     * @returns {Array<GroupChat>} Массив групп
     * 
     * @example
     * const groups = store.getAllGroups();
     * groups.forEach(group => console.log(group.name));
     */
    getAllGroups() {
        return Array.from(this.groups.values());
    }

    /**
     * Возвращает сообщения группы
     * 
     * @param {number} groupId - ID группы
     * @returns {Array<GroupMessage>} Массив сообщений
     * 
     * @example
     * const messages = store.getMessages(1);
     * messages.forEach(msg => console.log(msg.text));
     */
    getMessages(groupId) {
        return this.messages.get(groupId) || [];
    }

    /**
     * Возвращает ID активной группы
     * 
     * @returns {number|null} ID активной группы или null
     */
    getActiveGroupId() {
        return this.activeGroupId;
    }

    /**
     * Возвращает активную группу
     * 
     * @returns {GroupChat|null} Активная группа или null
     */
    getActiveGroup() {
        if (this.activeGroupId === null) {
            return null;
        }

        return this.groups.get(this.activeGroupId) || null;
    }

    /**
     * Проверяет, есть ли активная группа
     * 
     * @returns {boolean} true если есть активная группа
     */
    hasActiveGroup() {
        return this.activeGroupId !== null && this.groups.has(this.activeGroupId);
    }

    /**
     * Возвращает флаг загрузки
     * 
     * @returns {boolean} true если идет загрузка
     */
    isLoadingHistory() {
        return this.isLoading;
    }

    // ============================================================================
    // STATE SETTERS
    // ============================================================================

    /**
     * Добавляет группу
     * 
     * @param {GroupChat} group - Данные группы
     * @returns {boolean} true если группа добавлена
     * 
     * @example
     * store.addGroup({
     *   id: 1,
     *   name: 'Моя группа',
     *   ownerId: 'user123',
     *   createdAt: new Date(),
     *   updatedAt: new Date(),
     *   members: []
     * });
     */
    addGroup(group) {
        if (!group || typeof group !== 'object') {
            console.error('GroupChatStore.addGroup: group must be an object');
            return false;
        }

        if (!group.id || typeof group.id !== 'number') {
            console.error('GroupChatStore.addGroup: group.id must be a number');
            return false;
        }

        // Нормализуем данные группы
        const normalizedGroup = {
            id: group.id,
            name: group.name || '',
            description: group.description || '',
            avatarUrl: group.avatarUrl || null,
            ownerId: group.ownerId || '',
            createdAt: group.createdAt instanceof Date ? group.createdAt : new Date(group.createdAt),
            updatedAt: group.updatedAt instanceof Date ? group.updatedAt : new Date(group.updatedAt),
            members: Array.isArray(group.members) ? group.members : [],
            lastMessage: group.lastMessage || ''
        };

        this.groups.set(normalizedGroup.id, normalizedGroup);
        this.notify();

        return true;
    }

    /**
     * Устанавливает все группы
     * 
     * @param {Array<GroupChat>} groups - Массив групп
     * @returns {boolean} true если группы установлены
     * 
     * @example
     * store.setGroups([
     *   { id: 1, name: 'Группа 1', ... },
     *   { id: 2, name: 'Группа 2', ... }
     * ]);
     */
    setGroups(groups) {
        if (!Array.isArray(groups)) {
            console.error('GroupChatStore.setGroups: groups must be an array');
            return false;
        }

        // Очищаем старые группы
        this.groups.clear();

        // Добавляем новые группы
        groups.forEach((group) => {
            this.addGroup(group);
        });

        return true;
    }

    /**
     * Обновляет группу
     * 
     * @param {number} groupId - ID группы
     * @param {Object} updates - Обновления
     * @returns {boolean} true если группа обновлена
     * 
     * @example
     * store.updateGroup(1, { name: 'Новое название', description: 'Новое описание' });
     */
    updateGroup(groupId, updates) {
        const group = this.groups.get(groupId);

        if (!group) {
            console.warn(`GroupChatStore.updateGroup: group ${groupId} not found`);
            return false;
        }

        // Обновляем только разрешенные поля
        const allowedFields = ['name', 'description', 'avatarUrl', 'members', 'lastMessage'];

        allowedFields.forEach((field) => {
            if (updates[field] !== undefined) {
                group[field] = updates[field];
            }
        });

        group.updatedAt = new Date();
        this.notify();

        return true;
    }

    /**
     * Удаляет группу
     * 
     * @param {number} groupId - ID группы
     * @returns {boolean} true если группа удалена
     */
    removeGroup(groupId) {
        if (!this.groups.has(groupId)) {
            return false;
        }

        this.groups.delete(groupId);
        this.messages.delete(groupId);

        // Если удаляем активную группу, сбрасываем activeGroupId
        if (this.activeGroupId === groupId) {
            this.activeGroupId = null;
        }

        this.notify();

        return true;
    }

    /**
     * Устанавливает активную группу
     * 
     * @param {number|null} groupId - ID группы или null
     * @returns {boolean} true если группа установлена
     * 
     * @example
     * store.setActiveGroup(1);
     * console.log(store.getActiveGroup());
     */
    setActiveGroup(groupId) {
        if (groupId !== null && !this.groups.has(groupId)) {
            console.warn(`GroupChatStore.setActiveGroup: group ${groupId} not found`);
            return false;
        }

        this.activeGroupId = groupId;
        this.notify();

        return true;
    }

    /**
     * Сбрасывает активную группу
     */
    clearActiveGroup() {
        this.activeGroupId = null;
        this.notify();
    }

    // ============================================================================
    // MESSAGES
    // ============================================================================

    /**
     * Добавляет сообщение в группу
     * 
     * @param {number} groupId - ID группы
     * @param {GroupMessage} message - Сообщение
     * @returns {boolean} true если сообщение добавлено
     * 
     * @example
     * store.addMessage(1, {
     *   id: 1,
     *   sender: 'user123',
     *   groupChatId: 1,
     *   text: 'Привет!',
     *   createdAt: new Date()
     * });
     */
    addMessage(groupId, message) {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupChatStore.addMessage: groupId must be a number');
            return false;
        }

        if (!message || typeof message !== 'object') {
            console.error('GroupChatStore.addMessage: message must be an object');
            return false;
        }

        // Получаем или создаем массив сообщений для группы
        if (!this.messages.has(groupId)) {
            this.messages.set(groupId, []);
        }

        const messages = this.messages.get(groupId);

        // Нормализуем сообщение
        const normalizedMessage = {
            id: message.id,
            sender: message.sender || '',
            groupChatId: groupId,
            text: message.text || '',
            createdAt: message.createdAt instanceof Date ? message.createdAt : new Date(message.createdAt),
            file: message.file || null
        };

        // Проверяем, нет ли уже этого сообщения
        const exists = messages.some((msg) => msg.id === normalizedMessage.id);

        if (!exists) {
            messages.push(normalizedMessage);
            messages.sort((a, b) => a.createdAt - b.createdAt);

            // Обновляем последнее сообщение в группе
            this.updateGroup(groupId, { lastMessage: normalizedMessage.text });
        }

        this.notify();

        return true;
    }

    /**
     * Устанавливает сообщения для группы
     * 
     * @param {number} groupId - ID группы
     * @param {Array<GroupMessage>} messages - Массив сообщений
     * @returns {boolean} true если сообщения установлены
     */
    setMessages(groupId, messages) {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupChatStore.setMessages: groupId must be a number');
            return false;
        }

        if (!Array.isArray(messages)) {
            console.error('GroupChatStore.setMessages: messages must be an array');
            return false;
        }

        // Нормализуем сообщения
        const normalizedMessages = messages.map((msg) => ({
            id: msg.id,
            sender: msg.sender || '',
            groupChatId: groupId,
            text: msg.text || '',
            createdAt: msg.createdAt instanceof Date ? msg.createdAt : new Date(msg.createdAt),
            file: msg.file || null
        }));

        // Сортируем по дате
        normalizedMessages.sort((a, b) => a.createdAt - b.createdAt);

        this.messages.set(groupId, normalizedMessages);
        this.notify();

        return true;
    }

    /**
     * Устанавливает флаг загрузки
     * 
     * @param {boolean} isLoading - Флаг загрузки
     */
    setLoading(isLoading) {
        this.isLoading = Boolean(isLoading);
        this.notify();
    }

    // ============================================================================
    // MEMBERS
    // ============================================================================

    /**
     * Добавляет участника в группу
     * 
     * @param {number} groupId - ID группы
     * @param {GroupMember} member - Участник
     * @returns {boolean} true если участник добавлен
     */
    addMember(groupId, member) {
        const group = this.groups.get(groupId);

        if (!group) {
            console.warn(`GroupChatStore.addMember: group ${groupId} not found`);
            return false;
        }

        if (!group.members) {
            group.members = [];
        }

        // Проверяем, нет ли уже этого участника
        const exists = group.members.some((m) => m.username === member.username);

        if (!exists) {
            group.members.push({
                username: member.username || '',
                role: member.role || 'member',
                joinedAt: member.joinedAt instanceof Date ? member.joinedAt : new Date()
            });

            this.notify();
        }

        return true;
    }

    /**
     * Удаляет участника из группы
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если участник удален
     */
    removeMember(groupId, username) {
        const group = this.groups.get(groupId);

        if (!group || !group.members) {
            return false;
        }

        const index = group.members.findIndex((m) => m.username === username);

        if (index !== -1) {
            group.members.splice(index, 1);
            this.notify();
        }

        return true;
    }

    // ============================================================================
    // UTILITY
    // ============================================================================

    /**
     * Очищает все данные
     */
    clear() {
        this.groups.clear();
        this.messages.clear();
        this.activeGroupId = null;
        this.isLoading = false;
        this.notify();
    }

    /**
     * Возвращает количество групп
     * 
     * @returns {number} Количество групп
     */
    getGroupsCount() {
        return this.groups.size;
    }

    /**
     * Возвращает количество сообщений в группе
     * 
     * @param {number} groupId - ID группы
     * @returns {number} Количество сообщений
     */
    getMessagesCount(groupId) {
        const messages = this.messages.get(groupId);
        return messages ? messages.length : 0;
    }

    /**
     * Проверяет, существует ли группа
     * 
     * @param {number} groupId - ID группы
     * @returns {boolean} true если группа существует
     */
    hasGroup(groupId) {
        return this.groups.has(groupId);
    }
}

// Создаем singleton экземпляр
/**
 * Singleton экземпляр GroupChatStore
 * @type {GroupChatStore}
 */
export const groupChatStore = new GroupChatStore();
