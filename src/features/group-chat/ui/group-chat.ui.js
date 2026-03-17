/**
 * @fileoverview UI компонент для рендеринга чата группы
 * 
 * Предоставляет класс GroupChatUI для управления UI чата:
 * - Рендеринг сообщений
 * - Отправка сообщений
 * - Отображение файлов
 * - Прокрутка к последнему сообщению
 * 
 * @module group-chat/ui/group-chat.ui
 */

import { groupChatStore } from '../stores/group-chat.store.js';
import { formatTime, escapeHtml, parseMarkdown } from '../utils/formatting.js';
import { isImageType, isVideoType, isAudioType } from '../constants/group-chat.constants.js';

/**
 * Класс для управления UI чата группы
 * 
 * @class GroupChatUI
 * @example
 * const groupChatUI = new GroupChatUI(
 *   document.getElementById('chat-messages'),
 *   document.getElementById('chat-input'),
 *   document.getElementById('chat-send')
 * );
 * 
 * // Установить обработчик отправки сообщения
 * groupChatUI.setOnSendMessage((text) => {
 *   console.log('Send message:', text);
 * });
 * 
 * // Рендерить сообщения
 * groupChatUI.renderMessages(messages);
 */
export class GroupChatUI {
    /**
     * Создает экземпляр GroupChatUI
     * 
     * @param {HTMLElement} messagesContainer - Контейнер для сообщений
     * @param {HTMLElement} inputElement - Элемент ввода сообщения
     * @param {HTMLElement} sendButton - Кнопка отправки
     */
    constructor(messagesContainer, inputElement, sendButton) {
        /**
         * Контейнер для сообщений
         * @type {HTMLElement}
         * @private
         */
        this.messagesContainer = messagesContainer;

        /**
         * Элемент ввода сообщения
         * @type {HTMLElement}
         * @private
         */
        this.inputElement = inputElement;

        /**
         * Кнопка отправки
         * @type {HTMLElement}
         * @private
         */
        this.sendButton = sendButton;

        /**
         * Store для групп
         * @type {GroupChatStore}
         * @private
         */
        this.groupStore = groupChatStore;

        /**
         * Подписка на Store
         * @type {Function|null}
         * @private
         */
        this.unsubscribe = null;

        /**
         * Обработчик отправки сообщения
         * @type {Function|null}
         * @private
         */
        this.onSendMessage = null;

        /**
         * ID активной группы
         * @type {number|null}
         * @private
         */
        this.activeGroupId = null;

        /**
         * Имя текущего пользователя
         * @type {string}
         * @private
         */
        this.currentUsername = '';

        // Инициализация
        this.init();
    }

    // ============================================================================
    // INITIALIZATION
    // ============================================================================

    /**
     * Инициализирует UI компонент
     * @private
     */
    init() {
        if (!this.messagesContainer || !this.inputElement || !this.sendButton) {
            console.error('GroupChatUI: required elements not found');
            return;
        }

        // Подписываемся на изменения Store
        this.unsubscribe = this.groupStore.subscribe(() => {
            if (this.activeGroupId) {
                const messages = this.groupStore.getMessages(this.activeGroupId);
                this.renderMessages(messages);
            }
        });

        // Добавляем обработчики событий
        this.setupEventListeners();
    }

    /**
     * Устанавливает обработчики событий
     * @private
     */
    setupEventListeners() {
        // Отправка сообщения при клике на кнопку
        this.sendButton.addEventListener('click', () => {
            this.sendMessage();
        });

        // Отправка сообщения при нажатии Enter
        this.inputElement.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        // Автоматическое изменение высоты textarea
        this.inputElement.addEventListener('input', () => {
            this.adjustTextareaHeight();
        });
    }

    // ============================================================================
    // PUBLIC METHODS
    // ============================================================================

    /**
     * Устанавливает ID активной группы
     * 
     * @param {number} groupId - ID группы
     * @returns {GroupChatUI} Этот экземпляр для цепочки вызовов
     */
    setActiveGroup(groupId) {
        this.activeGroupId = groupId;
        return this;
    }

    /**
     * Устанавливает имя текущего пользователя
     * 
     * @param {string} username - Имя пользователя
     * @returns {GroupChatUI} Этот экземпляр для цепочки вызовов
     */
    setCurrentUsername(username) {
        this.currentUsername = username;
        return this;
    }

    /**
     * Устанавливает обработчик отправки сообщения
     * 
     * @param {Function} callback - Функция обработчик
     * @returns {GroupChatUI} Этот экземпляр для цепочки вызовов
     */
    setOnSendMessage(callback) {
        this.onSendMessage = callback;
        return this;
    }

    /**
     * Рендерит сообщения
     * 
     * @param {Array<GroupMessage>} messages - Массив сообщений
     * @param {boolean} [scrollToBottom=true] - Прокрутить к последнему сообщению
     */
    renderMessages(messages, scrollToBottom = true) {
        if (!this.messagesContainer) {
            return;
        }

        // Очищаем контейнер
        this.messagesContainer.innerHTML = '';

        // Если сообщений нет, показываем пустое состояние
        if (!messages || messages.length === 0) {
            this.renderEmptyState();
            return;
        }

        // Рендерим каждое сообщение
        const fragment = document.createDocumentFragment();

        messages.forEach((message) => {
            const messageElement = this.createMessageElement(message);
            fragment.appendChild(messageElement);
        });

        this.messagesContainer.appendChild(fragment);

        // Прокручиваем к последнему сообщению
        if (scrollToBottom) {
            this.scrollToBottom();
        }
    }

