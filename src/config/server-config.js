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
 * Returns current API base URL.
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
    return normalized;
}

/**
 * Initializes server URL from local storage with fallback to default URL.
 *
 * @returns {string}
 */
function initServerBaseUrl() {
    const storedServerUrl = localStorage.getItem(SERVER_URL_STORAGE_KEY);
    try {
        return setServerBaseUrl(storedServerUrl || DEFAULT_SERVER_URL);
    } catch (_) {
        return setServerBaseUrl(DEFAULT_SERVER_URL);
    }
}

initServerBaseUrl();
