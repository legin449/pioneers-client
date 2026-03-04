var apiKey
const DEFAULT_SERVER_URL = 'http://81.23.153.140:8080';
const SERVER_URL_STORAGE_KEY = 'pioneers_server_url';
let serverBaseUrl = DEFAULT_SERVER_URL;

/**
 * Normalizes server URL and strips trailing slashes.
 *
 * @param {string} raw - Raw URL from input.
 * @returns {string}
 */
function normalizeServerBaseUrl(raw) {
    const value = (raw || '').trim();
    if (!value) {
        throw new Error('Server URL is required');
    }

    const withProtocol = /^https?:\/\//i.test(value) ? value : `http://${value}`;
    const parsed = new URL(withProtocol);
    if (!parsed.host) {
        throw new Error('Server URL is invalid');
    }

    return `${parsed.protocol}//${parsed.host}`;
}

/**
 * Stores and returns current API base URL.
 *
 * @returns {string}
 */
function getApiBaseUrl() {
    return serverBaseUrl;
}

/**
 * Builds API URL with current server base.
 *
 * @param {string} path - API path.
 * @returns {string}
 */
function getApiUrl(path) {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${getApiBaseUrl()}${normalizedPath}`;
}

/**
 * Builds WebSocket URL from current server base URL.
 *
 * @returns {string}
 */
function getWsUrl() {
    const parsed = new URL(getApiBaseUrl());
    const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${parsed.host}/ws`;
}

/**
 * Updates server URL state and persists it in local storage.
 *
 * @param {string} raw - Raw URL from input.
 * @returns {string}
 */
function setServerBaseUrl(raw) {
    const normalized = normalizeServerBaseUrl(raw);
    serverBaseUrl = normalized;
    localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
    if (serverUrlField) {
        serverUrlField.value = normalized;
    }
    return normalized;
}

const storedServerUrl = localStorage.getItem(SERVER_URL_STORAGE_KEY);
try {
    setServerBaseUrl(storedServerUrl || DEFAULT_SERVER_URL);
} catch (_) {
    setServerBaseUrl(DEFAULT_SERVER_URL);
}

/**
 * Handles login button click: authorizes user, stores token and starts WS session.
 *
 * @returns {Promise<void>}
 */
loginButton.addEventListener("click", async () => {
    try {
        setServerBaseUrl(serverUrlField?.value || '');
    } catch (error) {
        console.error(error);
        alert('Введите корректный Server URL');
        return;
    }

    const postData = {
        username: loginField.value,
        password: passwordField.value
    }
    logger(JSON.stringify(postData))
    fetch(getApiUrl('/api/v1/login'), {
        method: 'POST', // Specify the method
        headers: {
        'Content-Type': 'application/json', // Declare the content type
        },
        body: JSON.stringify(postData), // Convert data to a JSON string
    })
        .then(response => response.json())
        .then(async data => {
            apiKey = data["token"]
            loginPanel.hidden = true
            app.hidden = false
            Caller = loginField.value
            welcome.innerText = Caller
            await connectWS()
        })
        .catch(error => console.error('Error posting data:', error));
})
