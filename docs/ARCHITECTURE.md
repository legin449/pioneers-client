# Архитектура проекта

Актуализировано: 2026-03-15.

## 1. Контекст

Текущая версия клиента уже живет в модели `LiveKit-first`:

- WebSocket отвечает за presence и signaling высокого уровня.
- LiveKit отвечает за media transport.
- Общий cleanup звонка централизован в `src/core/call-session-runtime.js`.
- `RTCPeerConnection` больше не является центром call lifecycle.

Приложение делится на три слоя:

- Main process — окно, permissions, IPC, native integrations.
- Preload bridge — узкая и безопасная граница между renderer и Electron API.
- Renderer — UI, auth, signaling, LiveKit, media, chat.

## 2. Main Process

Файл: `src/main.js`

Зона ответственности:

- создание главного и дополнительного `BrowserWindow`;
- подключение preload через `MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY`;
- выдача `desktopCapturer` grant для screen share;
- auto-allow camera/microphone permissions;
- чтение и запись `userData/auth-session.json`;
- загрузка native модуля `build/modules/audio_router_rs.node`;
- IPC `invoke`-каналы:
  - `get-app-version`
  - `get-app-author`
  - `app-meta:get`
  - `auth-session:write`
  - `auth-session:read`
  - `auth-session:clear`
  - `audio-router:start`
  - `audio-router:stop`

Исторические `ipcRenderer.send(...)` сценарии вроде `quit-app` или `toggle-fullscreen` в текущем коде не являются частью активного preload API и не считаются каноничными.

## 3. Preload Bridge

Файл: `src/preload.js`

- Экспортирует `window.appBridge.invoke(...)` через `contextBridge`.
- Работает только по allowlist каналов.
- Renderer не импортирует `electron` напрямую.

Это обязательная прослойка для:

- auth session persistence;
- app version / author modal;
- audio-router lifecycle.

## 4. Renderer

### 4.1 Bootstrap и runtime

- `src/renderer.js` — точка входа webpack bundle.
- `src/core/app-runtime.js` — каноничный store `window.AppRuntime.state` и event bus `AppRuntime.on/emit`.
- `src/core/call-session-runtime.js` — единый reset звонка, очистка UI и локальных медиа.
- `src/core/video-manager-runtime.js` — shared runtime для video manager.
- `src/ui/bootstrap.js` — стартовая инициализация UI/runtime-хуков.
- `src/ui/runtime-errors.js` — глобальные `error` и `unhandledrejection` handlers.

### 4.2 UI слой

- `src/ui/dom-elements.js` — DOM refs и простые UI helpers.
- `src/ui/app-status.js` — статус WebSocket/LiveKit и runtime-логирование.
- `src/ui/video-panel-resize.js` — resize логика для video/chat layout.
- `src/ui/app-version-modal.js` — модалка версии через preload IPC.
- `src/ui/audio-notifications.js` — входящие/исходящие мелодии и служебный звук.

### 4.3 Конфиг

Файл: `src/config/server-config.js`

Хранит и нормализует:

- API base URL;
- WebSocket URL;
- LiveKit websocket URL;
- LiveKit token endpoint;
- `localStorage` persistence для этих URL.

## 5. Auth и session

### `src/features/auth/auth-state.js`

Дает shared-accessors к `AppRuntime.state.auth` и `AppRuntime.state.call`, чтобы избежать circular dependency между auth, websocket и call-модулями.

### `src/features/auth/session-storage.js`

- хранит сессию в `pioneers_auth_session_v2`;
- при наличии preload bridge использует IPC-backed файл как источник истины;
- при поврежденной сессии очищает и IPC, и `localStorage`.

### `src/features/auth/login.js`

- логин через `POST /api/v1/login`;
- refresh токена по сохраненным credentials;
- `authFetch(...)` с retry после `401`;
- startup restore сессии;
- logout и cleanup call/runtime состояния;
- запуск `connectWS()` после успешной авторизации.

## 6. Presence и signaling

Файл: `src/features/presence/websocket.js`

Зона ответственности:

- открытие `WebSocket` по `getWsUrl()`;
- регистрация текущего пользователя через `connect`;
- heartbeat `ping/pong`;
- stale-connection detection;
- exponential backoff reconnect;
- manual reconnect button после timeout;
- soft recovery при auth-related close;
- обработка app-level сообщений:
  - `call`
  - `reject`
  - `call_ended`
  - `update`

