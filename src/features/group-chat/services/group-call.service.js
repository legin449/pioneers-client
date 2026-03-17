/**
 * @fileoverview Service для бизнес-логики групповых звонков
 * 
 * Предоставляет API для:
 * - Управления групповыми звонками
 * - Работы с LiveKit
 * - Управления участниками звонков
 * - WebSocket сигнализации для звонков
 * 
 * @module group-chat/services/group-call.service
 */

import { groupCallStore } from '../stores/group-call.store.js';
import { sendSignalPayload } from '../../presence/signal-transport.js';
import { getCaller } from '../../auth/auth-state.js';
import {
    WS_MESSAGE_TYPES,
    generateGroupCallRoomName,
    isValidGroupCallRoomName,
    parseGroupCallRoomName
} from '../constants/group-chat.constants.js';

/**
 * Класс для бизнес-логики групповых звонков
 * 
 * @class GroupCallService
 * @example
 * const callService = new GroupCallService(groupCallStore, liveKitService);
 * 
 * // Начать звонок
 * await callService.startCall(1);
 * 
 * // Присоединиться к звонку
 * await callService.joinCall(1);
 * 
 * // Завершить звонок
 * await callService.endCall(1);
 */
export class GroupCallService {
    /**
     * Создает экземпляр GroupCallService
     * 
     * @param {GroupCallStore} store - Store для управления состоянием
     */
    constructor(store) {
        /**
         * Store для управления состоянием
         * @type {GroupCallStore}
         * @private
         */
        this.store = store || groupCallStore;

        /**
         * Кэш импорта LiveKit
         * @type {Object|null}
         * @private
         */
        this.livekitModule = null;
    }

    // ============================================================================
    // LIVEKIT MODULE LOADING
    // ============================================================================

    /**
     * Загружает модуль LiveKit (lazy loading)
     * 
     * @returns {Promise<Object>} Модуль LiveKit
     * @private
     */
    async getLiveKitModule() {
        if (!this.livekitModule) {
            this.livekitModule = await import('../../call/livekit.js');
        }
        return this.livekitModule;
    }

    // ============================================================================
    // CALL MANAGEMENT
    // ============================================================================

    /**
     * Начинает групповой звонок
     * 
     * @param {number} groupId - ID группы
     * @returns {Promise<boolean>} true если звонок начат успешно
     * 
     * @example
     * const success = await callService.startCall(1);
     * if (success) {
     *   console.log('Звонок начат');
     * }
     */
    async startCall(groupId) {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupCallService.startCall: groupId must be a number');
            return false;
        }

