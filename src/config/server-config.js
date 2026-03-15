const DEFAULT_SERVER_URL = 'https://s3.zloilegin.ru';
const SERVER_URL_STORAGE_KEY = 'pioneers_server_url';
const DEFAULT_LIVEKIT_URL = 'wss://livekit.zloilegin.ru';
const DEFAULT_LIVEKIT_TOKEN_PATH = '/api/v1/GetToken';
const LEGACY_DEFAULT_LIVEKIT_TOKEN_URL = 'http://192.168.77.54:8080/api/v1/GetToken';
const LIVEKIT_URL_STORAGE_KEY = 'pioneers_livekit_url';
const LIVEKIT_TOKEN_URL_STORAGE_KEY = 'pioneers_livekit_token_url';
let serverBaseUrl = DEFAULT_SERVER_URL;
let liveKitUrl = DEFAULT_LIVEKIT_URL;
let liveKitTokenUrl = buildLiveKitTokenUrl(DEFAULT_SERVER_URL);

function emitServerUrlChange(serverUrl) {
    const runtime = typeof window !== 'undefined' ? window.AppRuntime : null;
    if (runtime && typeof runtime.emit === 'function') {
        runtime.emit('config:server-url', serverUrl);
    }
}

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
 * Builds LiveKit token endpoint URL from provided server base URL.
 *
 * @param {string} [baseUrl=getApiBaseUrl()]
 * @returns {string}
 */
function buildLiveKitTokenUrl(baseUrl = getApiBaseUrl()) {
    return new URL(DEFAULT_LIVEKIT_TOKEN_PATH, `${baseUrl}/`).toString().replace(/\/$/, '');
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
 * Returns current LiveKit websocket URL.
 *
 * @returns {string}
 */
export function getLiveKitUrl() {
    return liveKitUrl;
}

/**
 * Returns current LiveKit token endpoint URL.
 *
 * @returns {string}
 */
export function getLiveKitTokenUrl() {
    return liveKitTokenUrl;
}

/**
 * Returns whether LiveKit token URL matches the computed default.
 *
 * @param {string} url
 * @param {string} [baseUrl=getApiBaseUrl()]
 * @returns {boolean}
 */
function isDefaultLiveKitTokenUrl(url, baseUrl = getApiBaseUrl()) {
    return url === buildLiveKitTokenUrl(baseUrl) || url === LEGACY_DEFAULT_LIVEKIT_TOKEN_URL;
}

/**
 * Updates LiveKit websocket URL and persists it in local storage.
 *
 * @param {string} raw
 * @returns {string}
 */
export function setLiveKitUrl(raw) {
    const normalized = String(raw || '').trim();
    if (!normalized) {
        throw new Error('LiveKit URL is required');
    }

    const parsed = new URL(normalized);
    if (!/^wss?:$/i.test(parsed.protocol)) {
        throw new Error('LiveKit URL must use ws:// or wss://');
    }

    liveKitUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/$/, '')}`;
    localStorage.setItem(LIVEKIT_URL_STORAGE_KEY, liveKitUrl);
    return liveKitUrl;
}

/**
 * Updates LiveKit token endpoint URL and persists it in local storage.
 *
 * @param {string} raw
 * @returns {string}
 */
export function setLiveKitTokenUrl(raw) {
    const normalized = String(raw || '').trim();
    if (!normalized) {
        throw new Error('LiveKit token URL is required');
    }

    const parsed = new URL(normalized, getApiBaseUrl());
    if (!/^https?:$/i.test(parsed.protocol)) {
        throw new Error('LiveKit token URL must use http:// or https://');
    }

    liveKitTokenUrl = parsed.toString().replace(/\/$/, '');
    localStorage.setItem(LIVEKIT_TOKEN_URL_STORAGE_KEY, liveKitTokenUrl);
    return liveKitTokenUrl;
}

/**
 * Updates server URL state and persists it in local storage.
 *
 * @param {string} raw - Raw URL from input.
 * @returns {string}
 */
export function setServerBaseUrl(raw) {
    const previousServerBaseUrl = serverBaseUrl;
    const shouldSyncLiveKitTokenUrl = isDefaultLiveKitTokenUrl(liveKitTokenUrl, previousServerBaseUrl);
    const normalized = normalizeServerBaseUrl(raw);
    serverBaseUrl = normalized;
    localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);

    if (shouldSyncLiveKitTokenUrl) {
        liveKitTokenUrl = buildLiveKitTokenUrl(normalized);
        localStorage.setItem(LIVEKIT_TOKEN_URL_STORAGE_KEY, liveKitTokenUrl);
    }

    emitServerUrlChange(normalized);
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

function initLiveKitConfig() {
    const storedLiveKitUrl = localStorage.getItem(LIVEKIT_URL_STORAGE_KEY);
    const storedLiveKitTokenUrl = localStorage.getItem(LIVEKIT_TOKEN_URL_STORAGE_KEY);

    try {
        setLiveKitUrl(storedLiveKitUrl || DEFAULT_LIVEKIT_URL);
    } catch (_) {
        setLiveKitUrl(DEFAULT_LIVEKIT_URL);
    }

    try {
        setLiveKitTokenUrl(storedLiveKitTokenUrl || buildLiveKitTokenUrl());
    } catch (_) {
        setLiveKitTokenUrl(buildLiveKitTokenUrl());
    }
}

initServerBaseUrl();
initLiveKitConfig();
