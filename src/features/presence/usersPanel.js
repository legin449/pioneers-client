import { getApiKey, getCallee, getCaller, setCallee, getUserId } from '../auth/auth-state.js';
import { inviteUserToActiveLiveKitRoom } from '../call/livekit.js';
import { callButton, userList } from '../../ui/dom-elements.js';
import { logger } from '../../ui/app-status.js';
import { t } from '../../ui/i18n.js';
import { updateCallActionButtonState } from '../../media/call-controls.js';
import { onCalleeSelected } from '../chat/chat.js';
import { updateUsernameMapping, resolveUserIdByUsername, findChatByParticipants } from '../chat/chat-api.js';
import { getApiUrl } from '../../config/server-config.js';
import { openSoundpadCentered } from '../call/soundpad.js';

const userSearchInput = document.getElementById('user-search');
let onlineUsersCache = [];
let userInviteMenu = null;
let userInviteMenuTarget = null;
let usersPanelInitialized = false;

function getCurrentUsernames() {
    const runtimeAuth = window.AppRuntime?.state?.auth?.authState || null;
    const candidates = [
        getCaller(),
        runtimeAuth?.username,
        runtimeAuth?.client
    ];

    return new Set(
        candidates
            .map((value) => (typeof value === 'string' ? value.trim().toLowerCase() : ''))
            .filter(Boolean)
    );
}

function isCurrentUser(username) {
    if (typeof username !== 'string') {
        return false;
    }

    return getCurrentUsernames().has(username.trim().toLowerCase());
}

function getCurrentCallee() {
    return getCallee();
}

function setCurrentCallee(value) {
    setCallee(value);
}

async function authFetch(path, init = {}, options = {}) {
    const { retryOnUnauthorized = true } = options;
    const token = getApiKey() || '';

    let response = await fetch(getApiUrl(path), {
        ...init,
        headers: {
            ...(init.headers || {}),
            'Authorization': `Bearer ${token}`
        }
    });

    if (response.status === 401 && retryOnUnauthorized) {
        const refreshAuthToken = window.AppRuntime?.state?.auth?.actions?.refreshAuthToken;
        if (typeof refreshAuthToken === 'function') {
            const refreshed = await refreshAuthToken({ silent: true });
            if (refreshed) {
                response = await fetch(getApiUrl(path), {
                    ...init,
                    headers: {
                        ...(init.headers || {}),
                        'Authorization': `Bearer ${getApiKey() || ''}`
                    }
                });
            }
        }
    }

    return response;
}

function hasActiveLiveKitRoom() {
    return Boolean(window.AppRuntime?.state?.livekit?.roomName || window.AppRuntime?.state?.livekit?.room);
}

function inviteUserToCurrentRoom(username) {
    return inviteUserToActiveLiveKitRoom(username);
}

function closeUserInviteMenu() {
    if (!userInviteMenu) {
        return;
    }

    userInviteMenu.classList.remove('show');
    userInviteMenuTarget = null;
}

function ensureUserInviteMenu() {
    if (userInviteMenu) {
        return userInviteMenu;
    }

    const menu = document.createElement('div');
    menu.className = 'user-context-menu';
    menu.hidden = false;

    const inviteButton = document.createElement('button');
    inviteButton.type = 'button';
    inviteButton.className = 'user-context-menu-item';
    inviteButton.dataset.action = 'invite-room';
    inviteButton.textContent = t('users.inviteToRoom');

    inviteButton.addEventListener('click', async () => {
        const targetUser = userInviteMenuTarget;
        if (!targetUser) {
            closeUserInviteMenu();
            return;
        }

        try {
            await Promise.resolve(inviteUserToCurrentRoom(targetUser));
            logger({
                scope: 'users-panel',
                action: 'room-invite-sent',
                username: targetUser
            });
        } catch (error) {
            console.error('Failed to invite user to current room:', error);
            logger({
                scope: 'users-panel',
                action: 'room-invite-failed',
                username: targetUser,
                error: String(error)
            });
        } finally {
            closeUserInviteMenu();
        }
    });

    // Soundpad button
    const soundpadButton = document.createElement('button');
    soundpadButton.type = 'button';
    soundpadButton.className = 'user-context-menu-item';
    soundpadButton.dataset.action = 'soundpad';
    soundpadButton.textContent = t('soundpad.title') || 'Soundpad';

    soundpadButton.addEventListener('click', async () => {
        const targetUser = userInviteMenuTarget;
        if (!targetUser) {
            closeUserInviteMenu();
            return;
        }

        try {
            // Get user ID from username
            const userId = resolveUserIdByUsername(targetUser);
            const myUserId = getUserId();
            
            if (!userId || !myUserId) {
                console.warn('Cannot open soundpad: user ID not found');
                closeUserInviteMenu();
                return;
            }

            // Find existing chat with this user
            let chat = findChatByParticipants([myUserId, userId]);
            
            if (!chat) {
                // Need to create a chat first - use createChat API
                const { createChat } = await import('../chat/chat-api.js');
                const result = await createChat(`Chat with ${targetUser}`, [
                    { user_id: myUserId },
                    { user_id: userId }
                ]);
                
                if (result && result.id) {
                    // Refresh chat mapping
                    await import('../chat/chat-api.js').then(m => m.getChats());
                    chat = findChatByParticipants([myUserId, userId]);
                }
            }

            if (chat && chat.chatId) {
                closeUserInviteMenu();
                openSoundpadCentered(chat.chatId);
            } else {
                console.warn('Cannot open soundpad: no chat found');
            }
        } catch (error) {
            console.error('Failed to open soundpad:', error);
        }
    });

    menu.appendChild(inviteButton);
    menu.appendChild(soundpadButton);
    document.body.appendChild(menu);

    document.addEventListener('click', (event) => {
        if (!menu.contains(event.target)) {
            closeUserInviteMenu();
        }
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeUserInviteMenu();
        }
    });
    window.addEventListener('blur', closeUserInviteMenu);
    window.addEventListener('resize', closeUserInviteMenu);
    document.addEventListener('scroll', closeUserInviteMenu, true);

    userInviteMenu = menu;
    return menu;
}

