/**
 * @fileoverview Система логирования для приложения
 * 
 * Предоставляет класс Logger для структурированного логирования:
 * - Уровни логирования (DEBUG, INFO, WARN, ERROR)
 * - Фильтрация по scope
 * - Отправка ошибок в систему мониторинга
 * - Форматирование логов
 * 
 * @module utils/logger
 */

/**
 * Уровни логирования
 * @enum {number}
 */
const LOG_LEVELS = {
    DEBUG: 0,
    INFO: 1,
    WARN: 2,
    ERROR: 3,
    NONE: 4
};

/**
 * Названия уровней логирования
 * @enum {string}
 */
const LOG_LEVEL_NAMES = {
    0: 'DEBUG',
    1: 'INFO',
    2: 'WARN',
    3: 'ERROR'
};

/**
 * Цвета для консоли по уровням
 * @enum {string}
 */
const LOG_COLORS = {
    DEBUG: '\x1b[36m', // Cyan
    INFO: '\x1b[36m', // Cyan
    WARN: '\x1b[33m', // Yellow
    ERROR: '\x1b[31m' // Red
};

/**
 * Сброс цвета консоли
 * @constant {string}
 */
const RESET_COLOR = '\x1b[0m';

/**
 * Класс для структурированного логирования
 * 
 * @class Logger
 * @example
 * // Создать логгер с уровнем DEBUG
 * const logger = new Logger('DEBUG');
 * 
 * // Логировать сообщения
 * logger.debug('group-chat', 'create-group', { name: 'Test' });
 * logger.info('group-chat', 'group-created', { id: 1 });
 * logger.warn('group-chat', 'validation-warning', { field: 'name' });
 * logger.error('group-chat', 'create-failed', error);
 * 
 * // Создать дочерний логгер с фиксированным scope
 * const groupLogger = logger.scope('group-chat');
 * groupLogger.info('group-created', { id: 1 });
 */
export class Logger {
    /**
     * Создает экземпляр Logger
     * 
     * @param {string} [level='INFO'] - Уровень логирования (DEBUG, INFO, WARN, ERROR, NONE)
     * @param {Object} [options={}] - Дополнительные опции
     * @param {boolean} [options.enableColors=true] - Включить цвета в консоли
     * @param {boolean} [options.enableTimestamp=true] - Добавлять timestamp
     * @param {Function} [options.errorHandler] - Функция для обработки ошибок
     */
    constructor(level = 'INFO', options = {}) {
        /**
         * Текущий уровень логирования
         * @type {number}
         * @private
         */
        this.level = LOG_LEVELS[level.toUpperCase()] ?? LOG_LEVELS.INFO;

        /**
         * Включить цвета в консоли
         * @type {boolean}
         * @private
         */
        this.enableColors = options.enableColors !== false;

        /**
         * Добавлять timestamp
         * @type {boolean}
         * @private
         */
        this.enableTimestamp = options.enableTimestamp !== false;

        /**
         * Функция для обработки ошибок (отправка в мониторинг)
         * @type {Function|null}
         * @private
         */
        this.errorHandler = options.errorHandler || null;

        /**
         * Фиксированный scope для дочерних логгеров
         * @type {string|null}
         * @private
         */
        this.fixedScope = null;

        /**
         * Фильтры для scope
         * @type {Set<string>}
         * @private
         */
        this.scopeFilters = new Set();
    }

    // ============================================================================
    // PUBLIC METHODS
    // ============================================================================

    /**
     * Устанавливает уровень логирования
     * 
     * @param {string} level - Уровень логирования (DEBUG, INFO, WARN, ERROR, NONE)
     * @returns {Logger} Этот экземпляр для цепочки вызовов
     * 
     * @example
     * logger.setLevel('DEBUG');
     */
    setLevel(level) {
        const newLevel = LOG_LEVELS[level.toUpperCase()];

        if (newLevel !== undefined) {
            this.level = newLevel;
        }

        return this;
    }

    /**
     * Устанавливает фиксированный scope для всех логов
     * 
     * @param {string} scope - Название scope
     * @returns {Logger} Новый логгер с фиксированным scope
     * 
     * @example
     * const groupLogger = logger.scope('group-chat');
     * groupLogger.info('group-created', { id: 1 });
     */
    scope(scopeName) {
        const childLogger = new Logger(LOG_LEVEL_NAMES[this.level], {
            enableColors: this.enableColors,
            enableTimestamp: this.enableTimestamp,
            errorHandler: this.errorHandler
        });

        childLogger.fixedScope = scopeName;

        return childLogger;
    }

