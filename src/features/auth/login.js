import {loginButton, logoutButton, loginField, passwordField, serverUrlField, loginPanel, app} from '../../ui/dom-elements.js';
import {getApiUrl, normalizeServerBaseUrl, getApiBaseUrl, setServerBaseUrl} from '../../config/server-config.js';
// socket imported dynamically to avoid circular dependency
import {saveAuthSession, clearAuthSession, loadAuthSession} from './session-storage.js';
import {resetCallSession} from '../../core/call-session-runtime.js';
import {connectWS, clearWsReconnectTimer, setManualWsReconnectVisibility} from '../presence/websocket.js';
import {Caller, Callee, apiKey, setCaller, setCallee, setApiKey} from './auth-state.js';
import { t } from '../../ui/i18n.js';
const AUTH_SESSION_BACKUP_KEY = 'pioneers_auth_session_backup';

const runtimeState = window.AppRuntime?.state || null;
const fallbackAuthState = {
    username: '',
    password: '',
    client: ''
};
let fallbackTokenRefreshPromise = null;

function getAuthStateStore() {
    if (!runtimeState?.auth) {
        return fallbackAuthState;
    }

    if (!runtimeState.auth.authState || typeof runtimeState.auth.authState !== 'object') {
        runtimeState.auth.authState = { ...fallbackAuthState };
    }

    return runtimeState.auth.authState;
}

function getTokenRefreshPromise() {
    return runtimeState?.auth?.tokenRefreshPromise || fallbackTokenRefreshPromise;
}

function setTokenRefreshPromise(promise) {
    if (runtimeState?.auth) {
        runtimeState.auth.tokenRefreshPromise = promise;
        return;
    }

    fallbackTokenRefreshPromise = promise;
}

function getWsRuntimeState() {
    return runtimeState?.ws || null;
}

if (serverUrlField) {
    serverUrlField.value = getApiBaseUrl();
}

/**
 * Updates server URL state and persists it in local storage.
 *
 * @param {string} raw - Raw URL from input.
 * @returns {string}
 */

/**
 * Returns current API base URL.
 *
 * @returns {string}
 */

/**
 * Synchronizes in-memory auth fields.
 *
 * @param {{username?: string, password?: string, token?: string, client?: string}} payload
 * @returns {void}
 */
function applyAuthState(payload = {}) {
    const authState = getAuthStateStore();

    if (typeof payload.username === 'string') {
        authState.username = payload.username.trim();
    }

    if (typeof payload.password === 'string') {
        authState.password = payload.password;
    }

    if (typeof payload.client === 'string') {
        authState.client = payload.client.trim();
    }

    if (typeof payload.token === 'string') {
        setApiKey(payload.token.trim());
    }
}

/**
 * Returns current auth credentials from memory or form fields.
 *
 * @returns {{username: string, password: string, client: string}}
 */
function getCurrentAuthCredentials() {
    const authState = getAuthStateStore();
    const username = (authState.username || loginField?.value || '').trim();
    const password = authState.password || passwordField?.value || '';
    const client = (authState.client || username).trim();

    return {
        username,
        password,
        client
    };
}

/**
 * Reads backup auth session from dedicated localStorage key.
 *
 * @returns {{username: string, password: string, token: string, serverUrl: string, client: string}|null}
 */
function loadBackupAuthSession() {
    const raw = localStorage.getItem(AUTH_SESSION_BACKUP_KEY);
    if (!raw) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw);
        const username = String(parsed?.username || '').trim();
        const password = typeof parsed?.password === 'string' ? parsed.password : '';
        const token = String(parsed?.token || '').trim();
        const serverUrl = String(parsed?.serverUrl || '').trim();
        const client = String(parsed?.client || username).trim();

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
    } catch (_) {
        return null;
    }
}

/**
 * Saves auth session for startup restore and token refresh.
 *
 * @returns {void}
 */
async function persistAuthSession() {
    const { username, password, client } = getCurrentAuthCredentials();
    const session = {
        username,
        password,
        token: String(apiKey || ''),
        client,
        serverUrl: getApiBaseUrl()
    };

    if (!username || !password || !session.serverUrl) {
        return;
    }

    if (typeof saveAuthSession === 'function') {
        await saveAuthSession(session);
    }
    localStorage.setItem(AUTH_SESSION_BACKUP_KEY, JSON.stringify(session));
}