function openUserInviteMenu(username, anchorX, anchorY) {
    const menu = ensureUserInviteMenu();
    const inviteButton = menu.querySelector('[data-action="invite-room"]');
    const canInvite = hasActiveLiveKitRoom();

    if (inviteButton) {
        inviteButton.disabled = !canInvite;
        inviteButton.textContent = canInvite
            ? t('users.inviteUserToRoom', { user: username })
            : t('users.noActiveRoom');
    }

    userInviteMenuTarget = username;
    menu.style.left = '0px';
    menu.style.top = '0px';
    menu.classList.add('show');

    const rect = menu.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    const nextLeft = Math.min(anchorX, maxLeft);
    const nextTop = Math.min(anchorY, maxTop);

    menu.style.left = `${nextLeft}px`;
    menu.style.top = `${nextTop}px`;
}

function notifyCalleeSelected(username) {
    if (typeof onCalleeSelected === 'function') {
        onCalleeSelected(username);
    }
}

function selectUser(username) {
    setCurrentCallee(username);
    renderUsersList();
    notifyCalleeSelected(username);
}

function updateCallButtonAvailability() {
    updateCallActionButtonState();

    if (!callButton) return;
    const callee = getCurrentCallee();
    const hasCallee = typeof callee === 'string' && callee.trim() !== '';
    callButton.disabled = !hasCallee;
}

function onUserSearchInput() {
    renderUsersList();
}

export async function GetOnliners() {
    try {
        const response = await authFetch('/api/v1/getOnline', {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`Failed to get online users: ${response.status}`);
        }

        const data = await response.json();
        logger(data);
        onlineUsersCache = normalizeUsers(data);
        updateUsernameMapping(data);
        renderUsersList();
    } catch (error) {
        console.error('Error loading online users:', error);
    }
}

function normalizeUsers(data) {
    if (!Array.isArray(data)) {
        return [];
    }
    return data
        .map((entry) => {
            if (typeof entry === 'string') {
                return { username: entry, online: true };
            }

            if (entry && typeof entry === 'object') {
                return {
                    user_id: entry.id,
                    username: entry.username || entry.name || '',
                    online: entry.online !== false
                };
            }

            return { username: '', online: false };
        })
        .filter((user) => user.username && !isCurrentUser(user.username));
}

function getFilteredUsers(query) {
    return onlineUsersCache
        .filter((user) => !isCurrentUser(user.username))
        .filter((user) => user.username.toLowerCase().includes(query))
        .sort((a, b) => {
            if (a.online !== b.online) {
                return a.online ? -1 : 1;
            }

            return a.username.localeCompare(b.username, undefined, { sensitivity: 'base' });
        });
}

function createUserItem(user, selectedUsername) {
    const item = document.createElement('li');
    item.className = 'user-item';
    item.dataset.username = user.username;

    const left = document.createElement('div');
    left.className = 'user-item-main';

    const status = document.createElement('span');
    status.className = `user-status-dot ${user.online ? 'online' : 'offline'}`;
    status.title = user.online ? t('common.onlineTitle') : t('common.offlineTitle');

    const name = document.createElement('span');
    name.className = 'user-name';
    name.textContent = user.username;

    left.appendChild(status);
    left.appendChild(name);

    const state = document.createElement('span');
    state.className = 'user-presence';
    state.textContent = user.online ? t('common.online') : t('common.offline');

    item.appendChild(left);
    item.appendChild(state);

    if (selectedUsername === user.username) {
        item.classList.add('selected');
    }

    item.addEventListener('click', () => {
        selectUser(user.username);
        logger(user.username);
    });

    item.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        selectUser(user.username);
        openUserInviteMenu(user.username, event.clientX, event.clientY);
    });

    return item;
}

function renderUsersList() {
    const selectedUsername = getCurrentCallee();
    const selectedUserStillOnline = onlineUsersCache.some((user) => user.username === selectedUsername);
    if (selectedUsername && !selectedUserStillOnline) {
        setCurrentCallee(null);
        notifyCalleeSelected(null);
    }

    userList.innerHTML = '';
    const query = (userSearchInput?.value || '').trim().toLowerCase();
    const filtered = getFilteredUsers(query);

    filtered.forEach((user) => {
        userList.appendChild(createUserItem(user, selectedUsername));
    });

    updateCallButtonAvailability();
}

export function initUsersPanel() {
    if (usersPanelInitialized) {
        return;
    }

    if (userSearchInput) {
        userSearchInput.addEventListener('input', onUserSearchInput);
    }

    updateCallButtonAvailability();
    usersPanelInitialized = true;
}
