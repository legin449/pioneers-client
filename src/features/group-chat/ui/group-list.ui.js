/**
 * @fileoverview UI компонент для рендеринга списка групп
 * 
 * Предоставляет класс GroupListUI для управления UI списка групп:
 * - Рендеринг списка групп
 * - Отображение активной группы
 * - Индикаторы звонков
 * - Обработка событий
 * 
 * @module group-chat/ui/group-list.ui
 */

import { groupChatStore } from '../stores/group-chat.store.js';
import { groupCallStore } from '../stores/group-call.store.js';
import { getFirstLetter, truncateText } from '../utils/formatting.js';
import { MESSAGE_PREVIEW_LENGTH } from '../constants/group-chat.constants.js';

/**
 * Класс для управления UI списка групп
 * 
 * @class GroupListUI
 * @example
 * const groupListUI = new GroupListUI(document.getElementById('group-list'));
 * 
 * // Подписаться на изменения
 * groupListUI.subscribe((state) => {
 *   console.log('Groups updated:', state.groups);
 * });
 * 
 * // Установить обработчик клика
 * groupListUI.setOnGroupClick((groupId) => {
 *   console.log('Group clicked:', groupId);
 * });
 */
export class GroupListUI {
    /**
     * Создает экземпляр GroupListUI
     * 
     * @param {HTMLElement} container - DOM элемент контейнера
     */
    constructor(container) {
        /**
         * DOM элемент контейнера
         * @type {HTMLElement}
         * @private
         */
        this.container = container;

        /**
         * Store для групп
         * @type {GroupChatStore}
         * @private
         */
        this.groupStore = groupChatStore;

        /**
         * Store для звонков
         * @type {GroupCallStore}
         * @private
         */
        this.callStore = groupCallStore;

        /**
         * Подписка на Store
         * @type {Function|null}
         * @private
         */
        this.unsubscribe = null;

        /**
         * Обработчик клика по группе
         * @type {Function|null}
         * @private
         */
        this.onGroupClick = null;

        /**
         * Обработчик клика по кнопке создания группы
         * @type {Function|null}
         * @private
         */
        this.onCreateGroupClick = null;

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
        if (!this.container) {
            console.error('GroupListUI: container not found');
            return;
        }

        // Подписываемся на изменения Store
        this.unsubscribe = this.groupStore.subscribe(() => {
            this.render();
        });

        // Начальный рендеринг
        this.render();
    }

    // ============================================================================
    // PUBLIC METHODS
    // ============================================================================

    /**
     * Устанавливает обработчик клика по группе
     * 
     * @param {Function} callback - Функция обработчик
     * @returns {GroupListUI} Этот экземпляр для цепочки вызовов
     * 
     * @example
     * groupListUI.setOnGroupClick((groupId) => {
     *   console.log('Group clicked:', groupId);
     * });
     */
    setOnGroupClick(callback) {
        this.onGroupClick = callback;
        return this;
    }

    /**
     * Устанавливает обработчик клика по кнопке создания группы
     * 
     * @param {Function} callback - Функция обработчик
     * @returns {GroupListUI} Этот экземпляр для цепочки вызовов
     */
    setOnCreateGroupClick(callback) {
        this.onCreateGroupClick = callback;
        return this;
    }

    /**
     * Рендерит список групп
     */
    render() {
        if (!this.container) {
            return;
        }

        const groups = this.groupStore.getAllGroups();
        const activeGroupId = this.groupStore.getActiveGroupId();

        // Очищаем контейнер
        this.container.innerHTML = '';

        // Если групп нет, показываем пустое состояние
        if (groups.length === 0) {
            this.renderEmptyState();
            return;
        }

        // Рендерим каждую группу
        const fragment = document.createDocumentFragment();

        groups.forEach((group) => {
            const groupElement = this.createGroupElement(group, activeGroupId);
            fragment.appendChild(groupElement);

            // Если это активная группа, рендерим секцию участников
            if (activeGroupId === group.id) {
                const membersSection = this.createMembersSection(group);
                fragment.appendChild(membersSection);
            }
        });

        this.container.appendChild(fragment);
    }

    /**
     * Уничтожает UI компонент
     */
    destroy() {
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
        }

