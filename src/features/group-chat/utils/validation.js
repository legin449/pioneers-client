/**
 * @fileoverview Утилиты для валидации данных групповых чатов
 *
 * Предоставляет функции для валидации:
 * - Данных группы
 * - Сообщений
 * - Участников
 * - Данных звонков
 *
 * @module group-chat/utils/validation
 */

/**
 * Валидирует данные группы при создании
 *
 * @param {Object} groupData - Данные группы
 * @param {string} groupData.name - Название группы
 * @param {string} [groupData.description] - Описание группы
 * @returns {{valid: boolean, errors: Array<string>}} Результат валидации
 *
 * @example
 * const result = validateGroupData({ name: 'Моя группа', description: 'Описание' });
 * if (!result.valid) {
 *   console.error('Ошибки:', result.errors);
 * }
 */
export const validateGroupData = (groupData) => {
    const errors = [];

    if (!groupData || typeof groupData !== 'object') {
        errors.push('Group data is required and must be an object');
        return { valid: false, errors };
    }

    const { name, description } = groupData;

    // Валидация названия
    if (!name || typeof name !== 'string') {
        errors.push('Group name is required and must be a string');
    } else if (name.trim().length === 0) {
        errors.push('Group name cannot be empty');
    } else if (name.length > 100) {
        errors.push('Group name must not exceed 100 characters');
    }

    // Валидация описания (опционально)
    if (description !== undefined && description !== null) {
        if (typeof description !== 'string') {
            errors.push('Group description must be a string');
        } else if (description.length > 500) {
            errors.push('Group description must not exceed 500 characters');
        }
    }

    return {
        valid: errors.length === 0,
        errors,
    };
};

/**
 * Валидирует сообщение перед отправкой
 *
 * @param {Object} messageData - Данные сообщения
 * @param {number} messageData.groupChatId - ID группы
 * @param {string} messageData.text - Текст сообщения
 * @param {number} [messageData.fileId] - ID файла (опционально)
 * @returns {{valid: boolean, errors: Array<string>}} Результат валидации
 *
 * @example
 * const result = validateMessageData({ groupChatId: 123, text: 'Привет!' });
 * if (result.valid) {
 *   sendGroupChatMessage(result.data);
 * }
 */
export const validateMessageData = (messageData) => {
    const errors = [];

    if (!messageData || typeof messageData !== 'object') {
        errors.push('Message data is required and must be an object');
        return { valid: false, errors };
    }

    const { groupChatId, text, fileId } = messageData;

    // Валидация groupChatId
    if (typeof groupChatId !== 'number' || groupChatId <= 0) {
        errors.push('groupChatId must be a positive number');
    }

    // Валидация текста (опционально, если есть fileId)
    if (text !== undefined && text !== null) {
        if (typeof text !== 'string') {
            errors.push('Message text must be a string');
        } else if (text.length > 5000) {
            errors.push('Message text must not exceed 5000 characters');
        }
    } else if (!fileId) {
        errors.push('Either text or fileId is required');
    }

    // Валидация fileId (опционально)
    if (fileId !== undefined && fileId !== null) {
        if (typeof fileId !== 'number' || fileId <= 0) {
            errors.push('fileId must be a positive number');
        }
    }

    return {
        valid: errors.length === 0,
        errors,
    };
};

/**
 * Валидирует участника группы
 *
 * @param {string} username - Имя пользователя
 * @returns {{valid: boolean, errors: Array<string>}} Результат валидации
 *
 * @example
 * const result = validateMember('user123');
 * if (!result.valid) {
 *   console.error('Ошибки:', result.errors);
 * }
 */
export const validateMember = (username) => {
    const errors = [];

    if (!username || typeof username !== 'string') {
        errors.push('Username is required and must be a string');
    } else if (username.trim().length === 0) {
        errors.push('Username cannot be empty');
    } else if (username.length > 50) {
        errors.push('Username must not exceed 50 characters');
    } else if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
        errors.push('Username can only contain letters, numbers, underscores, and hyphens');
    }

    return {
        valid: errors.length === 0,
        errors,
    };
};

