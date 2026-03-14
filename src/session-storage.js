const AUTH_SESSION_VERSION = 2;
const AUTH_SESSION_STORAGE_KEY = 'pioneers_auth_session_v2';
const AUTH_SESSION_LEGACY_KEYS = [
    'pioneers_auth_session',
    'pioneers_auth_session:packaged',
    'pioneers_auth_session:test',
    'pioneers_auth_session:unknown'
];
let ipcRendererInstance = null;

/**
 * @returns {import('electron').IpcRenderer|null}
 */
function getIpcRenderer() {
    if (ipcRendererInstance) {
        return ipcRendererInstance;
    }

    try {
        const { ipcRenderer } = require('electron');
        ipcRendererInstance = ipcRenderer;
        return ipcRendererInstance;
    } catch (_) {
        return null;
    }
}

/**
 * @returns {{invoke: (channel: string, ...args: unknown[]) => Promise<unknown>}|null}
 */
function getAppBridge() {
    if (typeof window === 'undefined' || !window.appBridge || typeof window.appBridge.invoke !== 'function') {
        return null;
    }

    return window.appBridge;
}

/**
 * Invokes IPC channel via preload bridge or legacy ipcRenderer fallback.
 *
 * @param {string} channel
 * @param {...unknown} args
 * @returns {Promise<unknown>}
 */
async function invokeIpc(channel, ...args) {
    const bridge = getAppBridge();
    if (bridge) {
        return bridge.invoke(channel, ...args);
    }

    const ipcRenderer = getIpcRenderer();
    if (!ipcRenderer) {
        throw new Error('IPC transport is unavailable');
    }

    return ipcRenderer.invoke(channel, ...args);
}

/**
 * @param {unknown} raw
 * @returns {{username: string, password: string, token: string, serverUrl: string, client: string}|null}
 */
function normalizeAuthSession(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const parsed = /** @type {{version?: number, username?: string, password?: string, token?: string, serverUrl?: string, client?: string}} */ (raw);
    const username = typeof parsed.username === 'string' ? parsed.username.trim() : '';
    const password = typeof parsed.password === 'string' ? parsed.password : '';
    const token = typeof parsed.token === 'string' ? parsed.token.trim() : '';
    const serverUrl = typeof parsed.serverUrl === 'string' ? parsed.serverUrl.trim() : '';
    const client = typeof parsed.client === 'string' ? parsed.client.trim() : username;

    if (!username || !password || !serverUrl) {
        return null;
    }

    return {
        username,
        password,
        token,
        serverUrl,
        client: client || username
    };
}

/**
 * @returns {void}
 */
function clearLocalAuthStorage() {
    localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    AUTH_SESSION_LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
}

/**
 * @returns {string|null}
 */
function readRawAuthSessionFromLocalStorage() {
    const current = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (current) {
        return current;
    }

    for (const key of AUTH_SESSION_LEGACY_KEYS) {
        const legacy = localStorage.getItem(key);
        if (!legacy) {
            continue;
        }

        localStorage.setItem(AUTH_SESSION_STORAGE_KEY, legacy);
        return legacy;
    }

    return null;
}

/**
 * @param {string|null|undefined} raw
 * @returns {{username: string, password: string, token: string, serverUrl: string, client: string}|null}
 */
function parseAndValidateRawAuthSession(raw) {
    if (!raw) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw);
        return normalizeAuthSession(parsed);
    } catch (_) {
        return null;
    }
}

/**
 * @param {{username: string, password: string, token?: string, serverUrl: string, client?: string}} session
 * @returns {Promise<void>}
 */
export async function saveAuthSession(session) {
    const payload = {
        version: AUTH_SESSION_VERSION,
        username: String(session.username || '').trim(),
        password: typeof session.password === 'string' ? session.password : '',
        token: typeof session.token === 'string' ? session.token.trim() : '',
        serverUrl: String(session.serverUrl || '').trim(),
        client: String(session.client || session.username || '').trim(),
        savedAt: Date.now()
    };

    const normalized = normalizeAuthSession(payload);
    if (!normalized) {
        return;
    }

    const rawPayload = JSON.stringify(payload);
    localStorage.setItem(AUTH_SESSION_STORAGE_KEY, rawPayload);

    if (!getAppBridge() && !getIpcRenderer()) {
        return;
    }

    try {
        await invokeIpc('auth-session:write', rawPayload);
    } catch (error) {
        console.warn('Failed to write auth session via IPC:', error);
    }
}

/**
 * @returns {Promise<void>}
 */
export async function clearAuthSession() {
    clearLocalAuthStorage();

    if (!getAppBridge() && !getIpcRenderer()) {
        return;
    }

    try {
        await invokeIpc('auth-session:clear');
    } catch (error) {
        console.warn('Failed to clear auth session via IPC:', error);
    }
}

/**
 * @returns {Promise<{username: string, password: string, token: string, serverUrl: string, client: string}|null>}
 */
export async function loadAuthSession() {
    if (getAppBridge() || getIpcRenderer()) {
        try {
            const raw = await invokeIpc('auth-session:read');
            const parsed = parseAndValidateRawAuthSession(raw);
            if (parsed) {
                localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify({
                    version: AUTH_SESSION_VERSION,
                    username: parsed.username,
                    password: parsed.password,
                    token: parsed.token,
                    serverUrl: parsed.serverUrl,
                    client: parsed.client,
                    savedAt: Date.now()
                }));
                return parsed;
            }
        } catch (error) {
            console.warn('Failed to read auth session via IPC:', error);
        }
    }

    const rawLocal = readRawAuthSessionFromLocalStorage();
    const parsedLocal = parseAndValidateRawAuthSession(rawLocal);
    if (parsedLocal) {
        return parsedLocal;
    }

    await clearAuthSession();
    return null;
}
