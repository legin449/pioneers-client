const DEFAULT_SERVER_URL = 'https://81.23.153.140:8080';
const SERVER_URL_STORAGE_KEY = 'pioneers_server_url';
let serverBaseUrl = DEFAULT_SERVER_URL;

/**
 * Returns whether host is a localhost variant allowed for insecure HTTP.
 *
 * @param {string} hostname
 * @returns {boolean}
 */
function isLocalhostHost(hostname) {
    const normalized = String(hostname || '').trim().toLowerCase();
    return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1';
}

/**
 * Normalizes server URL and strips trailing slashes.
 *
 * @param {string} raw - Raw URL from input.
 * @returns {string}
 */
export function normalizeServerBaseUrl(raw) {
    const value = (raw || '').trim();
    if (!value) {
        throw new Error('Server URL is required');
    }

    const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    const parsed = new URL(withProtocol);
    if (!parsed.host) {
        throw new Error('Server URL is invalid');
    }

    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalhostHost(parsed.hostname))) {
        throw new Error('Insecure protocol is allowed only for localhost. Use https://');
    }

    return `${parsed.protocol}//${parsed.host}`;
}

/**
 * Returns current API base URL.
 *
 * @returns {string}
 */
export function getApiBaseUrl() {
    return serverBaseUrl;
}

/**
 * Builds API URL with current server base.
 *
 * @param {string} path - API path.
 * @returns {string}
 */
export function getApiUrl(path) {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${getApiBaseUrl()}${normalizedPath}`;
}

/**
 * Builds WebSocket URL from current server base URL.
 *
 * @returns {string}
 */
export function getWsUrl() {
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
export function setServerBaseUrl(raw) {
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
