/**
 * @fileoverview Утилиты для форматирования данных групповых чатов
 *
 * Предоставляет функции для форматирования:
 * - Дат и времени
 * - Размера файлов
 * - Текста сообщений
 * - HTML экранирования
 *
 * @module group-chat/utils/formatting
 */

/**
 * Форматирует timestamp в строку времени (HH:mm)
 *
 * @param {number|string|Date} timestamp - Входной timestamp
 * @returns {string} Форматированная строка времени
 *
 * @example
 * formatTime(new Date()); // "18:45"
 * formatTime(1699999999999); // "18:45"
 * formatTime('2024-01-01T18:45:00'); // "18:45"
 */
export const formatTime = (timestamp) => {
    const date = new Date(timestamp);

    if (isNaN(date.getTime())) {
        return '00:00';
    }

    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');

    return `${hours}:${minutes}`;
};

/**
 * Форматирует timestamp в строку даты и времени (DD.MM.YYYY HH:mm)
 *
 * @param {number|string|Date} timestamp - Входной timestamp
 * @returns {string} Форматированная строка даты и времени
 *
 * @example
 * formatDateTime(new Date()); // "17.03.2024 18:45"
 */
export const formatDateTime = (timestamp) => {
    const date = new Date(timestamp);

    if (isNaN(date.getTime())) {
        return '01.01.1970 00:00';
    }

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');

    return `${day}.${month}.${year} ${hours}:${minutes}`;
};

/**
 * Форматирует относительное время (например, "5 минут назад")
 *
 * @param {number|string|Date} timestamp - Входной timestamp
 * @returns {string} Форматированная строка относительного времени
 *
 * @example
 * formatRelativeTime(Date.now() - 300000); // "5 минут назад"
 * formatRelativeTime(Date.now() - 3600000); // "1 час назад"
 */
export const formatRelativeTime = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();

    if (isNaN(date.getTime())) {
        return 'неизвестно';
    }

    const diffMs = now - date;
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSeconds < 60) {
        return 'только что';
    } else if (diffMinutes < 60) {
        const minutes = diffMinutes === 1 ? 'минуту' : diffMinutes < 5 ? 'минуты' : 'минут';
        return `${diffMinutes} ${minutes} назад`;
    } else if (diffHours < 24) {
        const hours = diffHours === 1 ? 'час' : diffHours < 5 ? 'часа' : 'часов';
        return `${diffHours} ${hours} назад`;
    } else if (diffDays < 7) {
        const days = diffDays === 1 ? 'день' : diffDays < 5 ? 'дня' : 'дней';
        return `${diffDays} ${days} назад`;
    } else {
        return formatDateTime(timestamp);
    }
};

/**
 * Экранирует HTML символы для безопасного отображения
 *
 * @param {string} text - Текст для экранирования
 * @returns {string} Экранированный текст
 *
 * @example
 * escapeHtml('<script>alert("XSS")</script>');
 * // "&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;"
 */
export const escapeHtml = (text) => {
    if (!text || typeof text !== 'string') {
        return '';
    }

    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
};

/**
 * Урезает текст до указанной длины с добавлением многоточия
 *
 * @param {string} text - Текст для урезания
 * @param {number} maxLength - Максимальная длина
 * @returns {string} Урезанный текст
 *
 * @example
 * truncateText('Очень длинный текст сообщения', 10); // "Очень длин..."
 */
export const truncateText = (text, maxLength) => {
    if (!text || typeof text !== 'string') {
        return '';
    }

    if (text.length <= maxLength) {
        return text;
    }

    return text.substring(0, maxLength) + '...';
};

/**
 * Простой парсер Markdown для форматирования сообщений
 *
 * @param {string} text - Текст с Markdown разметкой
 * @returns {string} HTML строка
 *
 * @example
 * parseMarkdown('**жирный** и *курсив*');
 * // "<strong>жирный</strong> и <em>курсив</em>"
 */
