const userSearchInput = document.getElementById('user-search');
let onlineUsersCache = [];

/**
 * Resolves API URL using current login server settings.
 *
 * @param {string} path - API path.
 * @returns {string}
 */
function resolveApiUrl(path) {
    if (typeof getApiUrl === 'function') {
        return getApiUrl(path);
    }
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `http://81.23.153.140:8080${normalizedPath}`;
}

/**
 * Enables call button only when a valid callee is selected.
 *
 * @returns {void}
 */
function updateCallButtonAvailability() {
    if (!callButton) return;
    const hasCallee = typeof Callee === 'string' && Callee.trim() !== '';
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
function GetOnliners(){
<<<<<<< HEAD
    fetch(resolveApiUrl('/api/v1/getOnline'), {
=======
    fetch('http://' + url + ':8085/api/v1/getOnline', {
>>>>>>> 7c15f138f56ef2994f3ce6c4456814560acb6bf0
        method: 'GET',
        headers: {
        'Content-Type': 'application/json',
        },
    })
    .then(response => response.json())
    .then(async data => {
        logger(data)
        onlineUsersCache = normalizeUsers(data);
        renderUsersList();
    })
    .catch(error => console.error('Error posting data:', error));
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
        .filter((user) => user.username && user.username !== Caller);
}

/**
 * Renders users list with filtering and selected user highlighting.
 *
 * @returns {void}
 */
function renderUsersList() {
    const selectedUserStillOnline = onlineUsersCache.some((user) => user.username === Callee);
    if (Callee && !selectedUserStillOnline) {
        Callee = null;
        if (typeof onCalleeSelected === 'function') {
            onCalleeSelected(null);
        }
    }

    userList.innerHTML = '';
    const query = (userSearchInput?.value || '').trim().toLowerCase();
    const filtered = onlineUsersCache.filter((user) =>
        user.username.toLowerCase().includes(query)
    );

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

        if (Callee === user.username) {
            item.classList.add('selected');
        }

        item.addEventListener('click', () => {
            Callee = user.username;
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