Файл: `src/features/presence/signal-transport.js`

Зона ответственности:

- единый outbound transport для app-level signaling payload;
- чтение текущего `socket` из `AppRuntime.state.ws`;
- отправка `connect`, `call`, `reject`, `call_ended`, `log`, `ping`, `pong` без зависимости на `window.*`-глобалы.

## 7. LiveKit слой

Файл: `src/features/call/livekit.js`

Это каноничная точка управления звонком. Модуль отвечает за:

- получение LiveKit token;
- формирование `roomName` и call metadata;
- `startOutgoingLiveKitCall(...)`;
- `acceptIncomingLiveKitCall(...)`;
- `inviteUserToActiveLiveKitRoom(...)`;
- `leaveLiveKitCall(...)`;
- синхронизацию `AppRuntime.state.livekit`;
- обработку `RoomEvent.*`;
- публикацию локальных audio/video tracks;
- публикацию и cleanup screen share;
- подписку на удаленные треки и синхронизацию их с video manager и avatar fallback.

`AppRuntime.state.call.activeCall` определяется через состояние LiveKit room и call-session runtime, а не через peer connection.

## 8. Media слой

- `src/media/local-tracks.js` — микрофон, камера, device switching, LiveKit sync.
- `src/media/call-controls.js` — UI-экшены звонка, screen share, quick mute, audio-router integration.
- `src/media/button-state.js` — состояние кнопок, профили и пресеты screen share.
- `src/media/avatar.js` — local/remote avatar fallback и local tile sync.
- `src/media/screen-share-runtime.js` — runtime для screen share audio state и временного stream.

В `AppRuntime.state.media` еще хранятся локальные stream/track-ссылки для UI и device lifecycle, хотя основной media transport уже LiveKit.

## 9. Дополнительные feature-модули

- `src/features/presence/usersPanel.js` — online users, выбор callee, room invite.
- `src/features/call/incoming.js` — incoming banner, ringtone, accept/reject timeout.
- `src/features/chat/chat.js` — локальный demo-чат без backend sync.

## 10. Основные сценарии

### 10.1 Авторизация

1. Пользователь вводит login/password/server URL.
2. `login.js` вызывает `POST /api/v1/login`.
3. Токен и credentials сохраняются в runtime и session storage.
4. После логина поднимается `connectWS()`.

### 10.2 Исходящий звонок

1. Пользователь выбирает `callee` в users panel.
2. `call-controls.js` подготавливает локальные медиа и UI.
3. `livekit.js` получает token, подключает пользователя к room и обновляет runtime.
4. Через WebSocket уходит `call` с metadata и `roomName`.

### 10.3 Входящий звонок

1. В `websocket.js` приходит `call`.
2. `incoming.js` показывает баннер и запускает ringtone.
3. При accept вызывается `acceptIncomingLiveKitCall(...)`.
4. После подключения room интерфейс переходит в in-call режим.

### 10.4 Завершение звонка

1. При локальном завершении или `call_ended` вызывается `leaveLiveKitCall(...)`.
2. `livekit.js` отключает room и снимает публикации.
3. `resetCallSession(...)` очищает UI, локальные медиа и avatar/video state.

### 10.5 Screen share

1. Renderer запрашивает display stream.
2. На Linux при необходимости поднимается native audio-router bridge.
3. Виртуальный audio input может быть добавлен к screen share stream.
4. Публикация и остановка идут через LiveKit.

## 11. Runtime state

Каноничное состояние хранится в `window.AppRuntime.state` и разделено на домены:

- `auth`
- `call`
- `media`
- `livekit`
- `ws`
- `ui`

Каноничные данные и связи между модулями идут через `AppRuntime.state`, прямые импорты и точечные lazy-import cleanup paths. Alias-глобалы для auth/call/signaling больше не являются частью активной архитектуры.

## 12. Актуальные риски

- Signaling-протокол не версионирован.
- LiveKit token endpoint по умолчанию environment-specific и должен быть явно настроен под окружение.
- Packaging parity с историческим `electron-builder` стеком остается неполной.
- Автотесты для runtime/media сценариев пока не настроены.
