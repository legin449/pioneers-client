/**
 * @fileoverview Примеры использования системы логирования
 * 
 * @module utils/logger.example
 */

import { logger, Logger, LOG_LEVELS } from './logger.js';

// ============================================================================
// BASIC USAGE
// ============================================================================

// Пример 1: Базовое использование
logger.debug('app', 'init', 'Application started');
logger.info('app', 'user-login', { userId: '123', username: 'john' });
logger.warn('app', 'validation', { field: 'email', error: 'Invalid format' });
logger.error('app', 'database-connection', new Error('Connection failed'));

// ============================================================================
// SCOPED LOGGERS
// ============================================================================

// Пример 2: Создать логгер с фиксированным scope
const groupChatLogger = logger.scope('group-chat');

groupChatLogger.info('group-created', { id: 1, name: 'Test Group' });
groupChatLogger.debug('message-sent', { groupId: 1, text: 'Hello' });
groupChatLogger.warn('validation-warning', { field: 'name' });
groupChatLogger.error('create-failed', new Error('Network error'));

// ============================================================================
// CONTEXT
// ============================================================================

// Пример 3: Логгер с контекстом
const userLogger = logger.withContext({ userId: '123', username: 'john' });
userLogger.info('action', 'User performed action');

// ============================================================================
// CUSTOM INSTANCE
// ============================================================================

// Пример 4: Создать кастомный логгер
const customLogger = new Logger('DEBUG', {
    enableColors: true,
    enableTimestamp: true,
    errorHandler: (errorData) => {
        // Отправка ошибок в систему мониторинга
        console.log('Sending to monitoring:', errorData);
    }
});

customLogger.info('custom', 'test', 'Custom logger test');

// ============================================================================
// FILTERING
// ============================================================================

// Пример 5: Фильтрация по scope
const filteredLogger = new Logger('DEBUG');
filteredLogger.addScopeFilter('group-chat');
filteredLogger.addScopeFilter('websocket');

// Будет логироваться
filteredLogger.info('group-chat', 'test', 'This will be logged');

// НЕ будет логироваться
filteredLogger.info('other-module', 'test', 'This will NOT be logged');

// ============================================================================
// LOG LEVELS
// ============================================================================

// Пример 6: Изменение уровня логирования
logger.setLevel('DEBUG'); // Логировать всё
logger.setLevel('INFO');  // Логировать INFO, WARN, ERROR
logger.setLevel('WARN');  // Логировать только WARN, ERROR
logger.setLevel('ERROR'); // Логировать только ERROR
logger.setLevel('NONE'); // Выключить логирование

// Пример 7: Production режим
logger.enableProduction(); // Только WARN и ERROR

// Пример 8: Development режим
logger.enableDevelopment(); // Все уровни

// ============================================================================
// IN GROUP-CHAT SERVICE
// ============================================================================

/*
// В GroupChatService
import { logger } from '../../utils/logger.js';

const groupChatLogger = logger.scope('group-chat');

class GroupChatService {
    createGroup(name, description = '') {
        const validation = validateGroupData({ name, description });
        
        if (!validation.valid) {
            groupChatLogger.warn('validation-failed', validation.errors);
            return false;
        }
        
        groupChatLogger.debug('create-group', { name, description });
        
        const result = sendSignalPayload('create_group_chat', { name, description }, null);
        
        if (result) {
            groupChatLogger.info('group-created', { name });
        } else {
            groupChatLogger.error('create-failed', 'Failed to send signal');
        }
        
        return result;
    }
}
*/

// ============================================================================
// IN LIVEKIT INTEGRATION
// ============================================================================

/*
// В LiveKit
import { logger } from '../../utils/logger.js';

const livekitLogger = logger.scope('livekit');

async function connectLiveKitRoom(options) {
    livekitLogger.debug('connect', options);
    
    try {
        const room = await Room.connect(options);
        livekitLogger.info('connected', { roomName: room.name });
        return room;
    } catch (error) {
        livekitLogger.error('connection-failed', error);
        throw error;
    }
}
*/

// ============================================================================
// WITH ERROR HANDLER
// ============================================================================

// Пример 9: Обработчик ошибок (отправка в мониторинг)
const productionLogger = new Logger('ERROR', {
    errorHandler: (errorData) => {
        // Отправка в Sentry, LogRocket, и т.д.
        fetch('/api/errors', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(errorData)
        }).catch(console.error);
    }
});

productionLogger.error('critical', 'application-crash', new Error('Out of memory'));