export const parseMarkdown = (text) => {
    if (!text || typeof text !== 'string') {
        return '';
    }

    let html = text;

    // Экранируем HTML
    html = html.replace(/&/g, '&amp;');
    html = html.replace(/</g, '&lt;');
    html = html.replace(/>/g, '&gt;');

    // Блоки кода: ```code```
    html = html.replace(/```([\s\S]*?)```/g, (match, code) => {
        const rawCode = code.trim();
        return `<pre class="code-pre" data-raw="${encodeURIComponent(rawCode)}"><code>${rawCode}</code></pre>`;
    });

    // Инлайн код: `text`
    html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');

    // Жирный: **text**
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    // Курсив: *text*
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Зачеркнутый: ~~text~~
    html = html.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    // Ссылки: [text](url)
    html = html.replace(
        /\[([^\]]+)\]\(([^)]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );

    // Переносы строк
    html = html.replace(/\n/g, '<br>');

    return html;
};

/**
 * Извлекает первое слово из строки для аватара
 *
 * @param {string} text - Входной текст
 * @returns {string} Первая буква в верхнем регистре
 *
 * @example
 * getFirstLetter('Моя группа'); // "М"
 * getFirstLetter('group name'); // "G"
 */
export const getFirstLetter = (text) => {
    if (!text || typeof text !== 'string') {
        return '?';
    }

    const trimmed = text.trim();
    if (trimmed.length === 0) {
        return '?';
    }

    return trimmed.charAt(0).toUpperCase();
};

/**
 * Форматирует количество участников
 *
 * @param {number} count - Количество участников
 * @returns {string} Форматированная строка
 *
 * @example
 * formatMembersCount(1); // "1 участник"
 * formatMembersCount(3); // "3 участника"
 * formatMembersCount(10); // "10 участников"
 */
export const formatMembersCount = (count) => {
    if (typeof count !== 'number' || count < 0) {
        return '0 участников';
    }

    const lastTwoDigits = count % 100;
    const lastDigit = count % 10;

    if (lastTwoDigits >= 11 && lastTwoDigits <= 19) {
        return `${count} участников`;
    }

    if (lastDigit === 1) {
        return `${count} участник`;
    }

    if (lastDigit >= 2 && lastDigit <= 4) {
        return `${count} участника`;
    }

    return `${count} участников`;
};

/**
 * Форматирует длительность звонка
 *
 * @param {number} seconds - Длительность в секундах
 * @returns {string} Форматированная строка (MM:SS или HH:MM:SS)
 *
 * @example
 * formatDuration(125); // "02:05"
 * formatDuration(3725); // "01:02:05"
 */
export const formatDuration = (seconds) => {
    if (typeof seconds !== 'number' || seconds < 0) {
        return '00:00';
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    const minsStr = String(minutes).padStart(2, '0');
    const secsStr = String(secs).padStart(2, '0');

    if (hours > 0) {
        const hoursStr = String(hours).padStart(2, '0');
        return `${hoursStr}:${minsStr}:${secsStr}`;
    }

    return `${minsStr}:${secsStr}`;
};

/**
 * Проверяет, является ли дата сегодняшней
 *
 * @param {Date} date - Дата для проверки
 * @returns {boolean} true если дата сегодняшняя
 *
 * @example
 * isToday(new Date()); // true
 * isToday(new Date(Date.now() - 86400000)); // false
 */
export const isToday = (date) => {
    const today = new Date();
    const checkDate = new Date(date);

    return (
        today.getDate() === checkDate.getDate() &&
        today.getMonth() === checkDate.getMonth() &&
        today.getFullYear() === checkDate.getFullYear()
    );
};

/**
 * Проверяет, является ли дата вчерашней
 *
 * @param {Date} date - Дата для проверки
 * @returns {boolean} true если дата вчерашняя
 */
export const isYesterday = (date) => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const checkDate = new Date(date);

    return (
        yesterday.getDate() === checkDate.getDate() &&
        yesterday.getMonth() === checkDate.getMonth() &&
        yesterday.getFullYear() === checkDate.getFullYear()
    );
};
