# Архитектура проекта

Актуализировано: 2026-03-09.

## 1. Контекст
Приложение состоит из двух слоёв:
- Main process (`src/index.js`) — lifecycle Electron-окна, права на media, IPC.
- Renderer process (`src/index.html` + `src/**/*.js`) — UI, signaling, WebRTC, media-controls.

## 2. Main Process
Файл: `src/index.js`

Основные задачи:
- Создание главного и дополнительного `BrowserWindow`.
- Настройка `desktopCapturer` через `setDisplayMediaRequestHandler`.
- Выдача разрешений на устройство камеры через `setDevicePermissionHandler`.
- Обработка IPC-событий:
  - `quit-app`
  - `toggle-fullscreen`
  - `second` (второе окно)

## 3. Renderer Modules
### 3.1 UI слой
- `src/ui/dom-elements.js` — централизованный доступ к DOM-элементам.
- `src/ui/app-status.js` — статус WebRTC/WebSocket + runtime-логи.
- `src/ui/video-panel-resize.js` — resize видеопанели.
- `src/ui/app-version-modal.js` — модалка версии.

### 3.2 Конфигурация
- `src/config/server-config.js`
  - нормализация URL сервера;
  - генерация `getApiUrl` / `getWsUrl`;
  - хранение адреса сервера в `localStorage`.

### 3.3 Сеть и signaling
- `src/login.js`
  - авторизация;
  - инициализация runtime-пользователя;
  - запуск `connectWS()`.
- `src/websocket.js`
  - WebSocket transport;
  - обработка inbound/outbound signaling;
  - heartbeat-проверка + reconnect/backoff;
  - хранение shared runtime state.

### 3.4 WebRTC
- `src/webrtc.js`
  - создание/сброс `RTCPeerConnection`;
  - `offer/answer` обработка;
  - ICE кандидаты;
  - reconnect-окно и попытки восстановления RTC;
  - восстановление после reconnect signaling через `handleWebSocketReconnected`.

### 3.5 Media
- `src/media/avatar.js` — аватар-трек при отсутствии live-видео.
- `src/media/local-tracks.js` — lifecycle mic/camera tracks.
- `src/media/screen-share-utils.js` — ограничения screen-share и Linux fallback.
- `src/media/button-state.js` — состояние иконок и кнопок.
- `src/media/call-controls.js` — call UI actions + quick mute snapshot.

### 3.6 Остальные модули
- `src/incoming.js` — UX входящего звонка.
- `src/usersPanel.js` — online users list + выбор Callee.
- `src/chat.js` — demo chat.
- `src/videoManager.js` — рендер и управление видеоплитками.

## 4. Основные сценарии
### 4.1 Авторизация
1. Пользователь вводит логин/пароль/URL сервера.
2. `login.js` вызывает `POST /api/v1/login`.
3. При успехе:
- скрывается login panel;
- инициализируются `Caller` и `apiKey`;
- запускается `connectWS()`.

### 4.2 Исходящий звонок
1. Нажатие `call` в `media/call-controls.js`.
2. Инициализация `RTCPeerConnection`.
3. Гарантируется локальный mic track.
4. Отправляется `offer` через signaling.
5. После `connected` открываются in-call controls.

### 4.3 Входящий звонок
1. В `websocket.js` приходит `offer`.
2. `incoming.js` показывает баннер или обрабатывает offer сразу.
3. При accept:
- подготавливаются локальные медиа;
- выполняется `getOffer()` и отправляется `answer`.

### 4.4 Screen share
1. Получение `getDisplayMedia` constraints.
2. Linux fallback логика для audio restrictions.
3. Добавление track-ов в peer.
4. Остановка по `ended` или вручную.

### 4.5 Reconnect signaling/RTC
1. `websocket.js` поднимает reconnect c heartbeat и backoff.
2. После `WebSocket open` вызывается `Register()` и `handleWebSocketReconnected(...)`.
3. `webrtc.js` запускает попытку re-offer/ICE restart при необходимости.
4. Подробные известные проблемы flow указаны в `CodeReview.md`.

## 5. Глобальное состояние
Состояние shared между renderer-скриптами (global scope).

Ключевые группы:
- Пользователь/сессия: `Caller`, `Callee`, `apiKey`.
- Transport: `socket`.
- RTC: `pc`, `turn_config`, sender-ы.
- Media: track/stream ссылки.
- UI flags: `activeCall`, `pendingOffer`, reconnect flags.

## 6. Текущие архитектурные риски
- Сильная связность между модулями через глобальные переменные.
- Отсутствие типизированного контракта между слоями.
- Нет автотестов на ключевые сценарии call lifecycle.
