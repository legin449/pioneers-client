/**
 * Logs diagnostic messages to the browser console.
 *
 * @param {unknown} logMessage - Message payload to log.
 * @returns {void}
 */
function logger(logMessage) {
    console.log(logMessage);
    if (socket != null) {
        sendCallSignal("log", logMessage)
    }
}

/**
 * Updates peer connection badge and label in the UI.
 *
 * @param {RTCPeerConnectionState|string|undefined} state - Current connection state.
 * @returns {void}
 */
function updatePeerConnectionStatus(state) {
    if (!peerStatus || !peerStatusText || !peerStatusIndicator) {
        return;
    }

    const normalizedState = state || 'disconnected';
    const isConnected = normalizedState === 'connected';
    const statusLabels = {
        new: 'Ожидание подключения',
        connecting: 'Подключение...',
        connected: 'Подключено',
        disconnected: 'Не подключено',
        failed: 'Ошибка подключения',
        closed: 'Соединение закрыто'
    };
    peerStatusIndicator.classList.toggle('connected', isConnected);
    peerStatusText.textContent = `WebRTC: ${statusLabels[normalizedState] || `Состояние: ${normalizedState}`}`;
}

/**
 * Updates websocket badge and label in the UI.
 *
 * @param {'connecting'|'connected'|'disconnected'|'failed'|'reconnect-timeout'|string|undefined} state - Current websocket state.
 * @returns {void}
 */
function updateWebSocketStatus(state) {
    if (!wsStatusText || !wsStatusIndicator) {
        return;
    }

    const normalizedState = state || 'disconnected';
    const isConnected = normalizedState === 'connected';
    const statusLabels = {
        connecting: 'Подключение...',
        connected: 'Подключено',
        disconnected: 'Не подключено',
        failed: 'Ошибка подключения',
        'reconnect-timeout': 'Автопереподключение не удалось'
    };

    wsStatusIndicator.classList.toggle('connected', isConnected);
    wsStatusText.textContent = `WebSocket: ${statusLabels[normalizedState] || `Состояние: ${normalizedState}`}`;
}

updatePeerConnectionStatus('disconnected');
updateWebSocketStatus('disconnected');