/**
 * Валидирует ID группового чата
 *
 * @param {number} groupChatId - ID группового чата
 * @returns {{valid: boolean, errors: Array<string>}} Результат валидации
 *
 * @example
 * const result = validateGroupChatId(123);
 * if (!result.valid) {
 *   throw new Error(result.errors[0]);
 * }
 */
export const validateGroupChatId = (groupChatId) => {
    const errors = [];

    if (typeof groupChatId !== 'number' || groupChatId <= 0) {
        errors.push('groupChatId must be a positive number');
    }

    return {
        valid: errors.length === 0,
        errors,
    };
};

/**
 * Валидирует данные входящего сообщения от сервера
 *
 * @param {Object} message - Входящее сообщение
 * @returns {{valid: boolean, errors: Array<string>, data: Object|null}} Результат валидации
 *
 * @example
 * const result = validateIncomingMessage(message);
 * if (!result.valid) {
 *   console.error('Invalid message:', result.errors);
 *   return;
 * }
 * const { id, sender, text } = result.data;
 */
export const validateIncomingMessage = (message) => {
    const errors = [];

    if (!message || typeof message !== 'object') {
        errors.push('Message is required and must be an object');
        return { valid: false, errors, data: null };
    }

    if (!message.data) {
        errors.push('Message data field is required');
        return { valid: false, errors, data: null };
    }

    const { data } = message;

    // Проверка обязательных полей
    if (!data.id || typeof data.id !== 'number') {
        errors.push('Message id is required and must be a number');
    }

    if (!data.sender || typeof data.sender !== 'string') {
        errors.push('Message sender is required and must be a string');
    }

    if (!data.createdAt) {
        errors.push('Message createdAt is required');
    }

    const groupChatId = data.groupChatId || parseInt(message.receiver, 10);
    if (!groupChatId || groupChatId <= 0) {
        errors.push('Invalid groupChatId');
    }

    if (errors.length > 0) {
        return { valid: false, errors, data: null };
    }

    return {
        valid: true,
        errors: [],
        data: {
            id: data.id,
            sender: data.sender,
            groupChatId: groupChatId,
            text: data.text || '',
            createdAt: new Date(data.createdAt),
            file: data.file || null,
        },
    };
};

/**
 * Валидирует данные группы от сервера
 *
 * @param {Object} group - Данные группы
 * @returns {{valid: boolean, errors: Array<string>, data: Object|null}} Результат валидации
 *
 * @example
 * const result = validateGroupDataFromServer(group);
 * if (!result.valid) {
 *   console.error('Invalid group:', result.errors);
 *   return;
 * }
 */
export const validateGroupDataFromServer = (group) => {
    const errors = [];

    if (!group || typeof group !== 'object') {
        errors.push('Group data is required and must be an object');
        return { valid: false, errors, data: null };
    }

    if (!group.id || typeof group.id !== 'number') {
        errors.push('Group id is required and must be a number');
    }

    if (!group.name || typeof group.name !== 'string') {
        errors.push('Group name is required and must be a string');
    }

    if (!group.ownerId || typeof group.ownerId !== 'string') {
        errors.push('Group ownerId is required and must be a string');
    }

    if (!group.createdAt) {
        errors.push('Group createdAt is required');
    }

    if (errors.length > 0) {
        return { valid: false, errors, data: null };
    }

    return {
        valid: true,
        errors: [],
        data: {
            id: group.id,
            name: group.name,
            description: group.description || '',
            avatarUrl: group.avatarUrl || null,
            ownerId: group.ownerId,
            createdAt: new Date(group.createdAt),
            updatedAt: group.updatedAt ? new Date(group.updatedAt) : new Date(),
            members: group.members || [],
        },
    };
};
