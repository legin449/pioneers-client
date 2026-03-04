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
    if (!peerStatus || !peerStatusText) {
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
    peerStatus.classList.toggle('connected', isConnected);
    peerStatusText.textContent = statusLabels[normalizedState] || `Состояние: ${normalizedState}`;
}

updatePeerConnectionStatus('disconnected');
