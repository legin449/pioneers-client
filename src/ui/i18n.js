const dictionaries = {
    en: {
        'app.title': 'Electroneers Pioneers',
        'common.guest': 'Guest',
        'common.unknown': 'unknown',
        'common.user': 'User',
        'common.message': 'Message',
        'common.state': 'State',
        'common.online': 'online',
        'common.offline': 'offline',
        'common.onlineTitle': 'Online',
        'common.offlineTitle': 'Offline',
        'common.accept': 'Accept',
        'common.reject': 'Reject',
        'common.send': 'Send',
        'common.close': 'Close',
        'auth.serverUrlPlaceholder': 'Server URL (e.g. https://81.23.153.140:8080)',
        'auth.usernamePlaceholder': 'Username',
        'auth.passwordPlaceholder': 'Password',
        'auth.login': 'Login',
        'auth.logout': 'Logout',
        'auth.invalidServerUrl': 'Enter a valid Server URL',
        'auth.loginPasswordMissing': 'Enter username and password',
        'auth.tokenRefreshMissingCreds': 'Missing username or password to refresh token',
        'auth.tokenRefreshFailed': 'Failed to refresh token. Please sign in again.',
        'sidebar.friends': 'Friends',
        'sidebar.searchUsers': 'Search users',
        'sidebar.aboutVersion': 'About Version',
        'sidebar.theme': 'Change Theme',
        'status.server': 'Server',
        'status.livekit': 'LiveKit: {status}',
        'status.websocket': 'WebSocket: {status}',
        'status.connecting': 'Connecting...',
        'status.connected': 'Connected',
        'status.reconnecting': 'Reconnecting...',
        'status.disconnected': 'Disconnected',
        'status.failed': 'Connection error',
        'status.reconnectTimeout': 'Auto-reconnect failed',
        'status.reconnectWebSocket': 'Reconnect WebSocket',
        'incoming.title': 'Incoming call',
        'incoming.wantsToConnect': 'wants to connect',
        'call.startCall': 'Start call',
        'call.endCall': 'End call',
        'call.shareScreen': 'Share Screen',
        'call.toggleCamera': 'Toggle Camera',
        'call.toggleMicrophone': 'Toggle Microphone',
        'call.quickMuteAll': 'Quick mute all streams',
        'call.screenShareSettings': 'Screen share settings',
        'call.screenShareProfile': 'Screen share quality profile',
        'call.screenShareResolution': 'Screen share resolution',
        'call.screenShareFrameRate': 'Screen share frame rate',
        'call.muteOrUnmuteScreenShareAudio': 'Mute or unmute screen share audio',
        'call.selectCameraDevice': 'Select camera device',
        'call.selectMicrophoneDevice': 'Select microphone device',
        'call.noCameraDevices': 'No camera devices',
        'call.noMicrophoneDevices': 'No microphone devices',
        'call.startScreenShare': 'Start screen share',
        'call.stopScreenShare': 'Stop screen share',
        'call.waitingScreenShare': 'Waiting for screen share to appear...',
        'call.screenSharePreviewPaused': 'Local screen share preview is paused while out of focus',
        'call.screenShareNotActive': 'Screen share is not active',
        'call.screenShareNoAudioTrack': 'No audio track in screen share',
        'call.unmuteScreenShareAudio': 'Unmute screen share audio',
        'call.muteScreenShareAudio': 'Mute screen share audio',
        'call.muteMicrophone': 'Mute microphone',
        'call.microphoneMuted': 'Microphone is muted',
        'call.unmuteMicrophone': 'Unmute microphone',
        'call.turnCameraOff': 'Turn camera off',
        'call.cameraOff': 'Camera is off',
        'call.turnCameraOn': 'Turn camera on',
        'call.restoreMediaState': 'Restore previous media state',
        'call.screenSharePausedNotice': 'Screen share paused to save resources',
        'call.profileHeader': 'Profile',
        'call.resolutionHeader': 'Resolution',
        'call.fpsHeader': 'FPS',
        'call.cameraDevicesHeader': 'Camera Devices',
        'call.defaultCamera': 'Default Camera',
        'call.microphoneDevicesHeader': 'Microphone Devices',
        'call.defaultMicrophone': 'Default Microphone',
        'call.noDevices': 'No devices',
        'call.deviceMicrophone': 'Microphone',
        'call.deviceCamera': 'Camera',
        'chat.selectFriend': 'Select a friend',
        'chat.historyPlaceholder': 'Chat history will be shown here',
        'chat.typeMessage': 'Type a message',
        'chat.empty': 'No messages yet. Be the first to write.',
        'chat.messageForUser': 'Message to {user}',
        'chat.selectInterlocutor': 'Select a contact',
        'chat.loadingHistory': 'Loading history...',
        'chat.demoHistoryCount': 'Demo history: {count} messages',
        'chat.demoHello': 'Hi, this is a demo chat with {user}.',
        'chat.demoLoading': 'Okay, history is still loaded from a stub.',
        'chat.demoRealSource': 'When GET is available on the server, we will connect a real source.',
        'chat.demoReply': 'Demo reply from {user}: "{text}"',
        'version.closeModal': 'Close version modal',
        'version.title': 'Application Version',
        'version.developer': 'Developer: {name}',
        'users.inviteToRoom': 'Invite to room',
        'users.inviteUserToRoom': 'Invite {user} to room',
        'users.noActiveRoom': 'No active room to invite into',
        'video.fullscreen': 'Fullscreen',
        'video.exitFullscreen': 'Exit fullscreen',
        'video.volume': 'Volume',
        'video.mute': 'Mute',
        'video.unmute': 'Unmute',
        'video.paused': 'Paused',
        'video.chooseBackground': 'Choose background',
        'video.clearBackground': 'Remove background',
        'video.backgroundNotSelected': 'No background selected',
        'quality.balanced': 'Balanced',
        'quality.smooth': 'Smooth',
        'quality.sharp': 'Sharp',
        'quality.ultra': 'Ultra',
        'quality.custom': 'Custom',
        'quality.maintainResolution': 'Keep Resolution',
        'quality.maintainFramerate': 'Keep FPS',
        'call.screenShareDegradation': 'Screen share degradation mode',
        'call.degradationHeader': 'Quality',
        'soundpad.title': 'Soundpad',
        'soundpad.uploadSound': 'Upload sound',
        'soundpad.noSounds': 'No sounds uploaded',
        'soundpad.loadError': 'Failed to load sounds',
        'soundpad.uploadError': 'Failed to upload sound',
        'soundpad.invalidFileType': 'Please select an audio file',
        'soundpad.fileTooLarge': 'File size must be less than 32MB',
        'soundpad.noActiveCall': 'Cannot play sound: no active call. Start a call first.',
        'soundpad.playingSound': 'Playing'
    },
    ru: {
        'app.title': 'Electroneers Pioneers',
        'common.guest': 'Гость',
        'common.unknown': 'неизвестно',
        'common.user': 'Пользователь',
        'common.message': 'Сообщение',
        'common.state': 'Состояние',
        'common.online': 'в сети',
        'common.offline': 'не в сети',
        'common.onlineTitle': 'В сети',
        'common.offlineTitle': 'Не в сети',
        'common.accept': 'Принять',
        'common.reject': 'Отклонить',
        'common.send': 'Отправить',
        'common.close': 'Закрыть',
        'auth.serverUrlPlaceholder': 'Адрес сервера (например, https://81.23.153.140:8080)',
        'auth.usernamePlaceholder': 'Логин',
        'auth.passwordPlaceholder': 'Пароль',
        'auth.login': 'Войти',
        'auth.logout': 'Выйти',
        'auth.invalidServerUrl': 'Введите корректный адрес сервера',
        'auth.loginPasswordMissing': 'Введите логин и пароль',
        'auth.tokenRefreshMissingCreds': 'Не хватает логина или пароля для обновления токена',
        'auth.tokenRefreshFailed': 'Не удалось обновить токен. Выполните вход повторно.',
        'sidebar.friends': 'Друзья',
        'sidebar.searchUsers': 'Поиск пользователей',
        'sidebar.aboutVersion': 'О версии',
        'sidebar.theme': 'Сменить тему',
        'status.server': 'Сервер',
        'status.livekit': 'LiveKit: {status}',
        'status.websocket': 'WebSocket: {status}',
        'status.connecting': 'Подключение...',
        'status.connected': 'Подключено',
        'status.reconnecting': 'Переподключение...',
        'status.disconnected': 'Не подключено',
        'status.failed': 'Ошибка подключения',
        'status.reconnectTimeout': 'Автопереподключение не удалось',
        'status.reconnectWebSocket': 'Переподключить WebSocket',
        'incoming.title': 'Входящий звонок',
        'incoming.wantsToConnect': 'хочет подключиться',
        'call.startCall': 'Начать звонок',
        'call.endCall': 'Завершить звонок',
        'call.shareScreen': 'Поделиться экраном',
        'call.toggleCamera': 'Переключить камеру',
        'call.toggleMicrophone': 'Переключить микрофон',
        'call.quickMuteAll': 'Быстро выключить все потоки',
        'call.screenShareSettings': 'Настройки трансляции экрана',
        'call.screenShareProfile': 'Профиль качества трансляции экрана',
        'call.screenShareResolution': 'Разрешение трансляции экрана',
        'call.screenShareFrameRate': 'Частота кадров трансляции экрана',
        'call.muteOrUnmuteScreenShareAudio': 'Включить или выключить звук трансляции экрана',
        'call.selectCameraDevice': 'Выбрать камеру',
        'call.selectMicrophoneDevice': 'Выбрать микрофон',
        'call.noCameraDevices': 'Камеры не найдены',
        'call.noMicrophoneDevices': 'Микрофоны не найдены',
        'call.startScreenShare': 'Начать трансляцию экрана',
        'call.stopScreenShare': 'Остановить трансляцию экрана',
        'call.waitingScreenShare': 'Ожидание появления трансляции экрана...',
        'call.screenSharePreviewPaused': 'Локальный предпросмотр экрана приостановлен, пока окно не в фокусе',
        'call.screenShareNotActive': 'Трансляция экрана не активна',
        'call.screenShareNoAudioTrack': 'В трансляции экрана нет аудиодорожки',
        'call.unmuteScreenShareAudio': 'Включить звук трансляции экрана',
        'call.muteScreenShareAudio': 'Выключить звук трансляции экрана',
        'call.muteMicrophone': 'Выключить микрофон',
        'call.microphoneMuted': 'Микрофон выключен',
        'call.unmuteMicrophone': 'Включить микрофон',
        'call.turnCameraOff': 'Выключить камеру',
        'call.cameraOff': 'Камера выключена',
        'call.turnCameraOn': 'Включить камеру',
        'call.restoreMediaState': 'Восстановить предыдущее состояние медиа',
        'call.screenSharePausedNotice': 'Трансляция экрана приостановлена для экономии ресурсов',
        'call.profileHeader': 'Профиль',
        'call.resolutionHeader': 'Разрешение',
        'call.fpsHeader': 'FPS',
        'call.cameraDevicesHeader': 'Камеры',
        'call.defaultCamera': 'Камера по умолчанию',
        'call.microphoneDevicesHeader': 'Микрофоны',
        'call.defaultMicrophone': 'Микрофон по умолчанию',
        'call.noDevices': 'Устройства не найдены',
        'call.deviceMicrophone': 'Микрофон',
        'call.deviceCamera': 'Камера',
        'chat.selectFriend': 'Выберите собеседника',
        'chat.historyPlaceholder': 'История чата загрузится здесь',
        'chat.typeMessage': 'Введите сообщение',
        'chat.empty': 'Нет сообщений. Напишите первым.',
        'chat.messageForUser': 'Сообщение для {user}',
        'chat.selectInterlocutor': 'Выберите собеседника',
        'chat.loadingHistory': 'Загрузка истории...',
        'chat.demoHistoryCount': 'Демо-история: {count} сообщений',
        'chat.demoHello': 'Привет, это демо-чат с {user}.',
        'chat.demoLoading': 'Ок, история пока загружается из заглушки.',
        'chat.demoRealSource': 'Когда будет GET на сервере, подключим реальный источник.',
        'chat.demoReply': 'Демо-ответ от {user}: "{text}"',
        'version.closeModal': 'Закрыть окно версии',
        'version.title': 'Версия приложения',
        'version.developer': 'Разработчик: {name}',
        'users.inviteToRoom': 'Пригласить в комнату',
        'users.inviteUserToRoom': 'Пригласить {user} в комнату',
        'users.noActiveRoom': 'Нет активной комнаты для приглашения',
        'video.fullscreen': 'На весь экран',
        'video.exitFullscreen': 'Выйти из полноэкранного режима',
        'video.volume': 'Громкость',
        'video.mute': 'Выключить звук',
        'video.unmute': 'Включить звук',
        'video.paused': 'Приостановлено',
        'video.chooseBackground': 'Выбрать фон',
        'video.clearBackground': 'Убрать фон',
        'video.backgroundNotSelected': 'Фон не выбран',
        'quality.balanced': 'Сбалансированный',
        'quality.smooth': 'Плавный',
        'quality.sharp': 'Четкий',
        'quality.ultra': 'Ультра',
        'quality.custom': 'Пользовательский',
        'quality.maintainResolution': 'Сохранять разрешение',
        'quality.maintainFramerate': 'Сохранять FPS',
        'call.screenShareDegradation': 'Режим деградации трансляции экрана',
        'call.degradationHeader': 'Качество',
        'soundpad.title': 'Саундпэд',
        'soundpad.uploadSound': 'Загрузить звук',
        'soundpad.noSounds': 'Звуки не загружены',
        'soundpad.loadError': 'Не удалось загрузить звуки',
        'soundpad.uploadError': 'Не удалось загрузить звук',
        'soundpad.invalidFileType': 'Выберите аудиофайл',
        'soundpad.fileTooLarge': 'Размер файла должен быть меньше 32МБ',
        'soundpad.noActiveCall': 'Невозможно воспроизвести звук: нет активного звонка. Сначала начните звонок.',
        'soundpad.playingSound': 'Воспроизводится'
    }
};

