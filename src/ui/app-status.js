function logger(logMessage) {
    console.log(logMessage);
}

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
