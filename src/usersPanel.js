const userSearchInput = document.getElementById('user-search');
let onlineUsersCache = [];

if (userSearchInput) {
    userSearchInput.addEventListener('input', () => {
        renderUsersList();
    });
}

function GetOnliners(){
    fetch('http://81.23.153.140:8080/api/v1/getOnline', {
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

function renderUsersList() {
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
}
