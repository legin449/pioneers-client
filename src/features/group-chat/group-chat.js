import { sendSignalPayload } from '../presence/signal-transport.js';
import { getCaller } from '../auth/auth-state.js';
import {
    groupList,
    createGroupBtn,
    createGroupModal,
    groupNameInput,
    groupDescInput,
    confirmCreateGroupBtn,
    cancelCreateGroupBtn,
    friendsPanel,
    groupsPanel,
    panelTabs,
} from '../../ui/dom-elements.js';

// Group chat state
const groupChats = new Map();
const groupMessages = new Map();
let activeGroupChat = null;
let isLoadingGroupHistory = false;

// Group call state
const activeGroupCalls = new Map();

// Store active group call participants: Map<groupChatId, Set<username>>
const groupCallParticipants = new Map();

/**
 * Creates a new group chat.
 * @param {string} name - Group chat name
 * @param {string} description - Group chat description
 * @returns {boolean}
 */
export function createGroupChat(name, description) {
    console.log('createGroupChat called:', { name, description });
    const result = sendSignalPayload('create_group_chat', { name, description }, null);
    console.log('sendSignalPayload result:', result);
    return result;
}

/**
 * Requests all group chats for current user.
 * @returns {boolean}
 */
export function getGroupChats() {
    return sendSignalPayload('get_group_chats', {}, null);
}

/**
 * Sends a message to a group chat.
 * @param {number} groupChatId - Group chat ID
 * @param {string} text - Message text
 * @param {number|null} fileId - Optional file ID
 * @returns {boolean}
 */
export function sendGroupChatMessage(groupChatId, text, fileId = null) {
    const data = { groupChatId, text };
    if (fileId !== null) {
        data.fileId = fileId;
    }
    return sendSignalPayload('group_chat_message', data, null);
}

/**
 * Requests group chat history.
 * @param {number} groupChatId - Group chat ID
 * @param {number} limit - Number of messages
 * @param {number} offset - Offset for pagination
 * @returns {boolean}
 */
export function requestGroupChatHistory(groupChatId, limit = 100, offset = 0) {
    return sendSignalPayload('group_chat_history_request', { groupChatId, limit, offset }, null);
}

/**
 * Adds a member to a group chat.
 * @param {number} groupChatId - Group chat ID
 * @param {string} username - Username to add
 * @returns {boolean}
 */
export function addGroupMember(groupChatId, username) {
    return sendSignalPayload('add_group_member', { groupChatId, username }, null);
}

/**
 * Removes a member from a group chat.
 * @param {number} groupChatId - Group chat ID
 * @param {string} username - Username to remove
 * @returns {boolean}
 */
export function removeGroupMember(groupChatId, username) {
    return sendSignalPayload('remove_group_member', { groupChatId, username }, null);
}

/**
 * Requests group members list.
 * @param {number} groupChatId - Group chat ID
 * @returns {boolean}
 */
export function getGroupMembers(groupChatId) {
    return sendSignalPayload('get_group_members', groupChatId, null);
}

/**
 * Handles incoming group_created message.
 * @param {Object} data - Group chat data
 */
export function handleGroupCreated(data) {
    const groupChat = {
        id: data.id,
        name: data.name,
        description: data.description,
        avatarUrl: data.avatarUrl,
        ownerId: data.ownerId,
        createdAt: new Date(data.createdAt),
        updatedAt: new Date(data.updatedAt),
        members: data.members || [],
    };
    groupChats.set(groupChat.id, groupChat);
    renderGroupChatsList();
}

/**
 * Handles incoming group_chats message.
 * @param {Array} groups - Array of group chats
 */
export function handleGroupChats(groups) {
    groupChats.clear();
    groups.forEach((g) => {
        groupChats.set(g.id, {
            id: g.id,
            name: g.name,
            description: g.description,
            avatarUrl: g.avatarUrl,
            ownerId: g.ownerId,
            createdAt: new Date(g.createdAt),
            updatedAt: new Date(g.updatedAt),
            members: g.members || [],
        });
    });
    renderGroupChatsList();
}

/**
 * Handles incoming group_chat_message.
 * @param {Object} message - Message data
 */
export function handleGroupChatMessage(message) {
    const groupChatId = message.data.groupChatId || parseInt(message.receiver, 10);

    if (!groupMessages.has(groupChatId)) {
        groupMessages.set(groupChatId, []);
    }

    const messages = groupMessages.get(groupChatId);
    const msg = {
        id: message.data.id,
        sender: message.data.sender,
        groupChatId: groupChatId,
        text: message.data.text,
        createdAt: new Date(message.data.createdAt),
        file: message.data.file || null,
    };

    // Check if message already exists
    const exists = messages.some((m) => m.id === msg.id);
    if (!exists) {
        messages.push(msg);
        messages.sort((a, b) => a.createdAt - b.createdAt);

        if (activeGroupChat === groupChatId) {
            renderGroupChatMessages(messages);
        }

        // Update group chat in list (last message preview)
        updateGroupChatPreview(groupChatId, msg);
    }
}

/**
 * Handles incoming group_chat_history.
 * @param {Object} data - History response data
 */