        try {
            // Проверяем, нет ли уже активного звонка
            if (this.store.hasActiveCall(groupId)) {
                console.warn(`GroupCallService.startCall: call already active for group ${groupId}`);
                return false;
            }

            // Генерируем имя комнаты
            const roomName = generateGroupCallRoomName(groupId);

            // Загружаем LiveKit модуль
            const livekit = await this.getLiveKitModule();

            // Подключаемся к комнате
            const room = await livekit.connectLiveKitRoom({ roomName });

            if (!room) {
                console.error('GroupCallService.startCall: failed to connect to room');
                return false;
            }

            // Сохраняем в Store
            this.store.startCall(groupId, room.name, this.getCurrentUser());

            // Добавляем себя в участники
            this.store.addParticipant(groupId, this.getCurrentUser());

            // Синхронизируем локальный аватар
            const avatar = await import('../../media/avatar.js');
            avatar.syncLocalAvatarTile();

            // Отправляем уведомление на сервер
            sendSignalPayload(WS_MESSAGE_TYPES.GROUP_CALL_STARTED, {
                groupChatId: groupId,
                roomName: room.name
            }, null);

            // Отправляем уведомление о присоединении
            sendSignalPayload(WS_MESSAGE_TYPES.GROUP_CALL_JOINED, {
                groupChatId: groupId
            }, null);

            console.log('GroupCallService.startCall: call started successfully', { groupId, roomName: room.name });

            return true;
        } catch (error) {
            console.error('GroupCallService.startCall: failed to start call', error);
            return false;
        }
    }

    /**
     * Присоединяется к существующему звонку
     * 
     * @param {number} groupId - ID группы
     * @returns {Promise<boolean>} true если присоединение успешно
     * 
     * @example
     * const success = await callService.joinCall(1);
     * if (success) {
     *   console.log('Присоединился к звонку');
     * }
     */
    async joinCall(groupId) {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupCallService.joinCall: groupId must be a number');
            return false;
        }

        try {
            // Получаем данные звонка
            const callData = this.store.getCall(groupId);

            if (!callData || !callData.roomName) {
                console.warn(`GroupCallService.joinCall: no active call for group ${groupId}`);
                return false;
            }

            // Проверяем валидность имени комнаты
            if (!isValidGroupCallRoomName(callData.roomName)) {
                console.error('GroupCallService.joinCall: invalid room name', callData.roomName);
                return false;
            }

            // Загружаем LiveKit модуль
            const livekit = await this.getLiveKitModule();

            // Подключаемся к комнате
            const room = await livekit.connectLiveKitRoom({ roomName: callData.roomName });

            if (!room) {
                console.error('GroupCallService.joinCall: failed to connect to room');
                return false;
            }

            // Обновляем Store
            this.store.startCall(groupId, room.name, callData.startedBy);

            // Добавляем себя в участники
            this.store.addParticipant(groupId, this.getCurrentUser());

            // Синхронизируем локальный аватар
            const avatar = await import('../../media/avatar.js');
            avatar.syncLocalAvatarTile();

            // Отправляем уведомление о присоединении
            sendSignalPayload(WS_MESSAGE_TYPES.GROUP_CALL_JOINED, {
                groupChatId: groupId
            }, null);

            console.log('GroupCallService.joinCall: joined call successfully', { groupId, roomName: room.name });

            return true;
        } catch (error) {
            console.error('GroupCallService.joinCall: failed to join call', error);
            return false;
        }
    }

    /**
     * Завершает групповой звонок (только для владельца)
     * 
     * @param {number} groupId - ID группы
     * @returns {Promise<boolean>} true если звонок завершен успешно
     */
    async endCallForAll(groupId) {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupCallService.endCallForAll: groupId must be a number');
            return false;
        }

        try {
            // Отправляем уведомление на сервер
            sendSignalPayload(WS_MESSAGE_TYPES.GROUP_CALL_ENDED, {
                groupChatId: groupId
            }, null);

            // Отключаемся от LiveKit
            const livekit = await this.getLiveKitModule();

            if (livekit.hasActiveLiveKitCall && livekit.hasActiveLiveKitCall()) {
                await livekit.leaveLiveKitCall('group-call-ended');
            }

            // Очищаем Store
            this.store.endCall(groupId);

            // Очищаем видео потоки
            const { emptyStreams } = await import('../../media/call-controls.js');
            await emptyStreams();

            console.log('GroupCallService.endCallForAll: call ended successfully', { groupId });

            return true;
        } catch (error) {
            console.error('GroupCallService.endCallForAll: failed to end call', error);
            return false;
        }
    }

    /**
     * Покидает групповой звонок
     * 
     * @param {number} groupId - ID группы
     * @returns {Promise<boolean>} true если успешно покинули звонок
     */
    async leaveCall(groupId) {
        if (!groupId || typeof groupId !== 'number') {
            console.error('GroupCallService.leaveCall: groupId must be a number');
            return false;
        }

        try {
            // Удаляем себя из участников
            this.store.removeParticipant(groupId, this.getCurrentUser());

            // Отправляем уведомление на сервер
            sendSignalPayload(WS_MESSAGE_TYPES.GROUP_CALL_LEFT, {
                groupChatId: groupId
            }, null);

            // Отключаемся от LiveKit
            const livekit = await this.getLiveKitModule();

            if (livekit.hasActiveLiveKitCall && livekit.hasActiveLiveKitCall()) {
                await livekit.leaveLiveKitCall('left-group-call');
            }

            // Очищаем видео потоки
            const { emptyStreams } = await import('../../media/call-controls.js');
            await emptyStreams();

            // Если участников не осталось, очищаем звонок
            const participants = this.store.getParticipants(groupId);
            if (participants.length === 0) {
                this.store.endCall(groupId);
            }

            console.log('GroupCallService.leaveCall: left call successfully', { groupId });

            return true;
        } catch (error) {
            console.error('GroupCallService.leaveCall: failed to leave call', error);
            return false;
        }
    }

    // ============================================================================
    // PARTICIPANTS
    // ============================================================================

    /**
     * Добавляет участника в звонок (локально)
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если участник добавлен
     */
    addParticipant(groupId, username) {
        return this.store.addParticipant(groupId, username);
    }

    /**
     * Удаляет участника из звонка (локально)
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если участник удален
     */
    removeParticipant(groupId, username) {
        return this.store.removeParticipant(groupId, username);
    }

    /**
     * Возвращает участников звонка
     * 
     * @param {number} groupId - ID группы
     * @returns {Array<string>} Массив имен участников
     */
    getParticipants(groupId) {
        return this.store.getParticipants(groupId);
    }

    /**
     * Проверяет, участвует ли пользователь в звонке
     * 
     * @param {number} groupId - ID группы
     * @param {string} username - Имя пользователя
     * @returns {boolean} true если пользователь участвует
     */
    isParticipantInCall(groupId, username) {
        return this.store.isParticipantInCall(groupId, username);
    }

    // ============================================================================
    // EVENT HANDLERS (WebSocket callbacks)
    // ============================================================================

    /**
     * Обрабатывает начало звонка (WebSocket event)
     * 
     * @param {Object} data - Данные от сервера
     * @returns {boolean} true если обработано успешно
     */
    handleCallStarted(data) {
        if (!data || !data.groupChatId || !data.roomName) {
            console.error('GroupCallService.handleCallStarted: invalid data');
            return false;
        }

        // Проверяем валидность имени комнаты
        if (!isValidGroupCallRoomName(data.roomName)) {
            console.error('GroupCallService.handleCallStarted: invalid room name', data.roomName);
            return false;
        }

        const { groupChatId, roomName, groupName, caller } = data;

        // Сохраняем данные звонка
        this.store.startCall(groupChatId, roomName, caller);

        // Добавляем звонившего в участники
        if (caller) {
            this.store.addParticipant(groupChatId, caller);
        }

        console.log('GroupCallService.handleCallStarted: call started', { groupChatId, roomName, groupName, caller });

        return true;
    }

    /**
     * Обрабатывает присоединение участника (WebSocket event)
     * 
     * @param {Object} data - Данные от сервера
     * @returns {boolean} true если обработано успешно
     */
    handleParticipantJoined(data) {
        if (!data || !data.groupChatId || !data.username) {
            console.error('GroupCallService.handleParticipantJoined: invalid data');
            return false;
        }

        this.store.addParticipant(data.groupChatId, data.username);

        console.log('GroupCallService.handleParticipantJoined: participant joined', data);

        return true;
    }

    /**
     * Обрабатывает выход участника (WebSocket event)
     * 
     * @param {Object} data - Данные от сервера
     * @returns {boolean} true если обработано успешно
     */
    handleParticipantLeft(data) {
        if (!data || !data.groupChatId || !data.username) {
            console.error('GroupCallService.handleParticipantLeft: invalid data');
            return false;
        }

        this.store.removeParticipant(data.groupChatId, data.username);

        console.log('GroupCallService.handleParticipantLeft: participant left', data);

        return true;
    }

    /**
     * Обрабатывает завершение звонка (WebSocket event)
     * 
     * @param {Object} data - Данные от сервера
     * @returns {Promise<boolean>} true если обработано успешно
     */
    async handleCallEnded(data) {
        if (!data || !data.groupChatId) {
            console.error('GroupCallService.handleCallEnded: invalid data');
            return false;
        }

        const { groupChatId, endedBy } = data;

        // Очищаем Store
        this.store.endCall(groupChatId);

        // Отключаемся от LiveKit если подключены
        try {
            const livekit = await this.getLiveKitModule();

            if (livekit.hasActiveLiveKitCall && livekit.hasActiveLiveKitCall()) {
                await livekit.leaveLiveKitCall('group-call-ended');
            }

            // Очищаем видео потоки
            const { emptyStreams } = await import('../../media/call-controls.js');
            await emptyStreams();
        } catch (error) {
            console.error('GroupCallService.handleCallEnded: failed to cleanup', error);
        }

        console.log('GroupCallService.handleCallEnded: call ended', { groupChatId, endedBy });

        return true;
    }

    /**
     * Обрабатывает получение активных звонков (WebSocket event)
     * 
     * @param {Object} data - Данные от сервера
     * @returns {boolean} true если обработано успешно
     */
    handleActiveCalls(data) {
        if (!data || !Array.isArray(data.calls)) {
            console.error('GroupCallService.handleActiveCalls: invalid data');
            return false;
        }

        // Синхронизируем активные звонки
        data.calls.forEach((call) => {
            if (call && call.groupChatId && call.roomName) {
                this.store.startCall(call.groupChatId, call.roomName, call.startedBy);

                // Синхронизируем участников
                if (Array.isArray(call.participants)) {
                    this.store.syncParticipants(call.groupChatId, call.participants);
                }
            }
        });

        console.log('GroupCallService.handleActiveCalls: active calls synced', data.calls);

        return true;
    }

    // ============================================================================
    // UTILITY
    // ============================================================================

    /**
     * Возвращает текущего пользователя
     * 
     * @returns {string} Имя пользователя
     * @private
     */
    getCurrentUser() {
        return getCaller() || '';
    }

    /**
     * Проверяет, есть ли активный звонок в группе
     * 
     * @param {number} groupId - ID группы
     * @returns {boolean} true если есть активный звонок
     */
    hasActiveCall(groupId) {
        return this.store.hasActiveCall(groupId);
    }

    /**
     * Возвращает данные активного звонка
     * 
     * @param {number} groupId - ID группы
     * @returns {GroupCall|null} Данные звонка или null
     */
    getCall(groupId) {
        return this.store.getCall(groupId);
    }

    /**
     * Возвращает все активные звонки
     * 
     * @returns {Array<{groupId: number, call: GroupCall}>} Массив звонков
     */
    getAllCalls() {
        return this.store.getAllCalls();
    }

    /**
     * Очищает все данные
     */
    clear() {
        this.store.clear();
    }
}

// Создаем singleton экземпляр
/**
 * Singleton экземпляр GroupCallService
 * @type {GroupCallService}
 */
export const groupCallService = new GroupCallService(groupCallStore);
