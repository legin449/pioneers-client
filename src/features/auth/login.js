import { loginButton, logoutButton, loginField, passwordField, serverUrlField, loginPanel, app, welcome } from '../../ui/dom-elements.js';
import { getApiUrl, getApiBaseUrl, setServerBaseUrl } from '../../config/server-config.js';
// socket imported dynamically to avoid circular dependency
import { saveAuthSession, clearAuthSession, loadAuthSession } from './session-storage.js';
import { resetCallSession } from '../../core/call-session-runtime.js';
import { getApiKey, setCaller, setCallee, setApiKey } from './auth-state.js';
import { t } from '../../ui/i18n.js';

const runtimeState = window.AppRuntime.state;
let websocketModulePromise = null;

function getWebSocketModule() {
    if (!websocketModulePromise) {
        websocketModulePromise = import('../presence/websocket.js');
    }

    return websocketModulePromise;
}

function getAuthStateStore() {
    if (!runtimeState.auth.authState || typeof runtimeState.auth.authState !== 'object') {
        runtimeState.auth.authState = {
            username: '',
            password: '',
            client: ''
        };
    }

    return runtimeState.auth.authState;
}

function getTokenRefreshPromise() {
    return runtimeState.auth.tokenRefreshPromise;
}

function setTokenRefreshPromise(promise) {
    runtimeState.auth.tokenRefreshPromise = promise;
}

function getWsRuntimeState() {
    return runtimeState.ws;
}

function registerAuthRuntimeActions() {
    runtimeState.auth.actions = {
        refreshAuthToken,
        performLogout
    };
}

if (serverUrlField) {
    serverUrlField.value = getApiBaseUrl();
}

function syncServerUrlField(rawServerUrl) {
    const normalizedServerUrl = setServerBaseUrl(rawServerUrl || '');
    if (serverUrlField) {
        serverUrlField.value = normalizedServerUrl;
    }

    return normalizedServerUrl;
}

function applyAuthFormValues(values = {}) {
    if (serverUrlField && typeof values.serverUrl === 'string') {
        serverUrlField.value = values.serverUrl;
    }

    if (loginField && typeof values.username === 'string') {
        loginField.value = values.username;
    }

    if (passwordField && typeof values.password === 'string') {
        passwordField.value = values.password;
    }
}

function resetAuthPlaceholders() {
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
 * Saves auth session for startup restore and token refresh.
 *
 * @returns {void}
 */
async function persistAuthSession() {
    const { username, password, client } = getCurrentAuthCredentials();
    const session = {
        username,
        password,
        token: String(getApiKey() || ''),
        client,
        serverUrl: getApiBaseUrl()
    };

    if (!username || !password || !session.serverUrl) {
        return;
    }

    await saveAuthSession(session);
}

/**
 * Clears all stored auth data.
 *
 * @returns {void}
 */
async function clearStoredAuthSession() {
    await clearAuthSession();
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
export async function refreshAuthToken(options = {}) {
    const activeRefreshPromise = getTokenRefreshPromise();
    if (activeRefreshPromise) {
        // Reuse the in-flight refresh so parallel API calls do not trigger duplicate logins.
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
export async function authFetch(path, init = {}, options = {}) {
    const { retryOnUnauthorized = true } = options;

    if (!getApiKey()) {
        await refreshAuthToken({ silent: true });
    }

    let response = await fetch(getApiUrl(path), {
        ...init,
        headers: {
            ...(init.headers || {}),
            'Authorization': `Bearer ${getApiKey() || ''}`
        }
    });

    if (response.status === 401 && retryOnUnauthorized) {
        const refreshed = await refreshAuthToken({ silent: true });
        if (refreshed) {
            response = await fetch(getApiUrl(path), {
                ...init,
                headers: {
                    ...(init.headers || {}),
                    'Authorization': `Bearer ${getApiKey()}`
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

async function finalizeAuthorizedSession(username, client) {
    // Login and session-restore converge here so UI/session/socket updates stay in sync.
    applyAuthorizedUiState(username, client);
    await persistAuthSession();
    await safeConnectWS();
}

/**
 * Safely starts signaling websocket.
 *
 * @returns {Promise<void>}
 */
async function safeConnectWS() {
    try {
        const module = await getWebSocketModule();
        if (typeof module.connectWS === 'function') {
            await module.connectWS();
        }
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
export async function performLogout(options = {}) {
    const { clearStoredSession = true } = options;
    const wsRuntimeState = getWsRuntimeState();

    wsRuntimeState.wsShouldReconnect = false;
    wsRuntimeState.wsManualReconnectRequired = false;
    wsRuntimeState.wsReconnectStartedAt = null;
    try {
        const wsModule = await getWebSocketModule();
        if (typeof wsModule.clearWsReconnectTimer === 'function') {
            wsModule.clearWsReconnectTimer();
        }
        if (typeof wsModule.setManualWsReconnectVisibility === 'function') {
            wsModule.setManualWsReconnectVisibility(false);
        }
    } catch (_) {
        // Continue with logout even if websocket module is unavailable.
    }

    const currentSocket = runtimeState.ws.socket || null;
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
    runtimeState.auth.authState = { username: '', password: '', client: '' };
    setTokenRefreshPromise(null);

    loginPanel.hidden = false;
    app.hidden = true;
    welcome.innerText = t('common.guest');

    if (clearStoredSession) {
        await clearStoredAuthSession();
    }

    resetAuthPlaceholders();
}

registerAuthRuntimeActions();

/**
 * Handles login button click.
 *
 * @returns {Promise<void>}
 */
async function loginWithForm() {
    try {
        syncServerUrlField(serverUrlField?.value || '');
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
    if (!refreshed || !getApiKey()) {
        return;
    }

    await finalizeAuthorizedSession(username, username);
}

/**
 * Restores previous auth session on app start.
 *
 * @returns {Promise<void>}
 */
async function restoreAuthSessionOnStartup() {
    const stored = await loadAuthSession();
    if (!stored) {
        return;
    }

    try {
        const normalizedServerUrl = syncServerUrlField(stored.serverUrl || '');
        applyAuthFormValues({ serverUrl: normalizedServerUrl });
    } catch (error) {
        console.warn('Stored server URL is invalid, clearing auth session:', error);
        await clearStoredAuthSession();
        return;
    }

    applyAuthFormValues({
        username: stored.username,
        password: stored.password
    });

    applyAuthState({
        username: stored.username,
        password: stored.password,
        client: stored.client || stored.username,
        token: stored.token || ''
    });

    if (!getApiKey()) {
        const refreshed = await refreshAuthToken({ silent: true });
        if (!refreshed) {
            return;
        }
    }

    await finalizeAuthorizedSession(stored.username, stored.client || stored.username);
}

loginButton.addEventListener('click', () => {
    loginWithForm();
});

if (logoutButton) {
    logoutButton.addEventListener('click', () => {
        performLogout();
    });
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
