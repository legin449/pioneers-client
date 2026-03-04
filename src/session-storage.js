const AUTH_SESSION_STORAGE_KEY_BASE = 'pioneers_auth_session';
const AUTH_SESSION_VERSION = 1;
let sessionStorageModePromise = null;
let ipcRendererInstance = null;

/**
 * Resolves auth session storage mode from current build type.
 *
 * @returns {Promise<'packaged'|'test'|'unknown'>}
 */
async function getSessionStorageMode() {
    if (sessionStorageModePromise) {
        return sessionStorageModePromise;
    }

    sessionStorageModePromise = (async () => {
        try {
            const { ipcRenderer } = require('electron');
            const meta = await ipcRenderer.invoke('app-meta:get');
            return meta && meta.isPackaged ? 'packaged' : 'test';
        } catch (error) {
            console.warn('Failed to resolve app packaging mode:', error);
            return 'unknown';
        }
    })();

    return sessionStorageModePromise;
}

/**
 * Builds localStorage key for current app mode.
 *
 * @returns {Promise<string>}
 */
async function getAuthSessionStorageKey() {
    const mode = await getSessionStorageMode();
    return `${AUTH_SESSION_STORAGE_KEY_BASE}:${mode}`;
}

/**
 * Lazily resolves electron ipcRenderer reference.
 *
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
 * Saves auth session into localStorage for current app mode.
 *
 * @param {{username: string, token: string, serverUrl: string, password?: string}} session - Session payload.
 * @returns {Promise<void>}
 */
async function saveAuthSession(session) {
    const payload = {
        version: AUTH_SESSION_VERSION,
        username: session.username,
        token: session.token,
        serverUrl: session.serverUrl,
        password: typeof session.password === 'string' ? session.password : '',
        savedAt: Date.now()
    };
    const mode = await getSessionStorageMode();
    const rawPayload = JSON.stringify(payload);

    if (mode === 'test') {
        const ipcRenderer = getIpcRenderer();
        if (!ipcRenderer) {
            return;
        }
        await ipcRenderer.invoke('auth-session:test:write', rawPayload);
        return;
    }

    const storageKey = await getAuthSessionStorageKey();
    localStorage.setItem(storageKey, rawPayload);
}

/**
 * Removes persisted auth session in current app mode.
 *
 * @returns {Promise<void>}
 */
async function clearAuthSession() {
    const mode = await getSessionStorageMode();
    if (mode === 'test') {
        const ipcRenderer = getIpcRenderer();
        if (!ipcRenderer) {
            return;
        }
        await ipcRenderer.invoke('auth-session:test:clear');
        return;
    }

    const storageKey = await getAuthSessionStorageKey();
    localStorage.removeItem(storageKey);
}

/**
 * Loads auth session from localStorage for current app mode.
 *
 * @returns {Promise<{username: string, token: string, serverUrl: string, password?: string}|null>}
 */
async function loadAuthSession() {
    const mode = await getSessionStorageMode();
    let rawSession = null;

    if (mode === 'test') {
        const ipcRenderer = getIpcRenderer();
        if (!ipcRenderer) {
            return null;
        }
        rawSession = await ipcRenderer.invoke('auth-session:test:read');
    } else {
        const storageKey = await getAuthSessionStorageKey();
        rawSession = localStorage.getItem(storageKey);
    }

    if (!rawSession) {
        return null;
    }

    try {
        const parsed = JSON.parse(rawSession);
        const isValid = parsed
            && parsed.version === AUTH_SESSION_VERSION
            && typeof parsed.username === 'string'
            && parsed.username.trim() !== ''
            && typeof parsed.token === 'string'
            && parsed.token.trim() !== ''
            && typeof parsed.serverUrl === 'string'
            && parsed.serverUrl.trim() !== '';

        if (!isValid) {
            await clearAuthSession();
            return null;
        }

        return {
            username: parsed.username.trim(),
            token: parsed.token.trim(),
            serverUrl: parsed.serverUrl.trim(),
            password: typeof parsed.password === 'string' ? parsed.password : ''
        };
    } catch (_) {
        await clearAuthSession();
        return null;
    }
}