        this.container = null;
        this.onGroupClick = null;
        this.onCreateGroupClick = null;
    }

    // ============================================================================
    // PRIVATE METHODS - RENDERING
    // ============================================================================

    /**
     * Рендерит пустое состояние
     * @private
     */
    renderEmptyState() {
        const emptyElement = document.createElement('li');
        emptyElement.className = 'group-empty';
        emptyElement.textContent = 'Нет групповых чатов';
        this.container.appendChild(emptyElement);
    }

    /**
     * Создает элемент группы
     * 
     * @param {GroupChat} group - Данные группы
     * @param {number|null} activeGroupId - ID активной группы
     * @returns {HTMLElement} DOM элемент
     * @private
     */
    createGroupElement(group, activeGroupId) {
        const li = document.createElement('li');
        li.className = this.getGroupItemClassName(group.id, activeGroupId);
        li.dataset.groupId = group.id;

        li.innerHTML = this.getGroupItemTemplate(group);

        // Добавляем обработчик клика
        li.addEventListener('click', () => this.handleGroupClick(group.id));

        return li;
    }

    /**
     * Возвращает CSS класс для элемента группы
     * 
     * @param {number} groupId - ID группы
     * @param {number|null} activeGroupId - ID активной группы
     * @returns {string} CSS класс
     * @private
     */
    getGroupItemClassName(groupId, activeGroupId) {
        const classes = ['group-item'];

        if (activeGroupId === groupId) {
            classes.push('active');
        }

        return classes.join(' ');
    }

    /**
     * Возвращает HTML шаблон для элемента группы
     * 
     * @param {GroupChat} group - Данные группы
     * @returns {string} HTML строка
     * @private
     */
    getGroupItemTemplate(group) {
        const avatar = getFirstLetter(group.name);
        const name = this.escapeHtml(group.name);
        const preview = this.getGroupPreview(group.lastMessage);
        const indicators = this.getGroupIndicators(group.id);

        return `
            <div class="group-avatar">${avatar}</div>
            <div class="group-info">
                <div class="group-name">${name} ${indicators}</div>
                <div class="group-preview">${preview}</div>
            </div>
        `;
    }

    /**
     * Возвращает превью последнего сообщения
     * 
     * @param {string} lastMessage - Последнее сообщение
     * @returns {string} Экранированное превью
     * @private
     */
    getGroupPreview(lastMessage = '') {
        if (!lastMessage) {
            return '';
        }

        return truncateText(this.escapeHtml(lastMessage), MESSAGE_PREVIEW_LENGTH);
    }

    /**
     * Возвращает индикаторы для группы (звонок, участники)
     * 
     * @param {number} groupId - ID группы
     * @returns {string} HTML строка с индикаторами
     * @private
     */
    getGroupIndicators(groupId) {
        const callIndicator = this.getCallIndicator(groupId);
        const membersIndicator = this.getMembersIndicator(groupId);

        return `${callIndicator} ${membersIndicator}`.trim();
    }

    /**
     * Возвращает индикатор активного звонка
     * 
     * @param {number} groupId - ID группы
     * @returns {string} HTML строка
     * @private
     */
    getCallIndicator(groupId) {
        const hasCall = this.callStore.hasActiveCall(groupId);
        const participants = this.callStore.getParticipantsCount(groupId);

        if (!hasCall || participants === 0) {
            return '';
        }

        const title = `${participants} в звонке`;
        return `<span class="group-call-indicator" title="${title}">📞 ${participants}</span>`;
    }

    /**
     * Возвращает индикатор количества участников
     * 
     * @param {number} groupId - ID группы
     * @returns {string} HTML строка
     * @private
     */
    getMembersIndicator(groupId) {
        const group = this.groupStore.getGroup(groupId);

        if (!group || !group.members || group.members.length === 0) {
            return '';
        }

        const membersCount = group.members.length;
        const title = `${membersCount} участников`;

        return `<span class="group-members-count" title="${title}">👥 ${membersCount}</span>`;
    }

    /**
     * Создает секцию участников для активной группы
     * 
     * @param {GroupChat} group - Данные группы
     * @returns {HTMLElement} DOM элемент
     * @private
     */
    createMembersSection(group) {
        const section = document.createElement('div');
        section.className = 'group-members-section';
        section.innerHTML = this.getMembersSectionTemplate(group);

        // Добавляем обработчики событий
        this.attachMembersSectionListeners(section, group.id);

        return section;
    }

    /**
     * Возвращает HTML шаблон для секции участников
     * 
     * @param {GroupChat} group - Данные группы
     * @returns {string} HTML строка
     * @private
     */
    getMembersSectionTemplate(group) {
        if (!group.members || group.members.length === 0) {
            return '<div class="group-members-empty">Нет участников</div>';
        }

        const membersList = group.members
            .map((member) => this.getMemberItemTemplate(member, group))
            .join('');

        return `
            <div class="group-members-header">
                <h4>Участники (${group.members.length})</h4>
                <button class="add-member-btn" data-group-id="${group.id}">+ Добавить</button>
            </div>
            <ul class="group-members-list">${membersList}</ul>
        `;
    }

    /**
     * Возвращает HTML шаблон для участника
     * 
     * @param {GroupMember} member - Данные участника
     * @param {GroupChat} group - Данные группы
     * @returns {string} HTML строка
     * @private
     */
    getMemberItemTemplate(member, group) {
        const isInCall = this.callStore.isParticipantInCall(group.id, member.username);
        const callIndicator = isInCall ? '<span class="member-in-call">📞</span>' : '';

        return `
            <li class="group-member-item">
                <div class="member-avatar">${getFirstLetter(member.username)}</div>
                <div class="member-info">
                    <span class="member-name">${this.escapeHtml(member.username)}</span>
                    ${callIndicator}
                </div>
            </li>
        `;
    }

    /**
     * Добавляет обработчики событий для секции участников
     * 
     * @param {HTMLElement} section - DOM элемент секции
     * @param {number} groupId - ID группы
     * @private
     */
    attachMembersSectionListeners(section, groupId) {
        const addMemberBtn = section.querySelector('.add-member-btn');

        if (addMemberBtn) {
            addMemberBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (this.onCreateGroupClick) {
                    // TODO: Показать модальное окно для добавления участника
                    console.log('Add member to group:', groupId);
                }
            });
        }
    }

    // ============================================================================
    // PRIVATE METHODS - EVENT HANDLERS
    // ============================================================================

    /**
     * Обрабатывает клик по группе
     * 
     * @param {number} groupId - ID группы
     * @private
     */
    handleGroupClick(groupId) {
        if (this.onGroupClick) {
            this.onGroupClick(groupId);
        }
    }

    // ============================================================================
    // PRIVATE METHODS - UTILITIES
    // ============================================================================

    /**
     * Экранирует HTML символы
     * 
     * @param {string} text - Текст для экранирования
     * @returns {string} Экранированный текст
     * @private
     */
    escapeHtml(text) {
        if (!text || typeof text !== 'string') {
            return '';
        }

        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}
