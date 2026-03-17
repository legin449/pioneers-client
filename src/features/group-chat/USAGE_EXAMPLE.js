/**
 * @fileoverview Пример использования модуля групповых чатов
 * 
 * Этот файл демонстрирует, как использовать новую архитектуру
 * групповых чатов в приложении.
 * 
 * @module group-chat/USAGE_EXAMPLE
 */

// ============================================================================
// ИМПОРТ API
// ============================================================================

import {
    // Stores
    groupChatStore,
    groupCallStore,

    // Services
    groupChatService,
    groupCallService,

    // UI Components
    GroupListUI,
    GroupChatUI,

    // Handlers
    handleGroupChatMessage,
    requestGroupChatsOnConnect,

    // Convenience functions
    createGroup,
    sendMessage,
    setActiveGroup,
    getActiveGroup,
    startGroupCall,
    joinGroupCall,
    leaveGroupCall,
    subscribeToGroups,
    subscribeToCalls,

    // Constants
    WS_MESSAGE_TYPES,

    // Utilities
    formatTime,
    escapeHtml
} from './index.js';

import { logger } from '../../utils/logger.js';

const exampleLogger = logger.scope('group-chat-example');

// ============================================================================
// ИНИЦИАЛИЗАЦИЯ
// ============================================================================

/**
 * Инициализирует модуль групповых чатов
 */
function initGroupChat() {
    // Создаем UI компоненты
    const groupListUI = new GroupListUI(document.getElementById('group-list'));

    const groupChatUI = new GroupChatUI(
        document.getElementById('chat-messages'),
        document.getElementById('chat-input'),
        document.getElementById('chat-send')
    );

    // Устанавливаем обработчики
    groupListUI.setOnGroupClick((groupId) => {
        handleGroupClick(groupId, groupChatUI);
    });

    groupChatUI.setOnSendMessage((text) => {
        handleSendMessage(text, groupChatUI);
    });

    // Подписываемся на изменения Store
    subscribeToGroups((state) => {
        exampleLogger.debug('groups-state-changed', state);
        // UI автоматически обновится благодаря подписке в GroupListUI
    });

    subscribeToCalls((state) => {
        exampleLogger.debug('calls-state-changed', state);
        // UI автоматически обновится благодаря подписке в GroupListUI
    });

    // Запрашиваем список групп при подключении
    requestGroupChatsOnConnect();

    return { groupListUI, groupChatUI };
}

// ============================================================================
// ОБРАБОТЧИКИ СОБЫТИЙ
// ============================================================================

/**
 * Обрабатывает клик по группе
 * 
 * @param {number} groupId - ID группы
 * @param {GroupChatUI} groupChatUI - UI компонент чата
 */
function handleGroupClick(groupId, groupChatUI) {
    exampleLogger.info('group-clicked', { groupId });

    // Устанавливаем активную группу
    setActiveGroup(groupId);

    // Получаем сообщения группы
    const messages = groupChatStore.getMessages(groupId);

    // Устанавливаем активную группу в UI
    groupChatUI.setActiveGroup(groupId);
    groupChatUI.setCurrentUsername(getCurrentUsername());

    // Рендерим сообщения
    groupChatUI.renderMessages(messages);
}

/**
 * Обрабатывает отправку сообщения
 * 
 * @param {string} text - Текст сообщения
 * @param {GroupChatUI} groupChatUI - UI компонент чата
 */
function handleSendMessage(text, groupChatUI) {
    const activeGroup = getActiveGroup();

    if (!activeGroup) {
        exampleLogger.warn('no-active-group');
        return;
    }

    exampleLogger.info('send-message', { groupId: activeGroup.id, text });

    // Отправляем сообщение
    const success = sendMessage(activeGroup.id, text);

    if (!success) {
        exampleLogger.error('send-message-failed', { groupId: activeGroup.id });
        // Показать ошибку пользователю
    }
}

// ============================================================================
// WEBSOCKET ИНТЕГРАЦИЯ
// ============================================================================

