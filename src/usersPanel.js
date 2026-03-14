import {getApiUrl} from './config/server-config.js';
import { setCallee as setAuthCallee } from './auth-state.js';
import {callButton, userList} from './ui/dom-elements.js';
import { logger } from './ui/app-status.js';
import { updateCallActionButtonState } from './media/call-controls.js';
const userSearchInput = document.getElementById('user-search');
let onlineUsersCache = [];

function getCurrentCaller() {
    return window.AppRuntime?.state?.call?.caller || window.Caller || null;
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
        .filter((user) => user.username && user.username !== getCurrentCaller());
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
        status.title = user.online ? 'Online' : 'Offline';

        const name = document.createElement('span');
        name.className = 'user-name';
        name.textContent = user.username;

        left.appendChild(status);
        left.appendChild(name);

        const state = document.createElement('span');
        state.className = 'user-presence';
        state.textContent = user.online ? 'online' : 'offline';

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

        userList.appendChild(item);
    });

    updateCallButtonAvailability();
}

updateCallButtonAvailability();

if (typeof window !== 'undefined') {
    window.GetOnliners = GetOnliners;
}
