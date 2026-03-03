const callButton = document.getElementById('call')
const callTo = document.getElementById('callTo')
const registerButton = document.getElementById('register')
const streamButton = document.getElementById('streamButton')
const streamVideo = document.getElementById('streamVideo')
const displayVideo = document.getElementById('displayVideo')
const cameraButton = document.getElementById('camera')
const cameraVideo = document.getElementById('cameraVideo')
const calleeVideo = document.getElementById('calleeVideo')
const endCall = document.getElementById('endCall')
const leftPanel = document.getElementById('left-panel')
const messenger = document.getElementById('messenger')
const micButton = document.getElementById('mic')
const streamWidthInput = document.getElementById('streamWidth')
const streamHeightInput = document.getElementById('streamHeight')
const streamFpsInput = document.getElementById('streamFps')
const endStreamButton = document.getElementById('endStream')
const videoContainer = document.getElementById('video-container')
const hoverMenu = document.getElementById('hover-menu')
const root = document.documentElement
const loginPanel = document.getElementById('login-panel')
const loginField = document.getElementById('username')
const passwordField = document.getElementById('password')
const loginButton = document.getElementById('login')
const app = document.getElementById('App')
const welcome = document.getElementById('welcome')
const buttons = document.getElementById('buttons')
const callButton2 = document.getElementById('call-button')
const userList = document.getElementById('user-list')
const videoPanelContainer = document.querySelector('.video-panel-container')
const peerStatus = document.getElementById('peer-status')
const peerStatusText = document.getElementById('peer-status-text')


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

function initVideoPanelResize() {
    if (!videoPanelContainer) {
        return;
    }

    let startY = 0;
    let startHeight = 0;
    let isResizing = false;
    const EDGE_SIZE = 8;

    const onMouseMove = (event) => {
        if (!isResizing) {
            return;
        }
        const deltaY = event.clientY - startY;
        const nextHeight = startHeight + deltaY;
        if (nextHeight > 0) {
            videoPanelContainer.style.height = `${nextHeight}px`;
        }
    };

    const onMouseUp = () => {
        isResizing = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    };

    videoPanelContainer.addEventListener('mousemove', (event) => {
        const rect = videoPanelContainer.getBoundingClientRect();
        const nearBottom = rect.bottom - event.clientY <= EDGE_SIZE;
        videoPanelContainer.style.cursor = nearBottom ? 'ns-resize' : '';
    });

    videoPanelContainer.addEventListener('mousedown', (event) => {
        const rect = videoPanelContainer.getBoundingClientRect();
        const nearBottom = rect.bottom - event.clientY <= EDGE_SIZE;
        if (!nearBottom) {
            return;
        }
        isResizing = true;
        startY = event.clientY;
        startHeight = rect.height;
        document.body.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        event.preventDefault();
    });
}

initVideoPanelResize();
