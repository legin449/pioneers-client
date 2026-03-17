/**
 * @fileoverview Обработчики WebSocket событий для групповых чатов
 * 
 * Предоставляет функции-обработчики для WebSocket событий:
 * - Создание групп
 * - Сообщения групп
 * - Участники групп
 * - Групповые звонки
 * 
 * @module group-chat/handlers/group-chat.handler
 */

import { groupChatService } from '../services/group-chat.service.js';
import { groupCallService } from '../services/group-call.service.js';
import { logger } from '../../../utils/logger.js';

/**
 * Логгер для handlers
 * @type {Logger}
 */
const handlerLogger = logger.scope('group-chat-handler');

/**
 * Карта обработчиков WebSocket событий
 * Ключ - тип сообщения, значение - функция обработчик
 * 
 * @type {Object<string, Function>}
 */
export const groupChatHandlers = {
    /**
     * Обрабатывает создание новой группы
     * 
     * @param {Object} data - Данные группы от сервера
     */
    'group_created': (data) => {
        handlerLogger.debug('group-created', data);
        groupChatService.handleGroupCreated(data);
    },

    /**
     * Обрабатывает получение списка групп
     * 
     * @param {Array} data - Массив групп от сервера
     */
    'group_chats': (data) => {
        handlerLogger.debug('group-chats', { count: data.length });
        groupChatService.handleGroupChats(data);
    },

    /**
     * Обрабатывает новое сообщение в группе
     * 
     * @param {Object} message - Сообщение от сервера
     */
    'group_chat_message': (message) => {
        handlerLogger.debug('group-chat-message', { id: message.data?.id });
        groupChatService.handleGroupChatMessage(message);
    },

    /**
     * Обрабатывает историю сообщений группы
     * 
     * @param {Object} data - Данные истории от сервера
     */
    'group_chat_history': (data) => {
        handlerLogger.debug('group-chat-history', { groupChatId: data.groupChatId });
        groupChatService.handleGroupChatHistory(data);
    },

    /**
     * Обрабатывает добавление участника в группу
     * 
     * @param {Object} data - Данные от сервера
     */
    'group_member_added': (data) => {
        handlerLogger.debug('group-member-added', data);
        groupChatService.handleGroupMemberAdded(data);
    },

    /**
     * Обрабатывает удаление участника из группы
     * 
     * @param {Object} data - Данные от сервера
     */
    'group_member_removed': (data) => {
        handlerLogger.debug('group-member-removed', data);
        groupChatService.handleGroupMemberRemoved(data);
    },

    /**
     * Обрабатывает начало группового звонка
     * 
     * @param {Object} data - Данные от сервера
     */
    'group_call_started': (data) => {
        handlerLogger.debug('group-call-started', data);
        groupCallService.handleCallStarted(data);
    },

    /**
     * Обрабатывает присоединение участника к звонку
     * 
     * @param {Object} data - Данные от сервера
     */
    'group_call_participant_joined': (data) => {
        handlerLogger.debug('group-call-participant-joined', data);
        groupCallService.handleParticipantJoined(data);
    },

    /**
     * Обрабатывает выход участника из звонка
     * 
     * @param {Object} data - Данные от сервера
     */
    'group_call_participant_left': (data) => {
        handlerLogger.debug('group-call-participant-left', data);
        groupCallService.handleParticipantLeft(data);
    },

    /**
     * Обрабатывает завершение группового звонка
     * 
     * @param {Object} data - Данные от сервера
     */
    'group_call_ended': (data) => {
        handlerLogger.debug('group-call-ended', data);
        groupCallService.handleCallEnded(data);
    },

    /**
     * Обрабатывает получение активных звонков
     * 
     * @param {Object} data - Данные от сервера
     */
    'active_group_calls': (data) => {
        handlerLogger.debug('active-group-calls', { count: data.calls?.length });
        groupCallService.handleActiveCalls(data);
    },

    /**
     * Обрабатывает список участников группы
     * 
     * @param {Object} data - Данные от сервера
     */
    'group_members': (data) => {
        handlerLogger.debug('group-members', data);
        // TODO: Реализовать обработку списка участников
    }
};

/**
 * Обрабатывает WebSocket сообщение для групповых чатов
 * 
 * @param {string} type - Тип сообщения
 * @param {Object} data - Данные сообщения
 * @returns {boolean} true если сообщение обработано
 * 
 * @example
 * // В websocket.js
 * import { handleGroupChatMessage } from './handlers/group-chat.handler.js';
 * 
 * case 'group_created':
 *     handleGroupChatMessage('group_created', message.data);
 *     break;
 */
export const handleGroupChatMessage = (type, data) => {
    const handler = groupChatHandlers[type];

    if (typeof handler !== 'function') {
        handlerLogger.warn('unknown-message-type', { type });
        return false;
    }

    try {
        handler(data);
        return true;
    } catch (error) {
        handlerLogger.error('handler-failed', error);
        return false;
    }
};

/**
 * Запрашивает список групп при подключении
 * 
 * @returns {boolean} true если запрос отправлен
 */
export const requestGroupChatsOnConnect = () => {
    handlerLogger.debug('request-group-chats');
    return groupChatService.getAllGroups();
};

/**
 * Запрашивает активные звонки при подключении
 * 
 * @returns {boolean} true если запрос отправлен
 */
export const requestActiveGroupCallsOnConnect = () => {
    handlerLogger.debug('request-active-group-calls');
    return groupCallService.getAllCalls();
};
