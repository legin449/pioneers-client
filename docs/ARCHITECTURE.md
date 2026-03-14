# Архитектура проекта

Актуализировано: 2026-03-14.

## 1. Контекст

Приложение состоит из двух основных слоев:

- Main process (`src/main.js`) — lifecycle Electron-окон, media permissions, IPC, screen-capture grant, native audio-router bridge.
- Renderer process (`src/renderer.js` + `src/**/*.js`) — UI, auth/session, WebSocket signaling, LiveKit, media-controls.

Текущая ветка больше не использует `RTCPeerConnection` как центр звонка. Каноничная схема такая:

- WebSocket отвечает за presence и signaling высокого уровня.
- LiveKit отвечает за media transport.
- Общий cleanup звонка вынесен в `src/core/call-session-runtime.js`.

## 2. Main Process

Файл: `src/main.js`

Основные задачи:

- Создание главного и дополнительного `BrowserWindow`.
- Подключение preload через `MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY`.
- Настройка `desktopCapturer` через `setDisplayMediaRequestHandler`.
- Автовыдача разрешений на камеру/микрофон.
- IPC `invoke`-каналы:
  - `get-app-version`
  - `get-app-author`
  - `app-meta:get`
  - `auth-session:write`
  - `auth-session:read`
  - `auth-session:clear`
  - `audio-router:start`
  - `audio-router:stop`
- IPC `send`-каналы:
  - `quit-app`
  - `toggle-fullscreen`
  - `second`
- Поиск и загрузка native модуля `build/modules/audio_router_rs.node`.

## 3. Preload Bridge

Файл: `src/preload.js`

- Экспортирует `window.appBridge.invoke(...)` через `contextBridge`.
- Использует allowlist IPC-каналов.
- Renderer не должен импортировать `electron` напрямую.

## 4. Renderer Modules

### 4.1 Runtime и bootstrap

- `src/core/app-runtime.js` — централизованный runtime-store и event bus (`AppRuntime.on/emit`).
- `src/core/call-session-runtime.js` — единый reset/cleanup звонка.
- `src/ui/bootstrap.js` — инициализация модалок и runtime hooks.
- `src/ui/runtime-errors.js` — глобальные `error/unhandledrejection` handlers.

### 4.2 UI слой

- `src/ui/dom-elements.js` — централизованный доступ к DOM-элементам.
- `src/ui/app-status.js` — статус WebSocket/LiveKit и runtime-логи.
- `src/ui/video-panel-resize.js` — resize видеопанели и chat layout.
- `src/ui/app-version-modal.js` — модалка версии через preload IPC.
- `src/ui/audio-notifications.js` — служебные сигналы/мелодии.

### 4.3 Конфигурация

Файл: `src/config/server-config.js`

Хранит и нормализует:

- API base URL;
- WebSocket URL;
- LiveKit websocket URL;
- LiveKit token endpoint.

## 5. Auth/session

### `src/session-storage.js`

- сохраняет auth session в `localStorage`;
- при наличии preload bridge пишет и читает резервную копию через IPC-файл в `userData`.

### `src/login.js`

- логин;
- refresh токена;
- `authFetch(...)` с retry после `401`;
- startup restore сессии;
- logout и cleanup runtime.

## 6. Signaling слой

Файл: `src/websocket.js`

Зона ответственности:

- открытие `WebSocket` по URL из `getWsUrl()`;
- регистрация пользователя через `connect`;
- heartbeat (`ping/pong`);
- reconnect/backoff/manual fallback;
- обработка app-level событий:
  - `call`
  - `reject`
  - `call_ended`
  - `update`

Deprecated типы `offer`, `answer`, `candidate`, `turn_secret` все еще распознаются, но только логируются как игнорируемые.

## 7. LiveKit слой

Файл: `src/livekit.js`

Каноничная точка управления звонком:

- `GetLiveKitToken(...)`
- `connectLiveKitRoom(...)`
- `startOutgoingLiveKitCall(...)`
- `acceptIncomingLiveKitCall(...)`
- `inviteUserToActiveLiveKitRoom(...)`
- `leaveLiveKitCall(...)`
- screen share publish/unpublish
- синхронизация remote tracks в UI

Состояние active room отражается в `AppRuntime.state.livekit`.

## 8. Media слой

- `src/media/local-tracks.js` — mic/camera lifecycle, device switching, sync в LiveKit.
- `src/media/call-controls.js` — call UI actions, screen share, quick mute, audio-router integration.
- `src/media/button-state.js` — состояние кнопок и screen share presets.
- `src/media/avatar.js` — local/remote avatar fallback.
- `src/media/screen-share-runtime.js` — runtime для audio mute state и временного audio stream.

## 9. Основные сценарии

### 9.1 Авторизация

1. Пользователь вводит login/password/server URL.
2. `login.js` вызывает `POST /api/v1/login`.
3. При успехе токен сохраняется в runtime и в auth-session storage.
4. Запускается `connectWS()`.

### 9.2 Исходящий звонок

1. Пользователь выбирает `callee`.
2. `call-controls.js` подготавливает локальные медиа.
3. `livekit.js` получает token и подключает пользователя к room.
4. Через WebSocket отправляется `call` с metadata и `roomName`.

### 9.3 Входящий звонок

1. В `websocket.js` приходит `call`.
2. `incoming.js` показывает incoming banner.
3. При accept вызывается `acceptIncomingLiveKitCall(...)`.
4. После подключения room UI переводится в in-call state.

### 9.4 Завершение звонка

1. Пользователь нажимает end call или приходит `call_ended`.
2. `leaveLiveKitCall(...)` отключает room.
3. `resetCallSession(...)` очищает UI и локальные медиа.

### 9.5 Screen share

1. Renderer запрашивает display stream.
2. При доступности запускается native audio-router bridge.
3. Виртуальный audio input подмешивается в screen share stream.
4. Публикация и остановка происходят через LiveKit.

## 10. Runtime state

Каноничное состояние — `window.AppRuntime.state`.

Ключевые домены:

- `auth`
- `call`
- `media`
- `livekit`
- `ws`
- `ui`

Старые глобалы сохранены как alias поверх runtime-state, чтобы не ломать оставшиеся legacy-участки UI.

## 11. Актуальные риски

- Packaging parity с оригиналом еще не полностью восстановлена: текущий стек использует Electron Forge, а не прежний `electron-builder`.
- LiveKit token endpoint по умолчанию остается environment-specific и требует явной конфигурации.
- WebSocket signaling еще не очищен полностью от deprecated message types.
