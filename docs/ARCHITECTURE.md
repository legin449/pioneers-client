# Архитектура проекта

Актуализировано: 2026-03-12.

## 1. Контекст
Приложение состоит из двух слоёв:
- Main process (`src/index.js`) — lifecycle Electron-окна, media permissions, IPC.
- Renderer process (`src/index.html` + `src/**/*.js`) — UI, signaling, WebRTC, media-controls, auth/session runtime.

## 2. Main Process
Файл: `src/index.js`

Основные задачи:
- Создание главного и дополнительного `BrowserWindow` с `contextIsolation: true`, `nodeIntegration: false`, `preload`.
- Настройка `desktopCapturer` через `setDisplayMediaRequestHandler`.
- Выдача разрешений на устройства камеры/микрофона через `setDevicePermissionHandler`.
- Обработка IPC-событий:
  - `quit-app`
  - `toggle-fullscreen`
  - `second` (второе окно)
- Обработка IPC `invoke`-каналов:
  - `get-app-version`
  - `get-app-author`
  - `app-meta:get`
  - `auth-session:write`
  - `auth-session:read`
  - `auth-session:clear`

## 3. Preload bridge
Файл: `src/preload.js`

- Экспортирует `window.appBridge.invoke(...)` через `contextBridge`.
- Доступны только allowlist-каналы (см. список выше).
- Прямой доступ renderer к `ipcRenderer` не предполагается, fallback есть только для legacy-совместимости.

## 4. Renderer Modules
### 4.1 Runtime и bootstrap
- `src/core/app-runtime.js` — централизованный runtime-store и event bus (`AppRuntime.on/emit`).
- `src/ui/bootstrap.js` — точка модульной инициализации UI-хуков.
- `src/ui/runtime-errors.js` — глобальные `error/unhandledrejection` handlers.

### 4.2 UI слой
- `src/ui/dom-elements.js` — централизованный доступ к DOM-элементам.
- `src/ui/app-status.js` — статус WebRTC/WebSocket + runtime-логи.
- `src/ui/video-panel-resize.js` — resize видеопанели.
- `src/ui/app-version-modal.js` — модалка версии через IPC bridge.

### 4.3 Конфигурация
- `src/config/server-config.js`
  - нормализация URL сервера;
  - генерация `getApiUrl` / `getWsUrl`;
  - хранение адреса сервера в `localStorage`.

### 4.4 Auth/session
- `src/session-storage.js`
  - restore/save/clear auth-session;
  - синхронизация между localStorage и IPC-файлом в `userData`.
- `src/login.js`
  - авторизация;
  - refresh токена;
  - startup restore сессии;
  - logout и cleanup runtime.

### 4.5 Сеть и signaling
- `src/websocket.js`
  - WebSocket transport;
  - обработка inbound/outbound signaling;
  - heartbeat-проверка + reconnect/backoff;
  - ручной reconnect fallback;
  - реакция на auth-close с попыткой refresh токена.

### 4.6 WebRTC
- `src/webrtc.js`
  - создание/сброс `RTCPeerConnection`;
  - `offer/answer` обработка;
  - **perfect negotiation** — защита от glare через `generateOfferId()` и `negotiationState`;
  - ICE кандидаты;
  - reconnect-окно и попытки восстановления RTC;
  - восстановление после reconnect signaling через `handleWebSocketReconnected`.

### 4.7 Media
- `src/media/avatar.js` — аватар-трек при отсутствии live-видео.
- `src/media/local-tracks.js` — lifecycle mic/camera tracks.
- `src/media/screen-share-utils.js` — screen-share constraints и Linux audio fallback.
- `src/media/button-state.js` — состояние иконок и кнопок.
- `src/media/call-controls.js` — call UI actions + quick mute snapshot.

### 4.8 Остальные модули
- `src/incoming.js` — UX входящего звонка.
- `src/usersPanel.js` — online users list + фильтрация + выбор Callee.
- `src/chat.js` — demo chat.
- `src/videoManager.js` — рендер и управление видеоплитками.

## 5. Основные сценарии
### 5.1 Авторизация
1. Пользователь вводит логин/пароль/URL сервера.
2. `login.js` вызывает `POST /api/v1/login`.
3. При успехе:
- скрывается login panel;
- инициализируются `Caller` и `apiKey`;
- сессия сохраняется через `saveAuthSession`;
- запускается `connectWS()`.

### 5.2 Восстановление сессии на старте
1. На `window.load` вызывается `restoreAuthSessionOnStartup()`.
2. Сессия читается через IPC (`auth-session:read`) или localStorage backup.
3. При валидных данных токен при необходимости обновляется.
4. UI сразу переводится в авторизованное состояние и запускается `connectWS()`.

### 5.3 Исходящий звонок
1. Нажатие `call` в `media/call-controls.js`.
2. Инициализация `RTCPeerConnection`.
3. Гарантируется локальный mic track.
4. Отправляется `offer` через signaling.
5. После `connected` открываются in-call controls.

### 5.4 Входящий звонок
1. В `websocket.js` приходит `offer`.
2. `incoming.js` показывает баннер или обрабатывает offer сразу.
3. При accept:
- подготавливаются локальные медиа;
- выполняется `getOffer()` и отправляется `answer`.

### 5.5 Screen share
1. Формируются `getDisplayMedia` constraints (preset + fps).
2. На Linux используется fallback: повторная попытка без `restrictOwnAudio`.
3. Треки добавляются в peer.
4. Остановка по `ended` или вручную.

### 5.6 Reconnect signaling/RTC
1. `websocket.js` поднимает reconnect c heartbeat и backoff.
2. После `WebSocket open` вызывается `Register()` и `handleWebSocketReconnected(...)`.
3. `webrtc.js` запускает попытку re-offer/ICE restart при необходимости.
4. При auth-ошибке websocket выполняется silent refresh токена и повторное подключение.

## 6. Runtime state
Каноничное состояние — `window.AppRuntime.state`.

Ключевые домены:
- `auth`: токен, authState, promise refresh.
- `call`: Caller/Callee, activeCall, pendingOffer.
- `media`: треки/стримы/sender-ы, quick mute snapshot.
- `webrtc`: `pc`, `turnConfig`.
- `ws`: socket, reconnect timers/flags, heartbeat timestamps.
- `ui`: ссылки на элементы входящего звонка.

Для совместимости поддерживаются alias-глобалы (`Caller`, `Callee`, `apiKey`, `socket`, `pc` и т.д.).

## 7. Текущие архитектурные риски
- P1-issues (glare protection, race condition) исправлены 2026-03-12.
- P2-issues (CI/linting, signaling version, timer binding) частично закрыты 2026-03-12.
- Отсутствует типизированный контракт между signaling и renderer-модулями.
- Нет автотестов на ключевые сценарии call lifecycle и auth/session restore.
