import { getCallee, getCaller, setCallee } from '../auth/auth-state.js';
import { authFetch } from '../auth/login.js';
import { inviteUserToActiveLiveKitRoom } from '../call/livekit.js';
import { callButton, userList } from '../../ui/dom-elements.js';
import { logger } from '../../ui/app-status.js';
import { t } from '../../ui/i18n.js';
import { updateCallActionButtonState } from '../../media/call-controls.js';
import { onCalleeSelected, getUnreadCount, getLastInteraction } from '../chat/chat.js';

const userSearchInput = document.getElementById('user-search');
let onlineUsersCache = [];
let userInviteMenu = null;
let userInviteMenuTarget = null;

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

    menu.appendChild(inviteButton);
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

/**
 * Enables call button only when a valid callee is selected.
 *
 * @returns {void}
 */
function updateCallButtonAvailability() {
    updateCallActionButtonState();

    if (!callButton) return;
    const callee = getCurrentCallee();
    const hasCallee = typeof callee === 'string' && callee.trim() !== '';
    callButton.disabled = !hasCallee;
}

if (userSearchInput) {
    userSearchInput.addEventListener('input', () => {
        renderUsersList();
    });
}

/**
 * Fetches online users list from backend and refreshes users panel cache.
 *
 * @returns {void}
 */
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
        renderUsersList();
    } catch (error) {
        console.error('Error loading online users:', error);
    }
}

/**
 * Normalizes raw backend users payload to unified shape.
 *
 * @param {unknown} data - Raw API response.
 * @returns {Array<{username: string, online: boolean}>}
 */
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
            // Sort by last interaction (most recent first)
            const aLastInteraction = getLastInteraction(a.username);
            const bLastInteraction = getLastInteraction(b.username);
            if (aLastInteraction !== bLastInteraction) {
                return bLastInteraction - aLastInteraction;
            }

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
    
    // Add unread badge
    const unreadCount = getUnreadCount(user.username);
    if (unreadCount > 0) {
        const badge = document.createElement('span');
        badge.className = 'unread-badge';
        badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
        left.appendChild(badge);
    }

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

/**
 * Renders users list with filtering and selected user highlighting.
 *
 * @returns {void}
 */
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

export { renderUsersList };

updateCallButtonAvailability();