    /**
     * Добавляет фильтр для scope
     * 
     * @param {string} scope - Название scope
     * @returns {Logger} Этот экземпляр для цепочки вызовов
     * 
     * @example
     * // Логировать только group-chat
     * logger.addScopeFilter('group-chat');
     */
    addScopeFilter(scope) {
        this.scopeFilters.add(scope);
        return this;
    }

    /**
     * Удаляет фильтр для scope
     * 
     * @param {string} scope - Название scope
     * @returns {Logger} Этот экземпляр для цепочки вызовов
     */
    removeScopeFilter(scope) {
        this.scopeFilters.delete(scope);
        return this;
    }

    /**
     * Очищает все фильтры scope
     * 
     * @returns {Logger} Этот экземпляр для цепочки вызовов
     */
    clearScopeFilters() {
        this.scopeFilters.clear();
        return this;
    }

    // ============================================================================
    // LOGGING METHODS
    // ============================================================================

    /**
     * Логирует отладочное сообщение (DEBUG)
     * 
     * @param {string} scope - Область (модуль)
     * @param {string} action - Действие
     * @param {Object|string} [data] - Данные для логирования
     * 
     * @example
     * logger.debug('group-chat', 'create-group', { name: 'Test' });
     */
    debug(scope, action, data) {
        this.log(LOG_LEVELS.DEBUG, scope, action, data);
    }

    /**
     * Логирует информационное сообщение (INFO)
     * 
     * @param {string} scope - Область (модуль)
     * @param {string} action - Действие
     * @param {Object|string} [data] - Данные для логирования
     * 
     * @example
     * logger.info('group-chat', 'group-created', { id: 1 });
     */
    info(scope, action, data) {
        this.log(LOG_LEVELS.INFO, scope, action, data);
    }

    /**
     * Логирует предупреждение (WARN)
     * 
     * @param {string} scope - Область (модуль)
     * @param {string} action - Действие
     * @param {Object|string} [data] - Данные для логирования
     * 
     * @example
     * logger.warn('group-chat', 'validation-warning', { field: 'name' });
     */
    warn(scope, action, data) {
        this.log(LOG_LEVELS.WARN, scope, action, data);
    }

    /**
     * Логирует ошибку (ERROR)
     * 
     * @param {string} scope - Область (модуль)
     * @param {string} action - Действие
     * @param {Error|string} [error] - Ошибка или данные
     * 
     * @example
     * logger.error('group-chat', 'create-failed', error);
     */
    error(scope, action, error) {
        this.log(LOG_LEVELS.ERROR, scope, action, error);

        // Отправляем ошибку в систему мониторинга
        this.sendToMonitoring(scope, action, error);
    }

    // ============================================================================
    // PRIVATE METHODS
    // ============================================================================

    /**
     * Основной метод логирования
     * 
     * @param {number} level - Уровень логирования
     * @param {string} scope - Область (модуль)
     * @param {string} action - Действие
     * @param {*} [data] - Данные для логирования
     * @private
     */
    log(level, scope, action, data) {
        // Проверяем уровень
        if (level < this.level) {
            return;
        }

        // Используем фиксированный scope если есть
        const actualScope = this.fixedScope || scope;

        // Проверяем фильтры scope
        if (this.scopeFilters.size > 0 && !this.scopeFilters.has(actualScope)) {
            return;
        }

        // Форматируем сообщение
        const formattedMessage = this.formatMessage(level, actualScope, action, data);

        // Выбираем метод консоли
        const consoleMethod = this.getConsoleMethod(level);

        // Выводим в консоль
        if (this.enableColors && typeof window === 'undefined') {
            // Node.js (Electron main process)
            const color = LOG_COLORS[LOG_LEVEL_NAMES[level]] || '';
            consoleMethod(`${color}${formattedMessage}${RESET_COLOR}`);
        } else {
            // Browser (Electron renderer)
            consoleMethod(formattedMessage);
        }
    }