export function handleGroupChatHistory(data) {
    const { groupChatId, messages, hasMore, offset } = data;
    isLoadingGroupHistory = false;

    const formattedMessages = messages.map((msg) => ({
        id: msg.id,
        sender: msg.sender,
        groupChatId: groupChatId,
        text: msg.text,
        createdAt: new Date(msg.createdAt),
        file: msg.file || null,
    }));

    if (offset === 0) {
        groupMessages.set(groupChatId, formattedMessages);
    } else {
        const existing = groupMessages.get(groupChatId) || [];
        const newMessages = formattedMessages.filter((m) => !existing.some((e) => e.id === m.id));
        groupMessages.set(groupChatId, [...newMessages, ...existing]);
    }

    if (activeGroupChat === groupChatId) {
        renderGroupChatMessages(groupMessages.get(groupChatId), offset === 0);
    }
}

/**
 * Handles group_member_added event.
 * @param {Object} data - Event data
 */
export function handleGroupMemberAdded(data) {
    const groupChatId = data.groupChatId;
    const username = data.username;

    if (groupChats.has(groupChatId)) {
        const group = groupChats.get(groupChatId);
        if (!group.members) {
            group.members = [];
        }
        if (!group.members.some((m) => m.username === username)) {
            group.members.push({ username, role: 'member', joinedAt: new Date() });
        }
        renderGroupChatsList();

        if (activeGroupChat === groupChatId) {
            renderGroupMembersList(group.members);
        }
    }
}

/**
 * Handles group_member_removed event.
 * @param {Object} data - Event data
 */
export function handleGroupMemberRemoved(data) {
    const groupChatId = data.groupChatId;
    const username = data.username;

    if (groupChats.has(groupChatId)) {
        const group = groupChats.get(groupChatId);
        if (group.members) {
            group.members = group.members.filter((m) => m.username !== username);
        }
        renderGroupChatsList();

        if (activeGroupChat === groupChatId) {
            renderGroupMembersList(group.members);
        }
    }

    // If current user was removed, close the chat
    const me = getCaller();
    if (username === me) {
        if (activeGroupChat === groupChatId) {
            closeGroupChat();
        }
        groupChats.delete(groupChatId);
        groupMessages.delete(groupChatId);
        renderGroupChatsList();
    }
}

/**
 * Opens a group chat.
 * @param {number} groupChatId - Group chat ID
 */
export function openGroupChat(groupChatId) {
    activeGroupChat = groupChatId;

    const group = groupChats.get(groupChatId);
    const chatTitle = document.getElementById('chat-title');
    const chatStatus = document.getElementById('chat-status');

    if (chatTitle && group) {
        chatTitle.textContent = group.name;
    }

    if (chatStatus && group) {
        const memberCount = group.members ? group.members.length : 0;
        chatStatus.textContent = `${memberCount} участников`;
    }

    // Enable chat input
    const chatInput = document.getElementById('chat-input');
    const chatSend = document.getElementById('chat-send');
    const chatAttach = document.getElementById('chat-attach');

    if (chatInput) {
        chatInput.disabled = false;
        chatInput.placeholder = 'Сообщение в группу...';
        // Set up send handler for group chat
        chatInput.onkeydown = (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendCurrentGroupMessage();
            }
        };
    }
    if (chatSend) {
        chatSend.disabled = false;
        chatSend.onclick = () => sendCurrentGroupMessage();
    }
    if (chatAttach) chatAttach.disabled = false;

    // Load history if not loaded
    if (!groupMessages.has(groupChatId)) {
        requestGroupChatHistory(groupChatId);
    } else {
        renderGroupChatMessages(groupMessages.get(groupChatId));
    }

    // Show group members panel
    showGroupMembersPanel(groupChatId);

    // Update groups list to show active
    renderGroupChatsList();
}

/**
 * Sends current message to active group chat.
 */
function sendCurrentGroupMessage() {
    if (!activeGroupChat) {
        console.warn('No active group chat');
        return;
    }

    const chatInput = document.getElementById('chat-input');
    if (!chatInput) return;

    const text = chatInput.value.trim();
    if (!text) return;

    console.log('Sending group message:', { groupChatId: activeGroupChat, text });
    sendGroupChatMessage(activeGroupChat, text);
    chatInput.value = '';
    chatInput.focus();
}

/**
 * Closes the current group chat.
 */
export function closeGroupChat() {
    activeGroupChat = null;

    const chatTitle = document.getElementById('chat-title');
    const chatStatus = document.getElementById('chat-status');
    const chatInput = document.getElementById('chat-input');
    const chatSend = document.getElementById('chat-send');
    const chatAttach = document.getElementById('chat-attach');

    if (chatTitle) chatTitle.textContent = 'Выберите чат';
    if (chatStatus) chatStatus.textContent = '';
    if (chatInput) {
        chatInput.disabled = true;
        chatInput.placeholder = 'Выберите чат для отправки сообщения';
    }
    if (chatSend) chatSend.disabled = true;
    if (chatAttach) chatAttach.disabled = true;

    // Hide group members panel
    hideGroupMembersPanel();

    // Clear messages display
    const chatMessages = document.getElementById('chat-messages');
    if (chatMessages) {
        chatMessages.innerHTML = '<div class="chat-empty">Выберите групповой чат</div>';
    }

    renderGroupChatsList();
}

/**
 * Gets active group chat ID.
 * @returns {number|null}
 */
export function getActiveGroupChat() {
    return activeGroupChat;
}

/**
 * Renders group chats list.
 */
