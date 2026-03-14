import {getApiUrl} from '../../config/server-config.js';
import { setCallee as setAuthCallee } from '../auth/auth-state.js';
import {callButton, userList} from '../../ui/dom-elements.js';
import { logger } from '../../ui/app-status.js';
import { t } from '../../ui/i18n.js';
import { updateCallActionButtonState } from '../../media/call-controls.js';
const userSearchInput = document.getElementById('user-search');
let onlineUsersCache = [];
let userInviteMenu = null;
let userInviteMenuTarget = null;

function getCurrentCaller() {
    return window.AppRuntime?.state?.call?.caller || window.Caller || null;
}

function getCurrentUsernames() {
    const runtimeAuth = window.AppRuntime?.state?.auth?.authState || null;
    const candidates = [
        getCurrentCaller(),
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
    return window.AppRuntime?.state?.call?.callee || window.Callee || null;
}

function setCurrentCallee(value) {
    setAuthCallee(value);
    if (typeof window !== 'undefined') {
        window.Callee = value;
    }
}

function getCurrentApiKey() {
    return window.AppRuntime?.state?.auth?.apiKey || window.apiKey || '';
}

function getAuthFetch() {
    return typeof window !== 'undefined' && typeof window.authFetch === 'function'
        ? window.authFetch
        : null;
}

function hasActiveLiveKitRoom() {
    return Boolean(window.AppRuntime?.state?.livekit?.roomName || window.livekitRoomName || window.livekitRoom);
}

function inviteUserToCurrentRoom(username) {
    if (typeof window === 'undefined' || typeof window.inviteUserToActiveLiveKitRoom !== 'function') {
        throw new Error('LiveKit room invite API is unavailable');
    }

    return window.inviteUserToActiveLiveKitRoom(username);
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
        let response;
        const authFetch = getAuthFetch();
        if (authFetch) {
            response = await authFetch('/api/v1/getOnline', {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
        } else {
            response = await fetch(getApiUrl('/api/v1/getOnline'), {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + getCurrentApiKey()
                }
            });
        }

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

/**
 * Renders users list with filtering and selected user highlighting.
 *
 * @returns {void}
 */
function renderUsersList() {
    const callee = getCurrentCallee();
    const selectedUserStillOnline = onlineUsersCache.some((user) => user.username === callee);
    if (callee && !selectedUserStillOnline) {
        setCurrentCallee(null);
        if (typeof onCalleeSelected === 'function') {
            onCalleeSelected(null);
        }
    }

    userList.innerHTML = '';
    const query = (userSearchInput?.value || '').trim().toLowerCase();
    const filtered = onlineUsersCache
        .filter((user) => !isCurrentUser(user.username))
        .filter((user) => user.username.toLowerCase().includes(query))
        .sort((a, b) => {
            if (a.online !== b.online) {
                return a.online ? -1 : 1;
            }
            return a.username.localeCompare(b.username, undefined, { sensitivity: 'base' });
        });

    filtered.forEach((user) => {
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

        if (callee === user.username) {
            item.classList.add('selected');
        }

        item.addEventListener('click', () => {
            setCurrentCallee(user.username);
            renderUsersList();
            if (typeof onCalleeSelected === 'function') {
                onCalleeSelected(user.username);
            }
            logger(user.username);
        });

        item.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            setCurrentCallee(user.username);
            renderUsersList();
            if (typeof onCalleeSelected === 'function') {
                onCalleeSelected(user.username);
            }
            openUserInviteMenu(user.username, event.clientX, event.clientY);
        });

        userList.appendChild(item);
    });

    updateCallButtonAvailability();
}

updateCallButtonAvailability();

if (typeof window !== 'undefined') {
    window.GetOnliners = GetOnliners;
}