function resolveLocale() {
    const browserNavigator = typeof navigator !== 'undefined' ? navigator : null;
    const intlLocale = typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().locale
        : '';
    const localeCandidates = [
        ...(Array.isArray(browserNavigator?.languages) ? browserNavigator.languages : []),
        browserNavigator?.language,
        intlLocale
    ]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase());

    return localeCandidates.some((value) => value.startsWith('ru')) ? 'ru' : 'en';
}

export const currentLocale = resolveLocale();

function formatTemplate(template, params = {}) {
    return String(template).replace(/\{(\w+)\}/g, (match, key) => {
        if (Object.prototype.hasOwnProperty.call(params, key)) {
            return String(params[key]);
        }

        return match;
    });
}

export function t(key, params = {}) {
    const dictionary = dictionaries[currentLocale] || dictionaries.en;
    const template = dictionary[key] ?? dictionaries.en[key] ?? key;
    return formatTemplate(template, params);
}

function applyDataTranslation(element, attributeName, key) {
    if (!key) {
        return;
    }

    const translated = t(key);
    if (attributeName === 'textContent') {
        element.textContent = translated;
        return;
    }

    element.setAttribute(attributeName, translated);
}

export function initI18n(root = document) {
    if (!root) {
        return;
    }

    document.documentElement.lang = currentLocale;
    document.title = t('app.title');

    root.querySelectorAll('[data-i18n]').forEach((element) => {
        applyDataTranslation(element, 'textContent', element.dataset.i18n);
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
        applyDataTranslation(element, 'placeholder', element.dataset.i18nPlaceholder);
    });

    root.querySelectorAll('[data-i18n-title]').forEach((element) => {
        applyDataTranslation(element, 'title', element.dataset.i18nTitle);
    });

    root.querySelectorAll('[data-i18n-aria-label]').forEach((element) => {
        applyDataTranslation(element, 'aria-label', element.dataset.i18nAriaLabel);
    });
}