function renderGroupChatsList() {
    const groupList = document.getElementById('group-list');
    if (!groupList) return;

    groupList.innerHTML = '';

    if (groupChats.size === 0) {
        groupList.innerHTML = '<li class="group-empty">Нет групповых чатов</li>';
        return;
    }

    groupChats.forEach((group, id) => {
        const li = document.createElement('li');
        li.className = `group-item ${activeGroupChat === id ? 'active' : ''}`;
        li.dataset.groupId = id;

        const lastMessage = group.lastMessage || '';
        const preview =
            lastMessage.length > 30 ? lastMessage.substring(0, 30) + '...' : lastMessage;

        // Check if there's an active call
        const hasActiveCall = activeGroupCalls.has(id);
        const callParticipants = groupCallParticipants.get(id);
        const callParticipantsCount = callParticipants ? callParticipants.size : 0;

        let callIndicator = '';
        if (hasActiveCall && callParticipantsCount > 0) {
            callIndicator = `<span class="group-call-indicator" title="${callParticipantsCount} в звонке">📞 ${callParticipantsCount}</span>`;
        }

        // Members count
        const membersCount = group.members ? group.members.length : 0;
        const membersInfo =
            membersCount > 0
                ? `<span class="group-members-count" title="${membersCount} участников">👥 ${membersCount}</span>`
                : '';

        li.innerHTML = `
            <div class="group-avatar">${group.name.charAt(0).toUpperCase()}</div>
            <div class="group-info">
                <div class="group-name">${escapeHtml(group.name)} ${callIndicator} ${membersInfo}</div>
                <div class="group-preview">${escapeHtml(preview)}</div>
            </div>
        `;

        li.addEventListener('click', () => openGroupChat(id));
        groupList.appendChild(li);

        // Show members section if this group is active
        if (activeGroupChat === id && group.members) {
            const membersSection = document.createElement('div');
            membersSection.className = 'group-members-section';
            membersSection.innerHTML = renderGroupMembersSection(group, id);
            li.after(membersSection);

            // Attach event listeners for call buttons
            attachMembersSectionListeners(id);
        }
    });
}

/**
 * Renders the members section for active group.
 * @param {Object} group - Group data
 * @param {number} groupChatId - Group chat ID
 * @returns {string} HTML string
 */
function renderGroupMembersSection(group, groupChatId) {
    const me = getCaller() || 'me';
    const isOwner = group && group.ownerId === me;

    // Get participants in active call
    const callParticipants = groupChatId ? groupCallParticipants.get(groupChatId) : null;
    const callParticipantsNames = callParticipants ? Array.from(callParticipants) : [];

    // Check if current user is in the call
    const isInCall = callParticipants && callParticipants.has(me);

    // Check if there's an active call (has participants)
    const hasActiveCall = callParticipantsNames.length > 0;

    // Build call actions HTML
    let callActionsHtml = '';
    if (isInCall) {
        // User is in the call
        if (isOwner) {
            // Owner sees both: leave and end for all
            callActionsHtml = `
                <button id="leave-group-call-btn" class="leave-group-call-btn" title="Покинуть звонок">
                    📞 Покинуть звонок
                </button>
                <button id="end-group-call-btn" class="end-group-call-btn" title="Завершить звонок для всех">
                    📵 Завершить для всех
                </button>
            `;
        } else {
            callActionsHtml = `
                <button id="leave-group-call-btn" class="leave-group-call-btn" title="Покинуть звонок">
                    📞 Покинуть звонок
                </button>
            `;
        }
    } else if (hasActiveCall) {
        // User is not in the call, but there's an active call
        callActionsHtml = `
            <button id="join-group-call-btn" class="join-group-call-btn" title="Подключиться к звонку">
                📞 Подключиться (${callParticipantsNames.length})
            </button>
        `;
    } else {
        // No active call
        callActionsHtml = `
            <button id="start-group-call-btn" class="start-group-call-btn" title="Начать групповой звонок">
                📞 Начать звонок
            </button>
        `;
    }

    // Build members list HTML
    const membersHtml = group.members
        .map((m) => {
            const inCall = callParticipants && callParticipants.has(m.username);
            const roleIcon = m.role === 'owner' ? '👑' : m.role === 'admin' ? '⚡' : '';
            const inCallBadge = inCall
                ? '<span class="in-call-badge" title="В звонке">📞</span>'
                : '';

            return `
            <div class="member-row ${m.role}">
                <span class="member-avatar-small">👤</span>
                <span class="member-name-small">${escapeHtml(m.username)}</span>
                <span class="member-role-small">${roleIcon}</span>
                ${inCallBadge}
            </div>
        `;
        })
        .join('');

    return `
        <div class="group-call-actions-small">
            ${callActionsHtml}
        </div>
        ${
            callParticipantsNames.length > 0
                ? `
        <div class="group-call-participants-small">
            <div class="call-participants-header-small">📞 В звонке: ${callParticipantsNames.join(', ')}</div>
        </div>
        `
                : ''
        }
        <div class="group-members-header-small">
            <span class="members-title">Участники (${group.members.length})</span>
            ${isOwner ? '<button id="add-member-btn-small" class="add-member-btn-small" title="Добавить участника">+</button>' : ''}
        </div>
        <div class="group-members-list-small">
            ${membersHtml}
        </div>
    `;
}

/**
 * Attaches event listeners to call buttons in members section.
 * @param {number} groupChatId - Group chat ID
 */