    /**
     * Форматирует сообщение для логирования
     * 
     * @param {number} level - Уровень логирования
     * @param {string} scope - Область (модуль)
     * @param {string} action - Действие
     * @param {*} [data] - Данные для логирования
     * @returns {string} Форматированное сообщение
     * @private
     */
    formatMessage(level, scope, action, data) {
        const levelName = LOG_LEVEL_NAMES[level] || 'UNKNOWN';
        const timestamp = this.enableTimestamp ? `[${new Date().toISOString()}] ` : '';

        let message = `${timestamp}[${levelName}] [${scope}] ${action}`;

        if (data !== undefined && data !== null) {
            if (data instanceof Error) {
                message += `: ${data.message}`;
                if (data.stack) {
                    message += `\n${data.stack}`;
                }
            } else if (typeof data === 'object') {
                try {
                    message += `: ${JSON.stringify(data, null, 2)}`;
                } catch (e) {
                    message += `: [Object]`;
                }
            } else {
                message += `: ${data}`;
            }
        }

        return message;
    }

    /**
     * Возвращает метод консоли для уровня логирования
     * 
     * @param {number} level - Уровень логирования
     * @returns {Function} Метод консоли
     * @private
     */
    getConsoleMethod(level) {
        switch (level) {
            case LOG_LEVELS.DEBUG:
                return console.debug || console.log;
            case LOG_LEVELS.INFO:
                return console.info || console.log;
            case LOG_LEVELS.WARN:
                return console.warn || console.log;
            case LOG_LEVELS.ERROR:
                return console.error || console.log;
            default:
                return console.log;
        }
    }

    /**
     * Отправляет ошибку в систему мониторинга
     * 
     * @param {string} scope - Область (модуль)
     * @param {string} action - Действие
     * @param {Error|string} [error] - Ошибка
     * @private
     */
    sendToMonitoring(scope, action, error) {
        if (!this.errorHandler) {
            return;
        }

        try {
            const errorData = {
                scope,
                action,
                timestamp: new Date().toISOString(),
                error: error instanceof Error
                    ? { name: error.name, message: error.message, stack: error.stack }
                    : error
            };

            this.errorHandler(errorData);
        } catch (handlerError) {
            // Избегаем рекурсии при ошибке в errorHandler
            console.error('Logger: errorHandler failed:', handlerError);
        }
    }

    // ============================================================================
    // UTILITY METHODS
    // ============================================================================

    /**
     * Создает дочерний логгер с контекстом
     * 
     * @param {string} context - Контекст (например, userId, requestId)
     * @returns {Logger} Дочерний логгер
     * 
     * @example
     * const contextLogger = logger.withContext({ userId: '123' });
     * contextLogger.info('group-chat', 'user-action', { action: 'create' });
     */
    withContext(context) {
        const childLogger = new Logger(LOG_LEVEL_NAMES[this.level], {
            enableColors: this.enableColors,
            enableTimestamp: this.enableTimestamp,
            errorHandler: this.errorHandler
        });

        childLogger.fixedScope = this.fixedScope;
        childLogger.context = { ...context };

        return childLogger;
    }

    /**
     * Включает/выключает логирование
     * 
     * @param {boolean} enabled - Включить или выключить
     * @returns {Logger} Этот экземпляр для цепочки вызовов
     */
    setEnabled(enabled) {
        if (enabled) {
            this.level = LOG_LEVELS.INFO;
        } else {
            this.level = LOG_LEVELS.NONE;
        }

        return this;
    }

    /**
     * Включает production режим (только WARN и ERROR)
     * 
     * @returns {Logger} Этот экземпляр для цепочки вызовов
     */
    enableProduction() {
        this.level = LOG_LEVELS.WARN;
        return this;
    }

    /**
     * Включает development режим (все уровни)
     * 
     * @returns {Logger} Этот экземпляр для цепочки вызовов
     */
    enableDevelopment() {
        this.level = LOG_LEVELS.DEBUG;
        return this;
    }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

/**
 * Определяет уровень логирования по умолчанию
 * 
 * @returns {string} Уровень логирования
 */
function getDefaultLogLevel() {
    // В production режиме логируем только WARN и ERROR
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'production') {
        return 'WARN';
    }

    // В development режиме логируем всё
    return 'DEBUG';
}

/**
 * Singleton экземпляр логгера
 * @type {Logger}
 */
export const logger = new Logger(getDefaultLogLevel());

// ============================================================================
// EXPORTS
// ============================================================================

export { LOG_LEVELS };