/**
 * Интеграция с WebSocket
 * 
 * В websocket.js:
 * 
 * import { handleGroupChatMessage } from '../features/group-chat/index.js';
 * 
 * // В функции обработки сообщений
 * switch (message.type) {
 *     case 'group_created':
 *     case 'group_chats':
 *     case 'group_chat_message':
 *     case 'group_chat_history':
 *     case 'group_member_added':
 *     case 'group_member_removed':
 *     case 'group_call_started':
 *     case 'group_call_participant_joined':
 *     case 'group_call_participant_left':
 *     case 'group_call_ended':
 *     case 'active_group_calls':
 *         handleGroupChatMessage(message.type, message.data);
 *         break;
 * }
 */

// ============================================================================
// ПРИМЕРЫ ИСПОЛЬЗОВАНИЯ API
// ============================================================================

/**
 * Пример: Создать группу
 */
function exampleCreateGroup() {
    const name = 'Моя группа';
    const description = 'Описание группы';

    const success = createGroup(name, description);

    if (success) {
        exampleLogger.info('group-created-request', { name, description });
    } else {
        exampleLogger.error('group-create-failed', { name, description });
    }
}

/**
 * Пример: Отправить сообщение
 */
function exampleSendMessage() {
    const groupId = 1;
    const text = 'Привет всем!';

    const success = sendMessage(groupId, text);

    if (success) {
        exampleLogger.info('message-sent', { groupId, text });
    } else {
        exampleLogger.error('message-send-failed', { groupId, text });
    }
}

/**
 * Пример: Начать групповой звонок
 */
async function exampleStartGroupCall() {
    const groupId = 1;

    try {
        const success = await startGroupCall(groupId);

        if (success) {
            exampleLogger.info('call-started', { groupId });
        } else {
            exampleLogger.warn('call-start-failed', { groupId });
        }
    } catch (error) {
        exampleLogger.error('call-start-error', error);
    }
}

/**
 * Пример: Присоединиться к звонку
 */
async function exampleJoinGroupCall() {
    const groupId = 1;

    try {
        const success = await joinGroupCall(groupId);

        if (success) {
            exampleLogger.info('call-joined', { groupId });
        } else {
            exampleLogger.warn('call-join-failed', { groupId });
        }
    } catch (error) {
        exampleLogger.error('call-join-error', error);
    }
}

/**
 * Пример: Покинуть звонок
 */
async function exampleLeaveGroupCall() {
    const groupId = 1;

    try {
        const success = await leaveGroupCall(groupId);

        if (success) {
            exampleLogger.info('call-left', { groupId });
        } else {
            exampleLogger.warn('call-leave-failed', { groupId });
        }
    } catch (error) {
        exampleLogger.error('call-leave-error', error);
    }
}

/**
 * Пример: Подписаться на изменения групп
 */
function exampleSubscribeToGroups() {
    const unsubscribe = subscribeToGroups((state) => {
        console.log('Groups updated:', state.groups);
        console.log('Active group:', state.activeGroupId);
        console.log('Is loading:', state.isLoading);
    });

    // Позже отменить подписку
    // unsubscribe();
}

/**
 * Пример: Получить данные группы
 */
function exampleGetGroupData() {
    // Получить все группы
    const allGroups = groupChatStore.getAllGroups();
    console.log('All groups:', allGroups);

    // Получить активную группу
    const activeGroup = groupChatStore.getActiveGroup();
    console.log('Active group:', activeGroup);

    // Получить сообщения группы
    const groupId = 1;
    const messages = groupChatStore.getMessages(groupId);
    console.log('Messages:', messages);

    // Проверить, есть ли активный звонок
    const hasCall = groupCallStore.hasActiveCall(groupId);
    console.log('Has active call:', hasCall);

    // Получить участников звонка
    const participants = groupCallStore.getParticipants(groupId);
    console.log('Call participants:', participants);
}

// ============================================================================
// УТИЛИТАРНЫЕ ФУНКЦИИ
// ============================================================================

/**
 * Получает имя текущего пользователя
 * 
 * @returns {string} Имя пользователя
 */
function getCurrentUsername() {
    // TODO: Получить из auth-state
    return 'user123';
}

// ============================================================================
// ЭКСПОРТ
// ============================================================================

export {
    initGroupChat,
    handleGroupClick,
    handleSendMessage,
    exampleCreateGroup,
    exampleSendMessage,
    exampleStartGroupCall,
    exampleJoinGroupCall,
    exampleLeaveGroupCall,
    exampleSubscribeToGroups,
    exampleGetGroupData
};
