/**
 * @fileoverview Store для управления состоянием групповых звонков
 * 
 * Предоставляет класс GroupCallStore для управления:
 * - Активными звонками
 * - Участниками звонков
 * - Состоянием подключения
 * 
 * @module group-chat/stores/group-call.store
 */

/**
 * @typedef {Object} GroupCall
 * @property {string} roomName - Имя комнаты LiveKit
 * @property {Date} startedAt - Время начала звонка
 * @property {number} groupId - ID группы
 * @property {string} [startedBy] - Кто начал звонок
 */

/**
 * @typedef {Object} GroupCallState
 * @property {Map<number, GroupCall>} activeCalls - Активные звонки
 * @property {Map<number, Set<string>>} participantsByGroup - Участники по группам
 */

/**
 * Класс для управления состоянием групповых звонков
 * 
 * @class GroupCallStore
 * @example
 * const callStore = new GroupCallStore();
 * 
 * // Начать звонок
 * callStore.startCall(1, 'group-1-1234567890', 'user123');
 * 
 * // Добавить участника
 * callStore.addParticipant(1, 'user456');
 * 
 * // Подписаться на изменения
 * const unsubscribe = callStore.subscribe((state) => {
 *   console.log('Call state changed:', state);
 * });
 */
export class GroupCallStore {
    /**
     * Создает экземпляр GroupCallStore
     */
    constructor() {
        /**
         * Активные групповые звонки
         * @type {Map<number, GroupCall>}
         * @private
         */
        this.activeCalls = new Map();

        /**
         * Участники звонков по группам
         * @type {Map<number, Set<string>>}
         * @private
         */
        this.participantsByGroup = new Map();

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
     */
    subscribe(callback) {
        if (typeof callback !== 'function') {
            console.error('GroupCallStore.subscribe: callback must be a function');
            return () => {};
        }

        this.subscribers.add(callback);
        return () => this.subscribers.delete(callback);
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
                console.error('GroupCallStore subscriber error:', error);
            }
        });
    }

    // ============================================================================
    // STATE GETTERS
    // ============================================================================

    /**
     * Возвращает текущее состояние
     * 
     * @returns {GroupCallState} Текущее состояние
     */
    getState() {
        return {
            activeCalls: new Map(this.activeCalls),
            participantsByGroup: new Map(this.participantsByGroup)
        };
    }

    /**
     * Возвращает активный звонок для группы
     * 
     * @param {number} groupId - ID группы
     * @returns {GroupCall|null} Активный звонок или null
     */
    getCall(groupId) {
        return this.activeCalls.get(groupId) || null;
    }

    /**
     * Возвращает все активные звонки
     * 
     * @returns {Array<{groupId: number, call: GroupCall}>} Массив звонков
     */
    getAllCalls() {
        const calls = [];

        this.activeCalls.forEach((call, groupId) => {
            calls.push({ groupId, call });
        });

        return calls;
    }

    /**
     * Возвращает участников звонка группы
     * 
     * @param {number} groupId - ID группы
     * @returns {Array<string>} Массив имен участников
     */
    getParticipants(groupId) {
        const participants = this.participantsByGroup.get(groupId);
        return participants ? Array.from(participants) : [];
    }

    /**
     * Возвращает количество участников в звонке
     * 
     * @param {number} groupId - ID группы
     * @returns {number} Количество участников
     */
    getParticipantsCount(groupId) {
        const participants = this.participantsByGroup.get(groupId);
        return participants ? participants.size : 0;
    }

    /**
     * Проверяет, есть ли активный звонок в группе
     * 
     * @param {number} groupId - ID группы
     * @returns {boolean} true если есть активный звонок
     */
    hasActiveCall(groupId) {
        return this.activeCalls.has(groupId);
    }

    /**
     * Проверяет, участвует ли пользователь в звонке
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если пользователь участвует
     */
    isParticipantInCall(groupId, username) {
        const participants = this.participantsByGroup.get(groupId);
        return participants ? participants.has(username) : false;
    }

    // ============================================================================
    // STATE SETTERS
    // ============================================================================

    /**
     * Начинает групповой звонок
     * 
     * @param {number} groupId - ID группы
     * @param {string} roomName - Имя комнаты LiveKit
     * @param {string} [startedBy] - Кто начал звонок
     * @returns {boolean} true если звонок начат
     * 
     * @example
     * callStore.startCall(1, 'group-1-1234567890', 'user123');
     */
    startCall(groupId, roomName, startedBy = '') {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupCallStore.startCall: groupId must be a number');
            return false;
        }

        if (!roomName || typeof roomName !== 'string') {
            console.error('GroupCallStore.startCall: roomName must be a string');
            return false;
        }

        const call = {
            roomName,
            startedAt: new Date(),
            groupId,
            startedBy: startedBy || ''
        };

        this.activeCalls.set(groupId, call);

        // Инициализируем пустой Set участников
        if (!this.participantsByGroup.has(groupId)) {
            this.participantsByGroup.set(groupId, new Set());
        }

        this.notify();

        return true;
    }

    /**
     * Завершает групповой звонок
     * 
     * @param {number} groupId - ID группы
     * @returns {boolean} true если звонок завершен
     */
    endCall(groupId) {
        if (!this.activeCalls.has(groupId)) {
            return false;
        }

        this.activeCalls.delete(groupId);
        this.participantsByGroup.delete(groupId);

        this.notify();

        return true;
    }

    /**
     * Добавляет участника в звонок
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если участник добавлен
     * 
     * @example
     * callStore.addParticipant(1, 'user456');
     */
    addParticipant(groupId, username) {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupCallStore.addParticipant: groupId must be a number');
            return false;
        }

        if (!username || typeof username !== 'string') {
            console.error('GroupCallStore.addParticipant: username must be a string');
            return false;
        }

        // Инициализируем Set если его нет
        if (!this.participantsByGroup.has(groupId)) {
            this.participantsByGroup.set(groupId, new Set());
        }

        const participants = this.participantsByGroup.get(groupId);
        const isNew = !participants.has(username);

        if (isNew) {
            participants.add(username);
            this.notify();
        }

        return isNew;
    }

    /**
     * Удаляет участника из звонка
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если участник удален
     */
    removeParticipant(groupId, username) {
        const participants = this.participantsByGroup.get(groupId);

        if (!participants) {
            return false;
        }

        const existed = participants.delete(username);

        // Если участников не осталось, очищаем звонок
        if (participants.size === 0) {
            this.participantsByGroup.delete(groupId);

            // Если нет активного звонка, удаляем и его
            if (!this.activeCalls.has(groupId)) {
                this.activeCalls.delete(groupId);
            }
        }

        if (existed) {
            this.notify();
        }

        return existed;
    }

    /**
     * Обновляет данные звонка
     * 
     * @param {number} groupId - ID группы
     * @param {Object} updates - Обновления
     * @returns {boolean} true если звонок обновлен
     */
    updateCall(groupId, updates) {
        const call = this.activeCalls.get(groupId);

        if (!call) {
            return false;
        }

        // Обновляем только разрешенные поля
        const allowedFields = ['roomName', 'startedBy'];

        allowedFields.forEach((field) => {
            if (updates[field] !== undefined) {
                call[field] = updates[field];
            }
        });

        this.notify();

        return true;
    }

    /**
     * Синхронизирует участников с сервером
     * 
     * @param {number} groupId - ID группы
     * @param {Array<string>} participants - Массив участников
     */
    syncParticipants(groupId, participants) {
        if (!groupId || typeof groupId !== 'number') {
            return;
        }

        if (!Array.isArray(participants)) {
            return;
        }

        this.participantsByGroup.set(groupId, new Set(participants));
        this.notify();
    }

    // ============================================================================
    // UTILITY
    // ============================================================================

    /**
     * Очищает все данные
     */
    clear() {
        this.activeCalls.clear();
        this.participantsByGroup.clear();
        this.notify();
    }

    /**
     * Возвращает количество активных звонков
     * 
     * @returns {number} Количество активных звонков
     */
    getCallsCount() {
        return this.activeCalls.size;
    }

    /**
     * Возвращает общее количество участников во всех звонках
     * 
     * @returns {number} Общее количество участников
     */
    getTotalParticipantsCount() {
        let total = 0;

        this.participantsByGroup.forEach((participants) => {
            total += participants.size;
        });

        return total;
    }

    /**
     * Проверяет, есть ли вообще активные звонки
     * 
     * @returns {boolean} true если есть активные звонки
     */
    hasAnyActiveCalls() {
        return this.activeCalls.size > 0;
    }
}

// Создаем singleton экземпляр
/**
 * Singleton экземпляр GroupCallStore
 * @type {GroupCallStore}
 */
export const groupCallStore = new GroupCallStore();