function attachMembersSectionListeners(groupChatId) {
    const startCallBtn = document.getElementById('start-group-call-btn');
    if (startCallBtn) {
        startCallBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            startGroupCall();
        });
    }

    const joinCallBtn = document.getElementById('join-group-call-btn');
    if (joinCallBtn) {
        joinCallBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            joinExistingGroupCall();
        });
    }

    const leaveCallBtn = document.getElementById('leave-group-call-btn');
    if (leaveCallBtn) {
        leaveCallBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            leaveGroupCall(groupChatId);
        });
    }

    const endCallBtn = document.getElementById('end-group-call-btn');
    if (endCallBtn) {
        endCallBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            endGroupCallForAll(groupChatId);
        });
    }

    const addMemberBtnSmall = document.getElementById('add-member-btn-small');
    if (addMemberBtnSmall) {
        addMemberBtnSmall.addEventListener('click', (e) => {
            e.stopPropagation();
            showAddMemberModal();
        });
    }
}

/**
 * Renders group chat messages.
 * @param {Array} messages - Messages to render
 * @param {boolean} scrollToBottom - Whether to scroll to bottom
 */
function renderGroupChatMessages(messages, scrollToBottom = true) {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    const me = getCaller() || 'me';

    chatMessages.innerHTML = '';

    if (!messages || messages.length === 0) {
        chatMessages.innerHTML = '<div class="chat-empty">Нет сообщений</div>';
        return;
    }

    messages.forEach((msg) => {
        const isOutgoing = msg.sender === me;
        const item = document.createElement('div');
        item.className = `chat-message ${isOutgoing ? 'outgoing' : 'incoming'}`;
        item.dataset.messageId = msg.id;

        const meta = document.createElement('div');
        meta.className = 'chat-message-meta';
        meta.textContent = `${msg.sender} • ${formatTime(msg.createdAt)}`;

        const content = document.createElement('div');
        content.className = 'chat-message-content';

        if (msg.text) {
            const textDiv = document.createElement('div');
            textDiv.className = 'chat-message-text';
            textDiv.innerHTML = parseMarkdown(msg.text);
            content.appendChild(textDiv);
        }

        item.appendChild(meta);
        item.appendChild(content);
        chatMessages.appendChild(item);
    });

    if (scrollToBottom) {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
}

/**
 * Shows group members panel.
 * @param {number} groupChatId - Group chat ID
 */
function showGroupMembersPanel(groupChatId) {
    // Members panel is now shown in the left sidebar as part of group list
    // Just trigger a re-render
    renderGroupChatsList();
}

/**
 * Hides group members panel.
 */
function hideGroupMembersPanel() {
    // Members panel is now shown in the left sidebar as part of group list
    // Just trigger a re-render
    renderGroupChatsList();
}

/**
 * Renders group members list.
 * @param {Array} members - Members to render
 */
function renderGroupMembersList(members) {
    const panel = document.getElementById('group-members-panel');
    if (!panel) return;

    const me = getCaller() || 'me';
    const group = groupChats.get(activeGroupChat);
    const isOwner = group && group.ownerId === me;

    // Get participants in active call
    const callParticipants = activeGroupChat ? groupCallParticipants.get(activeGroupChat) : null;
    const callParticipantsNames = callParticipants ? Array.from(callParticipants) : [];

    // Check if current user is in the call
    const isInCall = callParticipants && callParticipants.has(me);

    // Check if there's an active call in this group (has participants)
    const hasActiveCall = callParticipants && callParticipants.size > 0;

    panel.innerHTML = `
        <div class="group-members-header">
            <h4>Участники (${members.length})</h4>
            ${group && group.ownerId === me ? '<button id="add-member-btn" class="add-member-btn">+</button>' : ''}
        </div>
        <div class="group-call-actions">
            ${
                isInCall
                    ? `
            ${
                isOwner
                    ? `
            <button id="end-group-call-btn" class="end-group-call-btn" title="Завершить звонок для всех">
                📵 Завершить для всех
            </button>
            `
                    : `
            <button id="leave-group-call-btn" class="leave-group-call-btn" title="Покинуть звонок">
                📞 Покинуть звонок
            </button>
            `
            }
            `
                    : hasActiveCall
                      ? `
            <button id="join-group-call-btn" class="join-group-call-btn" title="Подключиться к звонку">
                📞 Подключиться
            </button>
            `
                      : `
            <button id="start-group-call-btn" class="start-group-call-btn" title="Начать групповой звонок">
                📞 Начать звонок
            </button>
            `
            }
        </div>
        ${
            callParticipantsNames.length > 0
                ? `
        <div class="group-call-participants">
            <div class="call-participants-header">📞 В звонке (${callParticipantsNames.length}):</div>
            <div class="call-participants-list">${callParticipantsNames.map((u) => escapeHtml(u)).join(', ')}</div>
        </div>
        `
                : ''
        }
        <ul class="group-members-list">
            ${members
                .map(
                    (m) => `
                <li class="member-item ${m.role}">
                    <span class="member-avatar">👤</span>
                    <span class="member-name">${escapeHtml(m.username)}</span>
                    <span class="member-role">${m.role === 'owner' ? '👑' : m.role === 'admin' ? '⚡' : ''}</span>
                    ${callParticipants && callParticipants.has(m.username) ? '<span class="in-call-badge" title="В звонке">📞</span>' : ''}
                </li>
            `
                )
                .join('')}
        </ul>
    `;

    const addMemberBtn = document.getElementById('add-member-btn');
    if (addMemberBtn) {
        addMemberBtn.addEventListener('click', showAddMemberModal);
    }

    const startCallBtn = document.getElementById('start-group-call-btn');
    if (startCallBtn) {
        startCallBtn.addEventListener('click', startGroupCall);
    }

    const leaveCallBtn = document.getElementById('leave-group-call-btn');
    if (leaveCallBtn) {
        leaveCallBtn.addEventListener('click', () => leaveGroupCall(activeGroupChat));
    }

    const joinCallBtn = document.getElementById('join-group-call-btn');
    if (joinCallBtn) {
        joinCallBtn.addEventListener('click', joinExistingGroupCall);
    }

    const endCallBtn = document.getElementById('end-group-call-btn');
    if (endCallBtn) {
        endCallBtn.addEventListener('click', () => endGroupCallForAll(activeGroupChat));
    }
}

/**
 * Starts a group call.
 */
async function startGroupCall() {
    if (!activeGroupChat) {
        console.warn('No active group chat');
        return;
    }

    const group = groupChats.get(activeGroupChat);
    if (!group) {
        console.warn('Group not found');
        return;
    }

    console.log('Starting group call for:', activeGroupChat, group.name);

    try {
        // Import LiveKit module dynamically
        const livekit = await import('../call/livekit.js');

        // Build room name from group chat
        const roomName = `group-${activeGroupChat}-${Date.now()}`;

        // Connect to LiveKit room
        const room = await livekit.connectLiveKitRoom({ roomName });

        console.log('Connected to group call room:', room.name);

        // Store active group call
        activeGroupCalls.set(activeGroupChat, {
            roomName: room.name,
            startedAt: new Date(),
            groupId: activeGroupChat,
        });

        // Add ourselves to participants
        const me = getCaller() || 'me';
        addGroupCallParticipant(activeGroupChat, me);

        // Sync local avatar (shows avatar when camera is off)
        const avatar = await import('../../media/avatar.js');
        avatar.syncLocalAvatarTile();

        // Notify group members about the call
        sendSignalPayload(
            'group_call_started',
            {
                groupChatId: activeGroupChat,
                roomName: room.name,
                groupName: group.name,
            },
            null
        );

        // Notify server that we joined the call
        sendGroupCallJoined(activeGroupChat);

        // Update UI to show call controls
        renderGroupMembersList(group.members || []);
    } catch (error) {
        console.error('Failed to start group call:', error);
        alert('Не удалось начать звонок: ' + error.message);
    }
}

/**
 * Joins an existing group call.
 */
async function joinExistingGroupCall() {
    if (!activeGroupChat) {
        console.warn('No active group chat');
        return;
    }

    // Get the existing call data
    const callData = activeGroupCalls.get(activeGroupChat);
    if (!callData || !callData.roomName) {
        console.warn('No active call to join in this group');
        return;
    }

    console.log('Joining existing group call:', activeGroupChat, callData.roomName);

    try {
        // Import LiveKit module dynamically
        const livekit = await import('../call/livekit.js');

        // Connect to existing LiveKit room
        const room = await livekit.connectLiveKitRoom({ roomName: callData.roomName });

        console.log('Joined group call room:', room.name);

        // Store active group call for current user
        activeGroupCalls.set(activeGroupChat, {
            roomName: room.name,
            startedAt: callData.startedAt,
            groupId: activeGroupChat,
        });

        // Add ourselves to participants
        const me = getCaller() || 'me';
        addGroupCallParticipant(activeGroupChat, me);

        // Sync local avatar (shows avatar when camera is off)
        const avatar = await import('../../media/avatar.js');
        avatar.syncLocalAvatarTile();

        // Notify server that we joined the call
        sendGroupCallJoined(activeGroupChat);

        // Update UI
        const group = groupChats.get(activeGroupChat);
        if (group) {
            renderGroupMembersList(group.members || []);
        }
    } catch (error) {
        console.error('Failed to join group call:', error);
        alert('Не удалось подключиться к звонку: ' + error.message);
    }
}

/**
 * Ends group call for all participants (owner only).
 * @param {number} groupChatId - Group chat ID
 */
async function endGroupCallForAll(groupChatId) {
    const group = groupChats.get(groupChatId);
    if (!group) {
        console.warn('Group not found');
        return;
    }

    const me = getCaller() || 'me';
    if (group.ownerId !== me) {
        console.warn('Only owner can end call for all');
        return;
    }

    try {
        // Notify server to end the call for everyone
        sendSignalPayload('end_group_call', { groupChatId }, null);

        // Leave LiveKit room
        const livekit = await import('../call/livekit.js');
        if (livekit.hasActiveLiveKitCall()) {
            await livekit.leaveLiveKitCall('group-call-ended');
        }

        // Clear local state
        activeGroupCalls.delete(groupChatId);
        groupCallParticipants.delete(groupChatId);

        // Clear video streams and reset UI state
        const { emptyStreams } = await import('../../media/call-controls.js');
        await emptyStreams();

        // Update UI
        renderGroupChatsList();
        if (activeGroupChat === groupChatId) {
            renderGroupMembersList(group.members || []);
        }
    } catch (error) {
        console.error('Failed to end group call:', error);
        alert('Не удалось завершить звонок: ' + error.message);
    }
}

/**
 * Handles incoming group call invitation.
 * @param {Object} data - Call data
 */
export function handleGroupCallStarted(data) {
    const { groupChatId, roomName, groupName, caller } = data;

    console.log('Group call started:', { groupChatId, roomName, groupName, caller });

    // Store the call data so users can join via "Подключиться" button
    if (groupChatId && roomName) {
        activeGroupCalls.set(groupChatId, {
            roomName: roomName,
            startedAt: new Date(),
            groupId: groupChatId,
        });

        // Initialize participants set with the caller
        if (!groupCallParticipants.has(groupChatId)) {
            groupCallParticipants.set(groupChatId, new Set());
        }
        groupCallParticipants.get(groupChatId).add(caller);

        // Update UI to show call status
        renderGroupChatsList();
    }

    // Show incoming call notification
    showIncomingGroupCallNotification(data);
}

/**
 * Shows notification for incoming group call.
 * @param {Object} data - Call data
 */
function showIncomingGroupCallNotification(data) {
    const { groupChatId, roomName, groupName, caller } = data;

    // Create notification element
    let notification = document.getElementById('group-call-notification');
    if (!notification) {
        notification = document.createElement('div');
        notification.id = 'group-call-notification';
        notification.className = 'group-call-notification';
        document.body.appendChild(notification);
    }

    notification.innerHTML = `
        <div class="group-call-notification-content">
            <div class="group-call-notification-title">
                📞 Групповой звонок
            </div>
            <div class="group-call-notification-info">
                ${escapeHtml(caller)} приглашает вас в звонок группы "${escapeHtml(groupName)}"
            </div>
            <div class="group-call-notification-actions">
                <button id="accept-group-call" class="accept-call-btn">Присоединиться</button>
                <button id="reject-group-call" class="reject-call-btn">Отклонить</button>
            </div>
        </div>
    `;

    notification.classList.remove('hidden');

    // Handle accept
    document.getElementById('accept-group-call').onclick = async () => {
        notification.classList.add('hidden');
        try {
            const livekit = await import('../call/livekit.js');
            const room = await livekit.connectLiveKitRoom({ roomName });

            console.log('Joined group call room from notification:', room.name);

            activeGroupCalls.set(groupChatId, {
                roomName: room.name,
                startedAt: new Date(),
                groupId: groupChatId,
            });

            // Add ourselves to participants
            const me = getCaller() || 'me';
            addGroupCallParticipant(groupChatId, me);

            // Notify server that we joined the call
            sendGroupCallJoined(groupChatId);

            // Sync local avatar (shows avatar when camera is off)
            const avatar = await import('../../media/avatar.js');
            avatar.syncLocalAvatarTile();

            // Open group chat and update UI
            openGroupChat(groupChatId);

            // Update members panel to show we're in the call
            const group = groupChats.get(groupChatId);
            if (group) {
                renderGroupMembersList(group.members || []);
            }
        } catch (error) {
            console.error('Failed to join group call:', error);
            alert('Не удалось присоединиться к звонку: ' + error.message);
        }
    };

    // Handle reject
    document.getElementById('reject-group-call').onclick = () => {
        notification.classList.add('hidden');
    };

    // Auto-hide after 30 seconds
    setTimeout(() => {
        if (!notification.classList.contains('hidden')) {
            notification.classList.add('hidden');
        }
    }, 30000);
}

/**
 * Shows add member modal.
 */
function showAddMemberModal() {
    let modal = document.getElementById('add-member-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'add-member-modal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <h3>Добавить участника</h3>
                <input type="text" id="add-member-input" placeholder="Имя пользователя">
                <div class="modal-actions">
                    <button id="confirm-add-member">Добавить</button>
                    <button id="cancel-add-member">Отмена</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    modal.classList.remove('hidden');

    const input = document.getElementById('add-member-input');
    const confirmBtn = document.getElementById('confirm-add-member');
    const cancelBtn = document.getElementById('cancel-add-member');

    if (input) input.value = '';

    confirmBtn.onclick = () => {
        const username = input.value.trim();
        if (username && activeGroupChat) {
            addGroupMember(activeGroupChat, username);
            modal.classList.add('hidden');
        }
    };

    cancelBtn.onclick = () => {
        modal.classList.add('hidden');
    };
}

/**
 * Shows create group modal.
 */
export function showCreateGroupModal() {
    let modal = document.getElementById('create-group-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'create-group-modal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <h3>Создать групповой чат</h3>
                <input type="text" id="group-name-input" placeholder="Название группы">
                <textarea id="group-desc-input" placeholder="Описание (опционально)"></textarea>
                <div class="modal-actions">
                    <button id="confirm-create-group">Создать</button>
                    <button id="cancel-create-group">Отмена</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    modal.classList.remove('hidden');

    const nameInput = document.getElementById('group-name-input');
    const descInput = document.getElementById('group-desc-input');
    const confirmBtn = document.getElementById('confirm-create-group');
    const cancelBtn = document.getElementById('cancel-create-group');

    if (nameInput) nameInput.value = '';
    if (descInput) descInput.value = '';

    confirmBtn.onclick = () => {
        const name = nameInput.value.trim();
        const description = descInput.value.trim();
        if (name) {
            createGroupChat(name, description);
            modal.classList.add('hidden');
        }
    };

    cancelBtn.onclick = () => {
        modal.classList.add('hidden');
    };
}

/**
 * Updates group chat preview with last message.
 * @param {number} groupChatId - Group chat ID
 * @param {Object} message - Last message
 */
function updateGroupChatPreview(groupChatId, message) {
    if (groupChats.has(groupChatId)) {
        const group = groupChats.get(groupChatId);
        group.lastMessage = message.text;
        group.updatedAt = new Date();
        renderGroupChatsList();
    }
}

/**
 * Escapes HTML special characters.
 * @param {string} text - Text to escape
 * @returns {string}
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Formats timestamp to HH:mm.
 * @param {Date} timestamp - Timestamp
 * @returns {string}
 */
function formatTime(timestamp) {
    const date = new Date(timestamp);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}

/**
 * Simple markdown parser.
 * @param {string} text - Text with markdown
 * @returns {string} HTML string
 */
function parseMarkdown(text) {
    if (!text) return '';
    let html = text;
    html = html.replace(/&/g, '&');
    html = html.replace(/</g, '<');
    html = html.replace(/>/g, '>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    html = html.replace(/\n/g, '<br>');
    return html;
}

/**
 * Gets unread count for a group chat.
 * @param {number} groupChatId - Group chat ID
 * @returns {number}
 */
export function getGroupUnreadCount(groupChatId) {
    // TODO: Implement unread tracking
    return 0;
}

/**
 * Gets group chats map.
 * @returns {Map}
 */
export function getGroupChatsMap() {
    return groupChats;
}

/**
 * Gets group messages map.
 * @returns {Map}
 */
export function getGroupMessages() {
    return groupMessages;
}

// Export for use in group calls
export function getActiveGroupCalls() {
    return activeGroupCalls;
}

export function setActiveGroupCall(groupChatId, callData) {
    activeGroupCalls.set(groupChatId, callData);
}

export function removeActiveGroupCall(groupChatId) {
    activeGroupCalls.delete(groupChatId);
}

/**
 * Checks if user is in an active group call.
 * @param {number} groupChatId - Group chat ID
 * @returns {boolean}
 */
export function isInGroupCall(groupChatId) {
    return activeGroupCalls.has(groupChatId);
}

/**
 * Sends group_call_joined signal to server.
 * @param {number} groupChatId - Group chat ID
 */
export function sendGroupCallJoined(groupChatId) {
    sendSignalPayload('group_call_joined', { groupChatId }, null);
}

/**
 * Sends group_call_left signal to server.
 * @param {number} groupChatId - Group chat ID
 */
export function sendGroupCallLeft(groupChatId) {
    sendSignalPayload('group_call_left', { groupChatId }, null);
}

/**
 * Leaves the current group call.
 * @param {number} groupChatId - Group chat ID
 * @returns {Promise<void>}
 */
export async function leaveGroupCall(groupChatId) {
    const callData = activeGroupCalls.get(groupChatId);
    if (!callData) {
        console.warn('No active group call for groupChatId:', groupChatId);
        return;
    }

    try {
        // Notify server that we left the call
        sendGroupCallLeft(groupChatId);

        // Remove ourselves from participants (keep call data for others)
        const me = getCaller() || 'me';
        removeGroupCallParticipant(groupChatId, me);

        // Leave LiveKit room
        const livekit = await import('../call/livekit.js');
        if (livekit.hasActiveLiveKitCall()) {
            await livekit.leaveLiveKitCall('left-group-call');
        }

        // Clear video streams and reset UI state
        const { emptyStreams } = await import('../../media/call-controls.js');
        await emptyStreams();

        // Check if there are still participants
        const participants = groupCallParticipants.get(groupChatId);
        if (!participants || participants.size === 0) {
            // No participants left, clear the call completely
            activeGroupCalls.delete(groupChatId);
            groupCallParticipants.delete(groupChatId);
        }

        // Update UI
        renderGroupChatsList();
        const group = groupChats.get(groupChatId);
        if (group) {
            renderGroupMembersList(group.members || []);
        }
    } catch (error) {
        console.error('Failed to leave group call:', error);
    }
}

/**
 * Adds a participant to a group call.
 * @param {number} groupChatId - Group chat ID
 * @param {string} username - Participant username
 */
export function addGroupCallParticipant(groupChatId, username) {
    if (!groupChatId || !username) return;

    if (!groupCallParticipants.has(groupChatId)) {
        groupCallParticipants.set(groupChatId, new Set());
    }

    groupCallParticipants.get(groupChatId).add(username);
    renderGroupChatsList();
}

/**
 * Removes a participant from a group call.
 * @param {number} groupChatId - Group chat ID
 * @param {string} username - Participant username
 */
export function removeGroupCallParticipant(groupChatId, username) {
    if (!groupChatId || !username) return;

    const participants = groupCallParticipants.get(groupChatId);
    if (participants) {
        participants.delete(username);
    }
    renderGroupChatsList();
}

/**
 * Gets participants of a group call.
 * @param {number} groupChatId - Group chat ID
 * @returns {Array} Array of usernames
 */
export function getGroupCallParticipants(groupChatId) {
    const participants = groupCallParticipants.get(groupChatId);
    return participants ? Array.from(participants) : [];
}

/**
 * Clears all participants from a group call.
 * @param {number} groupChatId - Group chat ID
 */
export function clearGroupCallParticipants(groupChatId) {
    groupCallParticipants.delete(groupChatId);
    activeGroupCalls.delete(groupChatId);
    renderGroupChatsList();
}

/**
 * Handles active group calls response from server.
 * @param {Object} data - Active group calls data
 */
export function handleActiveGroupCalls(data) {
    console.log('Received active group calls:', data);

    if (!data || !Array.isArray(data.calls)) {
        return;
    }

    const me = getCaller();

    // Clear current state
    activeGroupCalls.clear();
    groupCallParticipants.clear();

    // Populate with server data
    data.calls.forEach((call) => {
        if (call.groupChatId && call.roomName) {
            activeGroupCalls.set(call.groupChatId, {
                roomName: call.roomName,
                startedAt: new Date(call.startedAt || Date.now()),
                groupId: call.groupChatId,
            });

            // Add participants
            if (Array.isArray(call.participants)) {
                const participantsSet = new Set(call.participants);
                groupCallParticipants.set(call.groupChatId, participantsSet);

                // Check if current user was in the call and needs to rejoin
                if (me && call.participants.includes(me)) {
                    // User was in this call - try to reconnect
                    rejoinGroupCall(call.groupChatId, call.roomName);
                }
            }
        }
    });

    // Update UI
    renderGroupChatsList();
}

/**
 * Rejoins a group call after reconnection.
 * @param {number} groupChatId - Group chat ID
 * @param {string} roomName - LiveKit room name
 */
async function rejoinGroupCall(groupChatId, roomName) {
    console.log('Attempting to rejoin group call:', { groupChatId, roomName });

    // Check if we're already in a LiveKit room
    const livekit = await import('../call/livekit.js');
    if (livekit.hasActiveLiveKitCall()) {
        console.log('Already in a LiveKit call, skipping rejoin');
        return;
    }

    // Check if room name is still valid (format: group-{id}-{timestamp})
    if (!roomName || !roomName.startsWith('group-')) {
        console.log('Invalid room name for rejoin:', roomName);
        return;
    }

    try {
        // Attempt to reconnect to LiveKit room
        await livekit.connectLiveKitRoom({ roomName });

        activeGroupCalls.set(groupChatId, {
            roomName,
            startedAt: new Date(),
            groupId: groupChatId,
        });

        // Notify server that we rejoined
        sendGroupCallJoined(groupChatId);

        // Sync local avatar
        const avatar = await import('../../media/avatar.js');
        avatar.syncLocalAvatarTile();

        console.log('Successfully rejoined group call:', groupChatId);
    } catch (error) {
        console.error('Failed to rejoin group call:', error);
        // If rejoin failed, notify server we left
        sendGroupCallLeft(groupChatId);
    }
}

/**
 * Handles group_call_participant_joined event.
 * @param {Object} data - Event data with groupChatId and username
 */
export function handleGroupCallParticipantJoined(data) {
    const { groupChatId, username } = data;
    console.log('Group call participant joined:', { groupChatId, username });

    if (!groupChatId || !username) return;

    addGroupCallParticipant(groupChatId, username);

    // Re-render members list if this is the active group
    if (activeGroupChat === groupChatId) {
        const group = groupChats.get(groupChatId);
        if (group) {
            renderGroupMembersList(group.members || []);
        }
    }
}

/**
 * Handles group_call_participant_left event.
 * @param {Object} data - Event data with groupChatId and username
 */
export function handleGroupCallParticipantLeft(data) {
    const { groupChatId, username } = data;
    console.log('Group call participant left:', { groupChatId, username });

    if (!groupChatId || !username) return;

    removeGroupCallParticipant(groupChatId, username);

    // Re-render members list if this is the active group
    if (activeGroupChat === groupChatId) {
        const group = groupChats.get(groupChatId);
        if (group) {
            renderGroupMembersList(group.members || []);
        }
    }
}

/**
 * Handles group_call_ended event (call ended by owner).
 * @param {Object} data - Event data with groupChatId and endedBy
 */
export async function handleGroupCallEnded(data) {
    const { groupChatId, endedBy } = data;
    console.log('Group call ended by owner:', { groupChatId, endedBy });

    if (!groupChatId) return;

    // Clear call state
    activeGroupCalls.delete(groupChatId);
    groupCallParticipants.delete(groupChatId);

    // Leave LiveKit room if we're in it
    const livekit = await import('../call/livekit.js');
    if (livekit.hasActiveLiveKitCall()) {
        await livekit.leaveLiveKitCall('group-call-ended');
    }

    // Clear video streams and reset UI state
    const { emptyStreams } = await import('../../media/call-controls.js');
    await emptyStreams();

    // Update UI
    renderGroupChatsList();
    if (activeGroupChat === groupChatId) {
        const group = groupChats.get(groupChatId);
        if (group) {
            renderGroupMembersList(group.members || []);
        }
    }
}

/**
 * Initializes group chat event listeners.
 */
export function initGroupChat() {
    console.log('initGroupChat called');
    console.log('createGroupBtn:', createGroupBtn);
    console.log('panelTabs:', panelTabs);

    // Tab switching
    if (panelTabs && panelTabs.length > 0) {
        panelTabs.forEach((tab) => {
            tab.addEventListener('click', () => {
                const tabName = tab.dataset.tab;

                // Update active tab
                panelTabs.forEach((t) => t.classList.remove('active'));
                tab.classList.add('active');

                // Show/hide panels
                if (tabName === 'friends') {
                    if (friendsPanel) friendsPanel.classList.add('active');
                    if (groupsPanel) groupsPanel.classList.remove('active');
                } else if (tabName === 'groups') {
                    if (friendsPanel) friendsPanel.classList.remove('active');
                    if (groupsPanel) groupsPanel.classList.add('active');

                    // Load groups when switching to groups tab
                    getGroupChats();
                }
            });
        });
        console.log('Tab switching initialized');
    } else {
        console.warn('panelTabs not found or empty');
    }

    // Create group button
    if (createGroupBtn) {
        createGroupBtn.addEventListener('click', () => {
            console.log('Create group button clicked');
            showCreateGroupModal();
        });
        console.log('Create group button initialized');
    } else {
        console.warn('createGroupBtn not found');
    }

    console.log('Group chat initialized');
}

// Initialize on module load - but ensure DOM is ready
function safeInitGroupChat() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initGroupChat);
    } else {
        // DOM already loaded, but give other modules time to initialize
        setTimeout(initGroupChat, 0);
    }
}

safeInitGroupChat();