    /**
     * Очищает чат
     */
    clear() {
        if (this.messagesContainer) {
            this.messagesContainer.innerHTML = '';
        }

        if (this.inputElement) {
            this.inputElement.value = '';
        }

        this.activeGroupId = null;
    }

    /**
     * Уничтожает UI компонент
     */
    destroy() {
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
        }

        this.messagesContainer = null;
        this.inputElement = null;
        this.sendButton = null;
        this.onSendMessage = null;
    }

    // ============================================================================
    // PRIVATE METHODS - RENDERING
    // ============================================================================

    /**
     * Рендерит пустое состояние
     * @private
     */
    renderEmptyState() {
        const emptyElement = document.createElement('div');
        emptyElement.className = 'chat-empty';
        emptyElement.textContent = 'Нет сообщений';
        this.messagesContainer.appendChild(emptyElement);
    }

    /**
     * Создает элемент сообщения
     * 
     * @param {GroupMessage} message - Данные сообщения
     * @returns {HTMLElement} DOM элемент
     * @private
     */
    createMessageElement(message) {
        const div = document.createElement('div');
        div.className = this.getMessageClassName(message);
        div.dataset.messageId = message.id;

        const time = formatTime(message.createdAt);
        const isOwnMessage = message.sender === this.currentUsername;

        div.innerHTML = this.getMessageTemplate(message, isOwnMessage, time);

        // Добавляем обработчики для файлов
        if (message.file) {
            this.attachFileHandlers(div, message.file);
        }

        return div;
    }

    /**
     * Возвращает CSS класс для сообщения
     * 
     * @param {GroupMessage} message - Данные сообщения
     * @returns {string} CSS класс
     * @private
     */
    getMessageClassName(message) {
        const isOwnMessage = message.sender === this.currentUsername;

        return isOwnMessage ? 'chat-message chat-message-own' : 'chat-message chat-message-other';
    }

    /**
     * Возвращает HTML шаблон для сообщения
     * 
     * @param {GroupMessage} message - Данные сообщения
     * @param {boolean} isOwnMessage - Сообщение от текущего пользователя
     * @param {string} time - Форматированное время
     * @returns {string} HTML строка
     * @private
     */
    getMessageTemplate(message, isOwnMessage, time) {
        const sender = escapeHtml(message.sender);
        const text = message.text ? parseMarkdown(message.text) : '';
        const file = message.file ? this.getFileTemplate(message.file) : '';

        return `
            <div class="message-header">
                <span class="message-sender">${sender}</span>
                <span class="message-time">${time}</span>
            </div>
            <div class="message-body">
                ${text}
                ${file}
            </div>
        `;
    }

    /**
     * Возвращает HTML шаблон для файла
     * 
     * @param {FileAttachment} file - Данные файла
     * @returns {string} HTML строка
     * @private
     */
    getFileTemplate(file) {
        if (isImageType(file.mimeType)) {
            return this.getImageTemplate(file);
        } else if (isVideoType(file.mimeType)) {
            return this.getVideoTemplate(file);
        } else if (isAudioType(file.mimeType)) {
            return this.getAudioTemplate(file);
        } else {
            return this.getGenericFileTemplate(file);
        }
    }

    /**
     * Возвращает HTML шаблон для изображения
     * 
     * @param {FileAttachment} file - Данные файла
     * @returns {string} HTML строка
     * @private
     */
    getImageTemplate(file) {
        const fileUrl = this.getFileUrl(file.filename);

        return `
            <div class="message-file message-image">
                <img src="${fileUrl}" alt="${escapeHtml(file.originalName)}" 
                     loading="lazy" class="chat-message-image">
            </div>
        `;
    }

    /**
     * Возвращает HTML шаблон для видео
     * 
     * @param {FileAttachment} file - Данные файла
     * @returns {string} HTML строка
     * @private
     */
    getVideoTemplate(file) {
        const fileUrl = this.getFileUrl(file.filename);

        return `
            <div class="message-file message-video">
                <video src="${fileUrl}" controls class="chat-message-video"></video>
            </div>
        `;
    }

    /**
     * Возвращает HTML шаблон для аудио
     * 
     * @param {FileAttachment} file - Данные файла
     * @returns {string} HTML строка
     * @private
     */
    getAudioTemplate(file) {
        const fileUrl = this.getFileUrl(file.filename);

        return `
            <div class="message-file message-audio">
                <audio src="${fileUrl}" controls class="chat-message-audio"></audio>
            </div>
        `;
    }

    /**
     * Возвращает HTML шаблон для обычного файла
     * 
     * @param {FileAttachment} file - Данные файла
     * @returns {string} HTML строка
     * @private
     */
    getGenericFileTemplate(file) {
        const fileUrl = this.getFileUrl(file.filename);
        const fileSize = this.formatFileSize(file.size);

        return `
            <div class="message-file message-document">
                <a href="${fileUrl}" target="_blank" class="chat-message-file-link">
                    <span class="file-icon">📄</span>
                    <span class="file-name">${escapeHtml(file.originalName)}</span>
                    <span class="file-size">${fileSize}</span>
                </a>
            </div>
        `;
    }

    // ============================================================================
    // PRIVATE METHODS - EVENT HANDLERS
    // ============================================================================

    /**
     * Отправляет сообщение
     * @private
     */
    sendMessage() {
        const text = this.inputElement.value.trim();

        if (!text) {
            return;
        }

        if (this.onSendMessage) {
            this.onSendMessage(text);
        }

        // Очищаем поле ввода
        this.inputElement.value = '';

        // Сбрасываем высоту textarea
        this.adjustTextareaHeight();
    }

    /**
     * Добавляет обработчики для файлов
     * 
     * @param {HTMLElement} element - DOM элемент сообщения
     * @param {FileAttachment} file - Данные файла
     * @private
     */
    attachFileHandlers(element, file) {
        // Добавляем обработчик клика для изображений
        const image = element.querySelector('.chat-message-image');
        if (image) {
            image.addEventListener('click', () => {
                this.showImageOverlay(image.src, file.originalName);
            });
        }

        // Добавляем обработчик клика для видео
        const video = element.querySelector('.chat-message-video');
        if (video) {
            video.addEventListener('click', () => {
                this.showVideoOverlay(video.src, file.originalName);
            });
        }
    }

    // ============================================================================
    // PRIVATE METHODS - OVERLAYS
    // ============================================================================

    /**
     * Показывает overlay для изображения
     * 
     * @param {string} src - URL изображения
     * @param {string} alt - Альтернативный текст
     * @private
     */
    showImageOverlay(src, alt = '') {
        this.hideImageOverlay();

        const overlay = document.createElement('div');
        overlay.id = 'image-overlay';
        overlay.className = 'image-overlay';
        overlay.innerHTML = `
            <div class="image-overlay-backdrop"></div>
            <div class="image-overlay-container">
                <img src="${src}" alt="${escapeHtml(alt)}" class="image-overlay-img">
                <button class="image-overlay-close">×</button>
            </div>
        `;

        overlay.querySelector('.image-overlay-backdrop').addEventListener('click', () => {
            this.hideImageOverlay();
        });

        overlay.querySelector('.image-overlay-close').addEventListener('click', () => {
            this.hideImageOverlay();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.hideImageOverlay();
            }
        });

        document.body.appendChild(overlay);
    }

    /**
     * Скрывает overlay для изображения
     * @private
     */
    hideImageOverlay() {
        const overlay = document.getElementById('image-overlay');
        if (overlay) {
            overlay.remove();
        }
    }

    /**
     * Показывает overlay для видео
     * 
     * @param {string} src - URL видео
     * @param {string} alt - Альтернативный текст
     * @private
     */
    showVideoOverlay(src, alt = '') {
        this.hideVideoOverlay();

        const overlay = document.createElement('div');
        overlay.id = 'video-overlay';
        overlay.className = 'video-overlay';
        overlay.innerHTML = `
            <div class="video-overlay-backdrop"></div>
            <div class="video-overlay-container">
                <video src="${src}" controls class="video-overlay-video"></video>
                <button class="video-overlay-close">×</button>
            </div>
        `;

        overlay.querySelector('.video-overlay-backdrop').addEventListener('click', () => {
            this.hideVideoOverlay();
        });

        overlay.querySelector('.video-overlay-close').addEventListener('click', () => {
            this.hideVideoOverlay();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.hideVideoOverlay();
            }
        });

        document.body.appendChild(overlay);
    }

    /**
     * Скрывает overlay для видео
     * @private
     */
    hideVideoOverlay() {
        const overlay = document.getElementById('video-overlay');
        if (overlay) {
            overlay.remove();
        }
    }

    // ============================================================================
    // PRIVATE METHODS - UTILITIES
    // ============================================================================

    /**
     * Прокручивает к последнему сообщению
     * @private
     */
    scrollToBottom() {
        if (this.messagesContainer) {
            this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
        }
    }

    /**
     * Автоматически изменяет высоту textarea
     * @private
     */
    adjustTextareaHeight() {
        if (!this.inputElement) {
            return;
        }

        this.inputElement.style.height = 'auto';
        this.inputElement.style.height = `${this.inputElement.scrollHeight}px`;
    }

    /**
     * Возвращает URL для файла
     * 
     * @param {string} filename - Имя файла
     * @returns {string} URL файла
     * @private
     */
    getFileUrl(filename) {
        // TODO: Использовать getFileUrl из signal-transport.js
        return `/api/v1/files?filename=${encodeURIComponent(filename)}`;
    }

    /**
     * Форматирует размер файла
     * 
     * @param {number} bytes - Размер в байтах
     * @returns {string} Форматированная строка
     * @private
     */
    formatFileSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
    }
}