/**
 * Clears all stored auth data.
 *
 * @returns {void}
 */
async function clearStoredAuthSession() {
    if (typeof clearAuthSession === 'function') {
        await clearAuthSession();
    }
    localStorage.removeItem(AUTH_SESSION_BACKUP_KEY);
}

/**
 * Requests a fresh access token by username/password.
 *
 * @param {string} username
 * @param {string} password
 * @returns {Promise<string>}
 */
async function requestTokenByCredentials(username, password) {
    const response = await fetch(getApiUrl('/api/v1/login'), {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data || typeof data.token !== 'string' || !data.token.trim()) {
        throw new Error(data?.message || `Auth failed: ${response.status}`);
    }

    return data.token.trim();
}

/**
 * Refreshes access token using stored credentials.
 *
 * @param {{silent?: boolean}} options
 * @returns {Promise<boolean>}
 */
async function refreshAuthToken(options = {}) {
    const activeRefreshPromise = getTokenRefreshPromise();
    if (activeRefreshPromise) {
        return activeRefreshPromise;
    }

    const { silent = false } = options;
    const nextRefreshPromise = (async () => {
        const { username, password, client } = getCurrentAuthCredentials();
        if (!username || !password) {
            if (!silent) {
                alert(t('auth.tokenRefreshMissingCreds'));
            }
            return false;
        }

        try {
            const nextToken = await requestTokenByCredentials(username, password);
            applyAuthState({ username, password, client, token: nextToken });
            await persistAuthSession();
            return true;
        } catch (error) {
            console.error('Token refresh failed:', error);
            if (!silent) {
                alert(t('auth.tokenRefreshFailed'));
            }
            return false;
        } finally {
            setTokenRefreshPromise(null);
        }
    })();

    setTokenRefreshPromise(nextRefreshPromise);
    return nextRefreshPromise;
}

/**
 * Performs API request with automatic token refresh/retry on 401.
 *
 * @param {string} path
 * @param {RequestInit} init
 * @param {{retryOnUnauthorized?: boolean}} options
 * @returns {Promise<Response>}
 */
async function authFetch(path, init = {}, options = {}) {
    const { retryOnUnauthorized = true } = options;

    if (!apiKey) {
        await refreshAuthToken({ silent: true });
    }

    let response = await fetch(getApiUrl(path), {
        ...init,
        headers: {
            ...(init.headers || {}),
            'Authorization': `Bearer ${apiKey || ''}`
        }
    });

    if (response.status === 401 && retryOnUnauthorized) {
        const refreshed = await refreshAuthToken({ silent: true });
        if (refreshed) {
            response = await fetch(getApiUrl(path), {
                ...init,
                headers: {
                    ...(init.headers || {}),
                    'Authorization': `Bearer ${apiKey}`
                }
            });
        }
    }

    return response;
}

/**
 * Applies authenticated UI state.
 *
 * @param {string} username
 * @param {string} client
 * @returns {void}
 */
function applyAuthorizedUiState(username, client) {
    const callerName = (client || username).trim();
    setCaller(callerName);
    welcome.innerText = callerName;
    loginPanel.hidden = true;
    app.hidden = false;
}

/**
 * Waits until websocket connector becomes available.
 *
 * @returns {Promise<boolean>}
 */
function waitForConnectWS() {
    return new Promise((resolve) => {
        const startedAt = Date.now();
        const maxWaitMs = 5000;

        const check = () => {
            if (typeof connectWS === 'function') {
                resolve(true);
                return;
            }

            if (Date.now() - startedAt > maxWaitMs) {
                resolve(false);
                return;
            }

            setTimeout(check, 50);
        };

        check();
    });
}

/**
 * Safely starts signaling websocket.
 *
 * @returns {Promise<void>}
 */
async function safeConnectWS() {
    const available = await waitForConnectWS();
    if (!available) {
        console.warn('connectWS is unavailable after startup timeout');
        return;
    }

    try {
        await connectWS();
    } catch (error) {
        console.error('connectWS failed:', error);
    }
}

/**
 * Clears active session, closes signaling and returns to login view.
 *
 * @param {{clearStoredSession?: boolean}} options
 * @returns {Promise<void>}
 */
async function performLogout(options = {}) {
    const { clearStoredSession = true } = options;
    const wsRuntimeState = getWsRuntimeState();

    if (wsRuntimeState) {
        wsRuntimeState.wsShouldReconnect = false;
        wsRuntimeState.wsManualReconnectRequired = false;
        wsRuntimeState.wsReconnectStartedAt = null;
    }
    if (typeof clearWsReconnectTimer === 'function') {
        clearWsReconnectTimer();
    }
    if (typeof setManualWsReconnectVisibility === 'function') {
        setManualWsReconnectVisibility(false);
    }

    const currentSocket = runtimeState?.ws?.socket || window.socket || null;
    if (currentSocket && (currentSocket.readyState === WebSocket.OPEN || currentSocket.readyState === WebSocket.CONNECTING)) {
        try {
            currentSocket.close(1000, 'logout');
        } catch (error) {
            console.warn('Failed to close websocket during logout:', error);
        }
    }

    if (typeof resetCallSession === 'function') {
        resetCallSession('logout');
    }

    setApiKey('');
    setCaller(null);
    setCallee(null);
    if (runtimeState?.auth) {
        runtimeState.auth.authState = { username: '', password: '', client: '' };
    } else {
        fallbackAuthState.username = '';
        fallbackAuthState.password = '';
        fallbackAuthState.client = '';
    }
    setTokenRefreshPromise(null);

    loginPanel.hidden = false;
    app.hidden = true;
    welcome.innerText = t('common.guest');

    if (clearStoredSession) {
        await clearStoredAuthSession();
    }

    if (serverUrlField) {
        serverUrlField.placeholder = t('auth.serverUrlPlaceholder');
    }
    if (loginField) {
        loginField.placeholder = t('auth.usernamePlaceholder');
    }
    if (passwordField) {
        passwordField.placeholder = t('auth.passwordPlaceholder');
    }
}

/**
 * Handles login button click.
 *
 * @returns {Promise<void>}
 */
async function loginWithForm() {
    try {
        const normalizedServerUrl = setServerBaseUrl(serverUrlField?.value || '');
        if (serverUrlField) {
            serverUrlField.value = normalizedServerUrl;
        }
    } catch (error) {
        console.error(error);
        alert(t('auth.invalidServerUrl'));
        return;
    }

    const username = (loginField?.value || '').trim();
    const password = passwordField?.value || '';
    if (!username || !password) {
        alert(t('auth.loginPasswordMissing'));
        return;
    }

    applyAuthState({ username, password, client: username, token: '' });
    const refreshed = await refreshAuthToken({ silent: false });
    if (!refreshed || !apiKey) {
        return;
    }

    applyAuthorizedUiState(username, username);
    await persistAuthSession();
    await safeConnectWS();
}

/**
 * Restores previous auth session on app start.
 *
 * @returns {Promise<void>}
 */
async function restoreAuthSessionOnStartup() {
    const stored = (typeof loadAuthSession === 'function' && await loadAuthSession()) || loadBackupAuthSession();
    if (!stored) {
        return;
    }

    try {
        const normalizedServerUrl = setServerBaseUrl(stored.serverUrl || '');
        if (serverUrlField) {
            serverUrlField.value = normalizedServerUrl;
        }
    } catch (error) {
        console.warn('Stored server URL is invalid, clearing auth session:', error);
        await clearStoredAuthSession();
        return;
    }

    if (loginField) {
        loginField.value = stored.username;
    }
    if (passwordField) {
        passwordField.value = stored.password;
    }

    applyAuthState({
        username: stored.username,
        password: stored.password,
        client: stored.client || stored.username,
        token: stored.token || ''
    });

    if (!apiKey) {
        const refreshed = await refreshAuthToken({ silent: true });
        if (!refreshed) {
            return;
        }
    }

    applyAuthorizedUiState(stored.username, stored.client || stored.username);
    await persistAuthSession();
    await safeConnectWS();
}

loginButton.addEventListener('click', () => {
    loginWithForm();
});

if (logoutButton) {
    logoutButton.addEventListener('click', () => {
        performLogout();
    });
}

if (typeof window !== 'undefined') {
    window.authFetch = authFetch;
    window.refreshAuthToken = refreshAuthToken;
    window.performLogout = performLogout;
}

[serverUrlField, loginField, passwordField].forEach((field) => {
    if (!field) {
        return;
    }

    field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            loginButton.click();
        }
    });
});

window.addEventListener('load', () => {
    restoreAuthSessionOnStartup().catch((error) => {
        console.error('Failed to restore auth session on startup:', error);
    });
});
